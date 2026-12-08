import { sitemapEntries } from '@/lib/sitemap';
import { urlsetXml } from '@/lib/sitemap-xml';
import { indexingAllowed } from '@/lib/site';

export const dynamic = 'force-dynamic';

const XML = {
  'Content-Type': 'application/xml; charset=utf-8',
  'Cache-Control': 'public, max-age=3600',
};

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  if (!indexingAllowed()) return new Response('Not found', { status: 404 });
  const entries = await sitemapEntries((await params).name);
  if (!entries) return new Response('Not found', { status: 404 });
  return new Response(urlsetXml(entries), { headers: XML });
}
