import { describe, expect, it, vi } from 'vitest';
import { generateIndexNowKey, isValidIndexNowKey, sitemapLocs, submitIndexNow } from './seo';

describe('IndexNow', () => {
  it('reads page addresses from a sitemap', () => {
    expect(
      sitemapLocs(
        '<urlset><url><loc>https://x.in/a/?a=1&amp;b=2</loc></url><url><loc>https://x.in/b/</loc></url></urlset>',
      ),
    ).toEqual(['https://x.in/a/?a=1&b=2', 'https://x.in/b/']);
  });

  it('generates valid, distinct keys', () => {
    const k = generateIndexNowKey();
    expect(isValidIndexNowKey(k)).toBe(true);
    expect(k).not.toBe(generateIndexNowKey());
    expect(isValidIndexNowKey('bad key!')).toBe(false);
  });

  it('submits only same-host URLs, once each, with the key location', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 202 }));
    const r = await submitIndexNow({
      siteUrl: 'https://www.doctordm.com',
      key: 'abcdef1234',
      urls: [
        'https://www.doctordm.com/professional/a/',
        'https://www.doctordm.com/professional/a/',
        'https://evil.example/x',
        'not a url',
      ],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(r).toEqual({ submitted: 1, statuses: [202] });
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(JSON.parse(init.body as string)).toEqual({
      host: 'www.doctordm.com',
      key: 'abcdef1234',
      keyLocation: 'https://www.doctordm.com/indexnow-key.txt',
      urlList: ['https://www.doctordm.com/professional/a/'],
    });
  });

  it('sends nothing when there is nothing to send', async () => {
    const fetchImpl = vi.fn();
    const r = await submitIndexNow({
      siteUrl: 'https://x.in',
      key: 'abcdef1234',
      urls: [],
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(r).toEqual({ submitted: 0, statuses: [] });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
