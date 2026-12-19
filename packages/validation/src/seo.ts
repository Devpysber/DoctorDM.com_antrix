import { z } from 'zod';

/**
 * Search integrations that staff configure in admin (Search integrations page).
 * Stored as one JSON row in `system_settings` under SEO_SETTINGS_KEY. Every value here ends up
 * in public HTML, so nothing secret belongs in it.
 */

/** Accepts the bare code or the whole `<meta name="…" content="…">` tag a console gives you. */
export function extractVerificationCode(input: string): string {
  const v = input.trim();
  const m = /content\s*=\s*["']([^"']*)["']/i.exec(v);
  return (m ? m[1]! : v).trim();
}

const verificationCode = z
  .string()
  .max(500)
  .transform(extractVerificationCode)
  .pipe(
    z
      .string()
      .max(200)
      .regex(
        /^[A-Za-z0-9_\-.=+/:]*$/,
        'Paste the code or the whole meta tag the console gives you',
      ),
  );

export const seoSettingsSchema = z.object({
  googleSiteVerification: verificationCode.default(''),
  bingSiteVerification: verificationCode.default(''),
  yandexVerification: verificationCode.default(''),
  /** GA4 Measurement ID, e.g. G-ABC123XYZ. */
  ga4MeasurementId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(G-[A-Z0-9]{4,16})?$/, 'A GA4 Measurement ID looks like G-ABC123XYZ')
    .default(''),
  /** Microsoft Clarity project ID (the short code in the Clarity setup snippet). */
  clarityProjectId: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^([a-z0-9]{6,20})?$/, 'A Clarity project ID is 6–20 letters and digits')
    .default(''),
  /**
   * Meta Pixel ID (digits only, from Meta Events Manager). Loads only with the visitor's
   * advertising consent, and only on the pages for doctors and clinics.
   */
  metaPixelId: z
    .string()
    .trim()
    .regex(/^(\d{10,20})?$/, 'A Meta Pixel ID is 10–20 digits')
    .default(''),
  /** Ping IndexNow (Bing, Yandex and others) when profiles are published or change. */
  indexNowEnabled: z.boolean().default(true),
  /** Let AI search and AI training crawlers (GPTBot, PerplexityBot, Google-Extended…) read the site. */
  aiCrawlersAllowed: z.boolean().default(true),
});

export type SeoSettings = z.output<typeof seoSettingsSchema>;
export type SeoSettingsInput = z.input<typeof seoSettingsSchema>;

export const DEFAULT_SEO_SETTINGS: SeoSettings = seoSettingsSchema.parse({});

/** Reads a stored value; anything unreadable falls back to defaults so pages never break. */
export function parseSeoSettings(value: unknown): SeoSettings {
  const parsed = seoSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : DEFAULT_SEO_SETTINGS;
}

/** Staff request to submit URLs to IndexNow now. No URLs means "everything changed since the last ping". */
export const indexNowSubmitSchema = z.object({
  urls: z.array(z.url().max(2000)).max(10_000).optional(),
});
export type IndexNowSubmitInput = z.infer<typeof indexNowSubmitSchema>;
