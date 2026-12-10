import 'server-only';
import { SALES_SETTINGS_KEY } from '@doctordm/database';
import { parseSalesSettings } from '@doctordm/validation';
import { unstable_cache } from 'next/cache';
import { db } from './db';

/**
 * Whether the site-wide WhatsApp button is shown: only once staff have saved DoctorDM's
 * WhatsApp number in Sales settings. The number itself stays on the server (the API builds the
 * chat link after the visitor leaves their details). Cached for a minute.
 */
export const getWhatsAppEnabled = unstable_cache(
  async (): Promise<boolean> => {
    try {
      const row = await db.systemSetting.findUnique({ where: { key: SALES_SETTINGS_KEY } });
      return parseSalesSettings(row?.value).whatsappNumber !== '';
    } catch {
      return false;
    }
  },
  ['whatsapp-enabled'],
  { revalidate: 60, tags: ['sales-settings'] },
);
