import { sitemapIndexEntries } from '@/lib/sitemap';
import { indexXml } from '@/lib/sitemap-xml';
import { indexingAllowed } from '@/lib/site';

export const dynamic = 'force-dynamic';

const XML = {
  'Content-Type': 'application/xml; charset=utf-8',
  'Cache-Control': 'public, max-age=3600',
};

export async function GET() {
  if (!indexingAllowed()) return new Response('Not found', { status: 404 });
  return new Response(indexXml(await sitemapIndexEntries()), { headers: XML });
}
