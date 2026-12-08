import { llmsFullTxt } from '@/lib/llms';
import { indexingAllowed } from '@/lib/site';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!indexingAllowed()) return new Response('Not found', { status: 404 });
  return new Response(await llmsFullTxt(), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
