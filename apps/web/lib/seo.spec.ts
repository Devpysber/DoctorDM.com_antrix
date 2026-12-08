import { describe, expect, it } from 'vitest';
import { isPrivatePath } from './analytics';
import { breadcrumbJsonLd, faqJsonLd, serializeJsonLd } from './jsonld';
import { escapeXml, indexXml, urlsetXml } from './sitemap-xml';

describe('structured data', () => {
  it('cannot break out of its script tag', () => {
    const out = serializeJsonLd({ name: '</script><script>alert(1)</script> & <!--' });
    expect(out).not.toMatch(/[<>&]/);
    expect(JSON.parse(out)).toEqual({ name: '</script><script>alert(1)</script> & <!--' });
  });

  it('builds breadcrumbs starting at Home with absolute URLs', () => {
    const b = breadcrumbJsonLd([{ href: '/locations/', label: 'Locations' }, { label: 'Pune' }]);
    const items = b.itemListElement as { position: number; name: string; item?: string }[];
    expect(items.map((i) => i.name)).toEqual(['Home', 'Locations', 'Pune']);
    expect(items[1]!.item).toMatch(/^https?:\/\/.+\/locations\/$/);
    expect(items[2]!.item).toBeUndefined();
  });

  it('builds FAQ data and never ratings or reviews', () => {
    const f = faqJsonLd([{ question: 'Q?', answer: 'A.' }]);
    expect(f['@type']).toBe('FAQPage');
    expect(JSON.stringify(f)).not.toMatch(/Rating|Review/);
  });
});

describe('analytics', () => {
  it('treats account, claim and staff pages as private', () => {
    for (const p of ['/admin/seo/', '/account/', '/claim-profile/x/', '/verify-email/', '/login/'])
      expect(isPrivatePath(p)).toBe(true);
    for (const p of ['/', '/professional/x/', '/locations/pune/', '/administration-guide/'])
      expect(isPrivatePath(p)).toBe(false);
  });
});

describe('sitemaps', () => {
  it('escapes URLs and writes lastmod', () => {
    expect(escapeXml(`a&b<c>'"`)).toBe('a&amp;b&lt;c&gt;&apos;&quot;');
    const xml = urlsetXml([
      { loc: 'https://x.in/a/?q=1&b=2', lastmod: new Date('2026-12-01T00:00:00Z') },
    ]);
    expect(xml).toContain('<loc>https://x.in/a/?q=1&amp;b=2</loc>');
    expect(xml).toContain('<lastmod>2026-12-01T00:00:00.000Z</lastmod>');
    expect(indexXml([{ loc: 'https://x.in/sitemaps/pages.xml' }])).toContain(
      '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>https://x.in/sitemaps/pages.xml</loc></sitemap>',
    );
  });
});
