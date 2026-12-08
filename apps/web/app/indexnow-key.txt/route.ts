import { getIndexNowKey } from '@/lib/seo-settings';

export const dynamic = 'force-dynamic';

/** IndexNow fetches this file to confirm that submissions come from the site owner. */
export async function GET() {
  const key = await getIndexNowKey();
  if (!key) return new Response('Not found', { status: 404 });
  return new Response(key, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
