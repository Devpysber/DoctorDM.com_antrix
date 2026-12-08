import 'server-only';
import { INDEXNOW_STATE_KEY, isValidIndexNowKey, SEO_SETTINGS_KEY } from '@doctordm/database';
import { DEFAULT_SEO_SETTINGS, parseSeoSettings, type SeoSettings } from '@doctordm/validation';
import { unstable_cache } from 'next/cache';
import { db } from './db';

/**
 * Search integrations saved by staff on /admin/seo/. Cached for a minute, so a change shows up
 * site-wide within about a minute without a redeploy. If the database is unreachable (e.g.
 * during `next build`) pages fall back to defaults instead of failing.
 */
export const getSeoSettings = unstable_cache(
  async (): Promise<SeoSettings> => {
    try {
      const row = await db.systemSetting.findUnique({ where: { key: SEO_SETTINGS_KEY } });
      return parseSeoSettings(row?.value);
    } catch {
      return DEFAULT_SEO_SETTINGS;
    }
  },
  ['seo-settings'],
  { revalidate: 60, tags: ['seo-settings'] },
);

/** The IndexNow key, or null before staff have switched IndexNow on. */
export async function getIndexNowKey(): Promise<string | null> {
  try {
    const row = await db.systemSetting.findUnique({ where: { key: INDEXNOW_STATE_KEY } });
    const key = (row?.value as { key?: unknown } | null)?.key;
    return isValidIndexNowKey(key) ? key : null;
  } catch {
    return null;
  }
}
