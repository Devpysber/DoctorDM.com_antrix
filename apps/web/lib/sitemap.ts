import 'server-only';
import { db } from './db';
import { PUBLIC } from './directory';
import { landingPages } from './seo-pages';
import { absoluteUrl } from './site';
import type { SitemapEntry } from './sitemap-xml';

/**
 * XML sitemaps (PRD 21.2). /sitemap.xml is an index pointing at:
 *   pages.xml            fixed pages (home, directories, policies)
 *   locations.xml        city, specialty and city × specialty pages with enough listings
 *   professionals-N.xml  public professional profiles, 10,000 per file
 *   institutions-N.xml   public clinic and hospital profiles, 10,000 per file
 * <lastmod> carries the record's real updated_at: Google reads it instead of sitemap pings.
 */

export const SITEMAP_CHUNK = 10_000;
const PUBLIC_LIVE = { ...PUBLIC, isSample: false } as const;

export const STATIC_PATHS = [
  '/',
  '/find-a-doctor/',
  '/clinics/',
  '/hospitals/',
  '/specialties/',
  '/locations/',
  '/professionals/',
  '/institutions/',
  '/health-resources/',
  '/about/',
  '/contact/',
  '/verification-policy/',
  '/professional-policy/',
  '/privacy/',
  '/terms/',
  '/institution-registration/',
];

export async function sitemapIndexEntries(): Promise<SitemapEntry[]> {
  const [pros, insts] = await Promise.all([
    db.professional.aggregate({ where: PUBLIC_LIVE, _count: true, _max: { updatedAt: true } }),
    db.institution.aggregate({ where: PUBLIC_LIVE, _count: true, _max: { updatedAt: true } }),
  ]);
  // No child sitemap for a kind with no public records yet, so crawlers are not sent to empty files.
  const chunks = (n: number) => Math.ceil(n / SITEMAP_CHUNK);
  return [
    { loc: absoluteUrl('/sitemaps/pages.xml') },
    { loc: absoluteUrl('/sitemaps/locations.xml') },
    ...Array.from({ length: chunks(pros._count) }, (_, i) => ({
      loc: absoluteUrl(`/sitemaps/professionals-${i + 1}.xml`),
      lastmod: pros._max.updatedAt,
    })),
    ...Array.from({ length: chunks(insts._count) }, (_, i) => ({
      loc: absoluteUrl(`/sitemaps/institutions-${i + 1}.xml`),
      lastmod: insts._max.updatedAt,
    })),
  ];
}

/** Entries of one child sitemap, or null when the name is not a sitemap. */
export async function sitemapEntries(name: string): Promise<SitemapEntry[] | null> {
  if (name === 'pages.xml') return STATIC_PATHS.map((p) => ({ loc: absoluteUrl(p) }));
  if (name === 'locations.xml')
    return (await landingPages()).map((p) => ({
      loc: absoluteUrl(p.path),
      lastmod: p.lastModified,
    }));
  const m = /^(professionals|institutions)-(\d{1,5})\.xml$/.exec(name);
  if (!m) return null;
  const skip = (Number(m[2]) - 1) * SITEMAP_CHUNK;
  if (skip < 0) return null;
  if (m[1] === 'professionals') {
    const rows = await db.professional.findMany({
      where: PUBLIC_LIVE,
      select: { slug: true, updatedAt: true },
      orderBy: { id: 'asc' },
      skip,
      take: SITEMAP_CHUNK,
    });
    return rows.map((r) => ({
      loc: absoluteUrl(`/professional/${r.slug}/`),
      lastmod: r.updatedAt,
    }));
  }
  const rows = await db.institution.findMany({
    where: PUBLIC_LIVE,
    select: { slug: true, type: true, updatedAt: true },
    orderBy: { id: 'asc' },
    skip,
    take: SITEMAP_CHUNK,
  });
  return rows.map((r) => ({
    loc: absoluteUrl(`/${r.type === 'HOSPITAL' ? 'hospital' : 'clinic'}/${r.slug}/`),
    lastmod: r.updatedAt,
  }));
}
