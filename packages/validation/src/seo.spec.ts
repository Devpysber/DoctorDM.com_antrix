import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SEO_SETTINGS,
  extractVerificationCode,
  parseSeoSettings,
  seoSettingsSchema,
} from './seo';

describe('seo settings', () => {
  it('pulls the code out of a pasted meta tag', () => {
    expect(
      extractVerificationCode('<meta name="google-site-verification" content="abc_DEF-123" />'),
    ).toBe('abc_DEF-123');
    expect(extractVerificationCode(" <meta name='msvalidate.01' content='0A1B2C'> ")).toBe(
      '0A1B2C',
    );
    expect(extractVerificationCode(' plain-code ')).toBe('plain-code');
  });

  it('normalises and validates IDs', () => {
    const s = seoSettingsSchema.parse({
      ga4MeasurementId: ' g-abc123xyz ',
      clarityProjectId: 'AbC123de',
    });
    expect(s.ga4MeasurementId).toBe('G-ABC123XYZ');
    expect(s.clarityProjectId).toBe('abc123de');
    expect(seoSettingsSchema.safeParse({ ga4MeasurementId: 'UA-1234-1' }).success).toBe(false);
    expect(seoSettingsSchema.parse({ metaPixelId: ' 123456789012345 ' }).metaPixelId).toBe(
      '123456789012345',
    );
    expect(seoSettingsSchema.safeParse({ metaPixelId: 'fbq(123)' }).success).toBe(false);
  });

  it('rejects markup that is not a verification code', () => {
    expect(
      seoSettingsSchema.safeParse({ googleSiteVerification: '"><script>alert(1)</script>' })
        .success,
    ).toBe(false);
  });

  it('falls back to defaults for unreadable stored values', () => {
    expect(parseSeoSettings({ ga4MeasurementId: 42 })).toEqual(DEFAULT_SEO_SETTINGS);
    expect(DEFAULT_SEO_SETTINGS.aiCrawlersAllowed).toBe(true);
    expect(DEFAULT_SEO_SETTINGS.indexNowEnabled).toBe(true);
  });
});

describe('email opt-out', () => {
  it('normalises the address and rejects junk', async () => {
    const { emailOptOutSchema } = await import('./sales');
    expect(emailOptOutSchema.parse({ email: ' Test@Example.COM ' }).email).toBe('test@example.com');
    expect(emailOptOutSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
  });
});
