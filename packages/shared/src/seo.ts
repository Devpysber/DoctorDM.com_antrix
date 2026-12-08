/**
 * Search-engine helpers shared by the web app, the API and the listing importer.
 * Pure functions plus `fetch`, so every runtime can use them.
 */

/**
 * Crawlers that read pages for AI answers or AI training. The admin "AI crawlers" switch allows
 * or blocks all of them in robots.txt. Regular search crawlers (Googlebot, Bingbot) are never
 * blocked by the switch: blocking them would remove the site from search.
 */
export const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'PerplexityBot',
  'Perplexity-User',
  'Google-Extended',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'Applebot-Extended',
  'Amazonbot',
  'CCBot',
  'meta-externalagent',
  'Bytespider',
] as const;

/** Paths that must never be crawled: accounts, staff tools, claims and the API. */
export const PRIVATE_PATHS = [
  '/admin/',
  '/account/',
  '/api/',
  '/claim-profile/',
  '/login/',
  '/signup/',
  '/verify-email/',
] as const;

/** Where the IndexNow key file is served; IndexNow fetches it to prove we own the host. */
export const INDEXNOW_KEY_PATH = '/indexnow-key.txt';
/** Public URL paths of directory records (PRD 4.2–4.4). */
export const profilePath = {
  professional: (slug: string) => `/professional/${slug}/`,
  institution: (slug: string, type: string) =>
    type === 'HOSPITAL' ? `/hospital/${slug}/` : `/clinic/${slug}/`,
};
