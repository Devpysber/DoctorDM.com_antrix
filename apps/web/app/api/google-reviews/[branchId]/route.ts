import { NextResponse, type NextRequest } from 'next/server';
import { getBranchPlaceId } from '@/lib/directory';
import { fetchPlaceReviews } from '@/lib/google-places';
import { createRateLimiter } from '@/lib/rate-limit';

/**
 * GET /api/google-reviews/:branchId/ — Google rating and up to five reviews for a public
 * clinic or hospital branch, fetched live from the Places API. Never cached or stored
 * (Google Maps Platform terms). Only branches in our directory can be looked up, so the
 * server key cannot be used as an open proxy.
 */
export const dynamic = 'force-dynamic';

const allow = createRateLimiter({ limit: 30, windowMs: 60_000 });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noStore = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };

function error(statusCode: number, err: string, message: string) {
  return NextResponse.json(
    { statusCode, error: err, message },
    { status: statusCode, headers: noStore },
  );
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ branchId: string }> }) {
  const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!apiKey) return error(404, 'Not Found', 'Google reviews are not enabled.');
  const { branchId } = await params;
  if (!UUID.test(branchId)) return error(404, 'Not Found', 'Unknown location.');
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!allow(ip)) return error(429, 'Too Many Requests', 'Please try again in a minute.');
  const placeId = await getBranchPlaceId(branchId);
  if (!placeId) return error(404, 'Not Found', 'No Google listing is linked to this location.');
  try {
    const data = await fetchPlaceReviews(placeId, apiKey);
    return NextResponse.json(data, { headers: noStore });
  } catch (e) {
    console.error('google-reviews:', (e as Error).message);
    return error(502, 'Bad Gateway', 'Google reviews are unavailable right now.');
  }
}
