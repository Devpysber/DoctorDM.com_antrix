import { AI_CRAWLERS, PRIVATE_PATHS } from '@doctordm/shared';
import type { MetadataRoute } from 'next';
import { getSeoSettings } from '@/lib/seo-settings';
import { absoluteUrl, indexingAllowed } from '@/lib/site';

export const dynamic = 'force-dynamic';

/**
 * robots.txt. Non-production builds block everything. In production, private paths are always
 * blocked, and the admin "AI crawlers" switch allows or blocks AI search and training bots.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  if (!indexingAllowed()) return { rules: [{ userAgent: '*', disallow: '/' }] };
  const settings = await getSeoSettings();
  const privatePaths = [...PRIVATE_PATHS];
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: privatePaths },
      settings.aiCrawlersAllowed
        ? { userAgent: [...AI_CRAWLERS], allow: '/', disallow: privatePaths }
        : { userAgent: [...AI_CRAWLERS], disallow: '/' },
    ],
    sitemap: absoluteUrl('/sitemap.xml'),
  };
}
