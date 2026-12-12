import 'server-only';
import { OCCASION_SETTINGS_KEY } from '@doctordm/database';
import {
  indiaToday,
  publicTheme,
  resolveActiveOccasion,
  type PublicOccasionTheme,
} from '@doctordm/shared';
import {
  DEFAULT_OCCASION_SETTINGS,
  parseOccasionSettings,
  type OccasionSettings,
} from '@doctordm/validation';
import { unstable_cache } from 'next/cache';
import { db } from './db';

/**
 * Occasion theme settings saved by staff on /admin/occasions/. Cached for a minute, so Apply
 * now and Back to normal look reach every visitor within about a minute. If the database is
 * unreachable (e.g. during `next build`) the site keeps its normal look.
 */
const getOccasionSettings = unstable_cache(
  async (): Promise<OccasionSettings> => {
    try {
      const row = await db.systemSetting.findUnique({ where: { key: OCCASION_SETTINGS_KEY } });
      return parseOccasionSettings(row?.value);
    } catch {
      return DEFAULT_OCCASION_SETTINGS;
    }
  },
  ['occasion-settings'],
  { revalidate: 60, tags: ['occasion-settings'] },
);

/** The occasion live right now (India date), or null for the normal look. */
export async function getLiveOccasion(): Promise<PublicOccasionTheme | null> {
  const s = await getOccasionSettings();
  const active = resolveActiveOccasion(s, indiaToday());
  return active ? publicTheme(s, active.key) : null;
}
