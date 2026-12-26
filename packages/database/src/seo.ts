import { randomBytes } from 'node:crypto';
import type { PrismaClient } from './generated/prisma/client';

/**
 * IndexNow: tells Bing, Yandex, Seznam, Naver and Yep the moment a public page is published
 * or changes, instead of waiting for a crawl. Used by the API (claim approval, staff "submit
 * now"), and by the listing importer after it publishes records.
 *
 * Google does not take part in IndexNow and retired its sitemap "ping" endpoint in 2023; it
 * reads the sitemap's <lastmod> dates instead (see apps/web/app/sitemap.xml).
 */

export const SEO_SETTINGS_KEY = 'seo.integrations';
export const INDEXNOW_STATE_KEY = 'seo.indexnow';
export const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
export const INDEXNOW_KEY_PATH = '/indexnow-key.txt';
const BATCH = 10_000;

export type IndexNowState = {
  key: string;
  lastSubmittedAt: string | null;
  lastResult: { submitted: number; statuses: number[]; error?: string } | null;
};

export function generateIndexNowKey(): string {
  return randomBytes(16).toString('hex');
}

export const isValidIndexNowKey = (key: unknown): key is string =>
  typeof key === 'string' && /^[a-zA-Z0-9-]{8,128}$/.test(key);

/** Submits same-host URLs to IndexNow in batches of 10,000. */
export async function submitIndexNow(opts: {
  siteUrl: string;
  key: string;
  urls: readonly string[];
  fetchImpl?: typeof fetch;
}): Promise<{ submitted: number; statuses: number[] }> {
  const site = new URL(opts.siteUrl);
  const urls = [...new Set(opts.urls)].filter((u) => {
    try {
      return new URL(u).host === site.host;
    } catch {
      return false;
    }
  });
  const doFetch = opts.fetchImpl ?? fetch;
  const statuses: number[] = [];
  for (let i = 0; i < urls.length; i += BATCH) {
    const res = await doFetch(INDEXNOW_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: site.host,
        key: opts.key,
        keyLocation: new URL(INDEXNOW_KEY_PATH, site).toString(),
        urlList: urls.slice(i, i + BATCH),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    statuses.push(res.status);
  }
  return { submitted: urls.length, statuses };
}

function readState(value: unknown): IndexNowState | null {
  const v = value as Partial<IndexNowState> | null;
  return v && isValidIndexNowKey(v.key)
    ? { key: v.key, lastSubmittedAt: v.lastSubmittedAt ?? null, lastResult: v.lastResult ?? null }
    : null;
}

/** Returns the site's IndexNow key, creating it on first use. */
export async function ensureIndexNowState(prisma: PrismaClient): Promise<IndexNowState> {
  const row = await prisma.systemSetting.findUnique({ where: { key: INDEXNOW_STATE_KEY } });
  const existing = readState(row?.value);
  if (existing) return existing;
  const fresh: IndexNowState = {
    key: generateIndexNowKey(),
    lastSubmittedAt: null,
    lastResult: null,
  };
  await prisma.systemSetting.upsert({
    where: { key: INDEXNOW_STATE_KEY },
    create: { key: INDEXNOW_STATE_KEY, value: fresh },
    update: { value: fresh },
  });
  return fresh;
}

export async function readIndexNowEnabled(prisma: PrismaClient): Promise<boolean> {
  const row = await prisma.systemSetting.findUnique({ where: { key: SEO_SETTINGS_KEY } });
  const v = row?.value as { indexNowEnabled?: unknown } | null | undefined;
  return v?.indexNowEnabled !== false;
}

const PUBLIC = { recordStatus: 'ACTIVE', visibility: 'PUBLIC', deletedAt: null } as const;

/** Every <loc> in a sitemap file, with XML entities decoded. */
export const sitemapLocs = (xml: string): string[] =>
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!.trim().replace(/&amp;/g, '&'));

/** Absolute URLs of public profiles created or changed since `since` (all of them when null). */
export async function changedProfileUrls(
  prisma: PrismaClient,
  siteUrl: string,
  since: Date | null,
): Promise<string[]> {
  const changed = since ? { updatedAt: { gt: since } } : {};
  const [pros, insts] = await Promise.all([
    prisma.professional.findMany({ where: { ...PUBLIC, ...changed }, select: { slug: true } }),
    prisma.institution.findMany({
      where: { ...PUBLIC, ...changed },
      select: { slug: true, type: true },
    }),
  ]);
  const abs = (p: string) => new URL(p, siteUrl).toString();
  return [
    ...pros.map((p) => abs(`/professional/${p.slug}/`)),
    ...insts.map((i) => abs(i.type === 'HOSPITAL' ? `/hospital/${i.slug}/` : `/clinic/${i.slug}/`)),
  ];
}

/**
 * Pings IndexNow with the given URLs, or with every profile changed since the last ping.
 * Records the outcome in system_settings. Never throws: publishing must not fail because a
 * search engine is unreachable. Returns null when IndexNow is switched off or there is no site URL.
 */
export async function pingIndexNow(
  prisma: PrismaClient,
  opts: {
    siteUrl: string | undefined;
    urls?: readonly string[];
    /** Added to a full sweep, e.g. the landing pages whose listings changed. */
    extraUrls?: readonly string[];
    force?: boolean;
    fetchImpl?: typeof fetch;
  },
): Promise<IndexNowState['lastResult']> {
  if (!opts.siteUrl) return null;
  if (!opts.force && !(await readIndexNowEnabled(prisma))) return null;
  const state = await ensureIndexNowState(prisma);
  const startedAt = new Date();
  const urls = opts.urls ?? [
    ...(await changedProfileUrls(
      prisma,
      opts.siteUrl,
      state.lastSubmittedAt ? new Date(state.lastSubmittedAt) : null,
    )),
    ...(opts.extraUrls ?? []),
  ];
  let result: NonNullable<IndexNowState['lastResult']>;
  try {
    result = await submitIndexNow({
      siteUrl: opts.siteUrl,
      key: state.key,
      urls,
      fetchImpl: opts.fetchImpl,
    });
  } catch (err) {
    result = {
      submitted: 0,
      statuses: [],
      error: err instanceof Error ? err.message : String(err),
    };
  }
  const ok = !result.error && result.statuses.every((s) => s >= 200 && s < 300);
  const next: IndexNowState = {
    key: state.key,
    // Only move the "changed since" mark forward when a full sweep succeeded.
    lastSubmittedAt: ok && !opts.urls ? startedAt.toISOString() : state.lastSubmittedAt,
    lastResult: result,
  };
  await prisma.systemSetting.update({ where: { key: INDEXNOW_STATE_KEY }, data: { value: next } });
  return result;
}
