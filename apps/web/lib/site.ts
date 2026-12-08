import type { Metadata } from 'next';

/**
 * The public origin of the website. Set SITE_URL in production (e.g. https://www.doctordm.com);
 * it builds canonical URLs, sitemaps, Open Graph URLs and structured data.
 */
export const SITE_URL = (process.env.SITE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
export const SITE_NAME = 'DoctorDM';
export const SITE_TAGLINE = 'Find Healthcare. Verify Information. Stay Connected.';
export const SITE_DESCRIPTION =
  'Discover healthcare professionals, clinics and hospitals in India. Access accurate professional and institutional information.';

export const absoluteUrl = (path: string) => new URL(path, `${SITE_URL}/`).toString();

/** Only production sets NEXT_PUBLIC_ALLOW_INDEXING=true; every other build stays out of search. */
export const indexingAllowed = () => process.env.NEXT_PUBLIC_ALLOW_INDEXING === 'true';

/**
 * A city or specialty listing page is indexable only with at least this many public listings.
 * PRD 4.7 / 21.4: no indexable pages with insufficient information, no thousands of thin pages.
 */
export const MIN_LISTINGS_FOR_INDEX = 3;

/**
 * A page's full Open Graph block. Next.js replaces (does not merge) the parent's openGraph, so
 * every page that sets one passes through here to keep the site name, locale and an image.
 */
export function openGraph(o: {
  path: string;
  title: string;
  description: string;
  image?: string;
  imageAlt?: string;
  type?: 'website' | 'profile';
}): NonNullable<Metadata['openGraph']> {
  return {
    type: o.type ?? 'website',
    siteName: SITE_NAME,
    locale: 'en_IN',
    url: o.path,
    title: o.title,
    description: o.description,
    images: [
      { url: o.image ?? '/og/site.png', width: 1200, height: 630, alt: o.imageAlt ?? SITE_NAME },
    ],
  } as const;
}
