/**
 * Finds the Google Places place ID for imported institution branches, so profile pages can show
 * Google ratings and reviews live from the Places API.
 *
 * Google's Places API policies let us store the place ID indefinitely, and nothing else: names,
 * addresses, ratings and reviews returned here are used for matching in memory and then dropped.
 * https://developers.google.com/maps/documentation/places/web-service/policies
 */
import type { PrismaClient } from '../src/generated/prisma/client';

export const TEXT_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';
/** Text Search "Pro" fields: enough to check a candidate is the same place. */
export const TEXT_SEARCH_FIELDS =
  'places.id,places.displayName,places.formattedAddress,places.googleMapsUri';

export interface PlaceCandidate {
  id: string;
  name: string;
  address: string;
  googleMapsUri?: string;
}

export interface BranchToResolve {
  branchId: string;
  institutionName: string;
  addressLine: string | null;
  cityName: string | null;
  postalCode: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Google CIDs from the institution's record_sources (`google-cid:…`). */
  cids: string[];
}

export type MatchResult =
  | { matched: true; placeId: string; how: 'cid' | 'name-and-pin' }
  | { matched: false; reason: 'NO_RESULTS' | 'NO_CONFIDENT_MATCH' };

const GENERIC_WORDS = new Set([
  'the',
  'and',
  'of',
  'dr',
  'drs',
  'clinic',
  'clinics',
  'hospital',
  'hospitals',
  'centre',
  'center',
  'care',
  'health',
  'healthcare',
  'medical',
  'multispeciality',
  'multispecialty',
  'speciality',
  'specialty',
  'pvt',
  'ltd',
  'private',
  'limited',
  'llp',
  'nursing',
  'home',
]);

export function nameTokens(name: string): string[] {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((t) => t.length > 1 && !GENERIC_WORDS.has(t));
}

/** Dice coefficient over distinctive name words (generic words like "clinic" are ignored). */
export function nameSimilarity(a: string, b: string): number {
  const x = new Set(nameTokens(a));
  const y = new Set(nameTokens(b));
  if (!x.size || !y.size) return 0;
  let common = 0;
  for (const t of x) if (y.has(t)) common++;
  return (2 * common) / (x.size + y.size);
}

/** The CID inside a Google Maps URL such as `https://maps.google.com/?cid=123`. */
export function cidFromMapsUri(uri: string | undefined): string | undefined {
  if (!uri) return undefined;
  const m = /[?&]cid=(\d{5,20})/.exec(uri);
  return m?.[1];
}

export function pinCodes(text: string): string[] {
  return [...text.matchAll(/\b([1-9]\d{2})\s?(\d{3})\b/g)].map((m) => `${m[1]}${m[2]}`);
}

export const NAME_THRESHOLD = 0.5;

/**
 * Picks the candidate that is the same place as the branch, or none.
 * 1. A candidate whose Maps CID equals a CID from our import is the same listing.
 * 2. Otherwise the PIN code must match and the distinctive name words must largely agree.
 * It never guesses: two plausible candidates with the same score mean no match.
 */
export function pickMatch(branch: BranchToResolve, candidates: PlaceCandidate[]): MatchResult {
  if (!candidates.length) return { matched: false, reason: 'NO_RESULTS' };
  const byCid = candidates.find((c) => {
    const cid = cidFromMapsUri(c.googleMapsUri);
    return cid !== undefined && branch.cids.includes(cid);
  });
  if (byCid) return { matched: true, placeId: byCid.id, how: 'cid' };
  if (!branch.postalCode) return { matched: false, reason: 'NO_CONFIDENT_MATCH' };
  const scored = candidates
    .filter((c) => pinCodes(c.address).includes(branch.postalCode!))
    .map((c) => ({ c, score: nameSimilarity(branch.institutionName, c.name) }))
    .filter((s) => s.score >= NAME_THRESHOLD)
    .sort((p, q) => q.score - p.score);
  const [best, next] = scored;
  if (!best || (next && next.score === best.score)) {
    return { matched: false, reason: 'NO_CONFIDENT_MATCH' };
  }
  return { matched: true, placeId: best.c.id, how: 'name-and-pin' };
}

export function searchQuery(b: BranchToResolve): string {
  return [b.institutionName, b.addressLine, b.cityName, b.postalCode].filter(Boolean).join(', ');
}

type Fetch = typeof fetch;

export async function textSearch(
  b: BranchToResolve,
  apiKey: string,
  fetchFn: Fetch = fetch,
): Promise<PlaceCandidate[]> {
  const body: Record<string, unknown> = {
    textQuery: searchQuery(b),
    regionCode: 'in',
    languageCode: 'en',
    pageSize: 5,
  };
  if (b.latitude != null && b.longitude != null) {
    body.locationBias = {
      circle: { center: { latitude: b.latitude, longitude: b.longitude }, radius: 2000 },
    };
  }
  const res = await fetchFn(TEXT_SEARCH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': TEXT_SEARCH_FIELDS,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Places Text Search failed: HTTP ${res.status} ${text.slice(0, 300)}`);
  }
  const json = (await res.json()) as {
    places?: {
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      googleMapsUri?: string;
    }[];
  };
  return (json.places ?? [])
    .filter((p): p is typeof p & { id: string } => typeof p.id === 'string')
    .map((p) => ({
      id: p.id,
      name: p.displayName?.text ?? '',
      address: p.formattedAddress ?? '',
      googleMapsUri: p.googleMapsUri,
    }));
}

export interface ResolveOptions {
  apiKey: string;
  dryRun?: boolean;
  limit?: number;
  /** Look again at branches checked more than this many days ago. Default: never re-check. */
  recheckDays?: number;
  includeClaimed?: boolean;
  delayMs?: number;
  fetchFn?: Fetch;
  log?: (line: string) => void;
}

export interface ResolveReport {
  considered: number;
  matchedByCid: number;
  matchedByNameAndPin: number;
  noResults: number;
  noConfidentMatch: number;
  alreadyUsed: number;
  errors: number;
}

/** Branches of public, unclaimed institutions that have no place ID yet. */
export async function branchesToResolve(
  prisma: PrismaClient,
  opts: Pick<ResolveOptions, 'limit' | 'recheckDays' | 'includeClaimed'>,
): Promise<BranchToResolve[]> {
  const recheckBefore =
    opts.recheckDays != null ? new Date(Date.now() - opts.recheckDays * 86_400_000) : undefined;
  const rows = await prisma.institutionBranch.findMany({
    where: {
      deletedAt: null,
      googlePlaceId: null,
      OR: [
        { googlePlaceCheckedAt: null },
        ...(recheckBefore ? [{ googlePlaceCheckedAt: { lt: recheckBefore } }] : []),
      ],
      institution: {
        deletedAt: null,
        visibility: 'PUBLIC',
        ...(opts.includeClaimed ? {} : { isClaimed: false }),
      },
    },
    orderBy: { createdAt: 'asc' },
    take: opts.limit,
    select: {
      id: true,
      address: {
        select: {
          line1: true,
          postalCode: true,
          latitude: true,
          longitude: true,
          city: { select: { name: true } },
        },
      },
      institution: {
        select: {
          name: true,
          recordSources: {
            where: { sourceReference: { startsWith: 'google-cid:' } },
            select: { sourceReference: true },
          },
        },
      },
    },
  });
  return rows.map((r) => ({
    branchId: r.id,
    institutionName: r.institution.name,
    addressLine: r.address?.line1 ?? null,
    cityName: r.address?.city.name ?? null,
    postalCode: r.address?.postalCode ?? null,
    latitude: r.address?.latitude != null ? Number(r.address.latitude) : null,
    longitude: r.address?.longitude != null ? Number(r.address.longitude) : null,
    cids: r.institution.recordSources
      .map((s) => s.sourceReference?.slice('google-cid:'.length))
      .filter((c): c is string => !!c),
  }));
}

export async function resolvePlaceIds(
  prisma: PrismaClient,
  opts: ResolveOptions,
): Promise<ResolveReport> {
  const log = opts.log ?? (() => {});
  const branches = await branchesToResolve(prisma, opts);
  const report: ResolveReport = {
    considered: branches.length,
    matchedByCid: 0,
    matchedByNameAndPin: 0,
    noResults: 0,
    noConfidentMatch: 0,
    alreadyUsed: 0,
    errors: 0,
  };
  for (const [n, b] of branches.entries()) {
    let result: MatchResult;
    try {
      result = pickMatch(b, await textSearch(b, opts.apiKey, opts.fetchFn));
    } catch (e) {
      report.errors++;
      log(`! ${b.institutionName}: ${(e as Error).message}`);
      if (report.errors >= 5 && report.errors > n / 2)
        throw new Error('Too many errors, stopping.', { cause: e });
      continue;
    }
    if (result.matched) {
      const owner = await prisma.institutionBranch.findUnique({
        where: { googlePlaceId: result.placeId },
        select: { id: true },
      });
      if (owner && owner.id !== b.branchId) {
        // Another branch already has this place: probably a duplicate listing. Staff can merge.
        report.alreadyUsed++;
        log(`= ${b.institutionName}: place already linked to branch ${owner.id}`);
        if (!opts.dryRun) await markChecked(prisma, b.branchId, null);
        continue;
      }
      if (result.how === 'cid') report.matchedByCid++;
      else report.matchedByNameAndPin++;
      if (!opts.dryRun) await markChecked(prisma, b.branchId, result.placeId);
    } else {
      if (result.reason === 'NO_RESULTS') report.noResults++;
      else report.noConfidentMatch++;
      if (!opts.dryRun) await markChecked(prisma, b.branchId, null);
    }
    if ((n + 1) % 100 === 0) log(`… ${n + 1}/${branches.length}`);
    if (opts.delayMs) await new Promise((r) => setTimeout(r, opts.delayMs));
  }
  return report;
}

function markChecked(prisma: PrismaClient, branchId: string, placeId: string | null) {
  return prisma.institutionBranch.update({
    where: { id: branchId },
    data: { googlePlaceCheckedAt: new Date(), ...(placeId ? { googlePlaceId: placeId } : {}) },
  });
}
