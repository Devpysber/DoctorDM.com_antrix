import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { CookieConsent } from '@/components/cookie-consent';
import { Analytics } from '@/components/analytics';
import { MetaPixel } from '@/components/meta-pixel';
import { JsonLd } from '@/components/json-ld';
import { OccasionChrome, OccasionProvider } from '@/components/occasion-theme';
import { SampleDataNotice } from '@/components/sample-tag';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { organizationJsonLd, websiteJsonLd } from '@/lib/jsonld';
import { PageBeacon, WhatsAppButton } from '@/components/whatsapp-button';
import { getWhatsAppEnabled } from '@/lib/sales-settings';
import { getLiveOccasion } from '@/lib/occasion-theme';
import { getSeoSettings } from '@/lib/seo-settings';
import { indexingAllowed, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/site';
import './globals.css';

const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const display = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

export async function generateMetadata(): Promise<Metadata> {
  // Verification codes come from admin (Search integrations) and are added to every page.
  const seo = await getSeoSettings();
  const other: Record<string, string> = {};
  if (seo.bingSiteVerification) other['msvalidate.01'] = seo.bingSiteVerification;
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: 'DoctorDM — Find Healthcare. Verify Information. Stay Connected.',
      template: '%s | DoctorDM',
    },
    description: SITE_DESCRIPTION,
    applicationName: SITE_NAME,
    // Site-wide share defaults only. A page that sets no openGraph of its own must not inherit the
    // home page's og:url and title, so link previews fall back to that page's own title and URL.
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      locale: 'en_IN',
      images: [{ url: '/og/site.png', width: 1200, height: 630, alt: SITE_NAME }],
    },
    twitter: { card: 'summary_large_image' },
    verification: {
      google: seo.googleSiteVerification || undefined,
      yandex: seo.yandexVerification || undefined,
      other,
    },
    // Development builds must never be indexed.
    robots: indexingAllowed() ? undefined : { index: false, follow: false },
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const showSampleNotice = !indexingAllowed();
  const seo = await getSeoSettings();
  const whatsapp = await getWhatsAppEnabled();
  const occasion = await getLiveOccasion();
  return (
    <html lang="en-IN" className={`${body.variable} ${display.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50"
        >
          Skip to content
        </a>
        <OccasionProvider live={occasion}>
          {showSampleNotice && <SampleDataNotice />}
          <OccasionChrome />
          <SiteHeader />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </OccasionProvider>
        <JsonLd data={[organizationJsonLd(), websiteJsonLd()]} />
        <Analytics ga4Id={seo.ga4MeasurementId} clarityId={seo.clarityProjectId} />
        <MetaPixel pixelId={seo.metaPixelId} />
        <WhatsAppButton enabled={whatsapp} />
        <PageBeacon />
        <CookieConsent advertising={Boolean(seo.metaPixelId)} />
      </body>
    </html>
  );
}
