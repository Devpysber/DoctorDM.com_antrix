/** Page types counted in site_traffic_daily, from the public URL structure (PRD 4.4). */
export type PageType =
  'home' | 'listing' | 'search' | 'location' | 'specialty' | 'content' | 'other';

export type ClassifiedPath = {
  pageType: PageType;
  listing?: { kind: 'institution' | 'professional'; slug: string };
};

const PRIVATE =
  /^\/(admin|account|dashboard|claim-profile|verify-email|login|signup|api|__staging|email-preferences)(\/|$)/;

/** Which kind of page a path is, or null for private pages that are never counted. */
export function classifyPath(path: string): ClassifiedPath | null {
  if (PRIVATE.test(path)) return null;
  if (path === '/' || path === '') return { pageType: 'home' };
  const m = /^\/(hospital|clinic|professional)\/([a-z0-9-]{1,200})\/?$/.exec(path);
  if (m)
    return {
      pageType: 'listing',
      listing: { kind: m[1] === 'professional' ? 'professional' : 'institution', slug: m[2]! },
    };
  if (/^\/(find-a-doctor|hospitals|clinics|professionals|institutions)(\/|$)/.test(path))
    return { pageType: 'search' };
  if (/^\/locations(\/|$)/.test(path)) return { pageType: 'location' };
  if (/^\/specialties(\/|$)/.test(path)) return { pageType: 'specialty' };
  if (/^\/(health-resources|about|for-doctors|contact)(\/|$)/.test(path))
    return { pageType: 'content' };
  return { pageType: 'other' };
}

/** Crawlers, link previews and headless browsers are not visitors. */
export function isBot(userAgent: string | undefined): boolean {
  if (!userAgent) return true;
  return /bot|crawl|spider|slurp|preview|headless|lighthouse|pingdom|monitor|facebookexternalhit|whatsapp|curl|wget|python|axios|node-fetch|go-http/i.test(
    userAgent,
  );
}
