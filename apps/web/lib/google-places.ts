/**
 * Google ratings and reviews for institution profiles, fetched live from the Places API (New).
 *
 * Google's Places API policies allow storing only the place ID. Ratings and review content are
 * fetched for each visit, passed through unchanged and never cached or stored by DoctorDM.
 * https://developers.google.com/maps/documentation/places/web-service/policies
 */

export const PLACE_DETAILS_FIELDS = 'rating,userRatingCount,reviews,googleMapsUri,googleMapsLinks';

export interface GoogleReview {
  authorName: string;
  authorUrl?: string;
  authorPhotoUrl?: string;
  rating: number;
  relativeTime: string;
  publishTime?: string;
  text: string;
  /** Set when Google translated the review; holds the text as written. */
  originalText?: string;
  originalLanguage?: string;
  reviewUrl?: string;
  flagUrl?: string;
}

export interface GoogleReviewsData {
  rating?: number;
  ratingCount: number;
  mapsUrl?: string;
  reviewsUrl?: string;
  writeReviewUrl?: string;
  reviews: GoogleReview[];
}

/** Google place IDs are URL-safe tokens; anything else is refused before it reaches Google. */
export function isPlaceId(id: string): boolean {
  return /^[A-Za-z0-9_-]{10,300}$/.test(id);
}

/** Only https links on Google domains are passed on to the page. */
export function safeGoogleUrl(u: unknown): string | undefined {
  if (typeof u !== 'string') return undefined;
  try {
    const url = new URL(u);
    if (url.protocol !== 'https:') return undefined;
    const host = url.hostname;
    const ok =
      /(^|\.)google\.[a-z.]+$/.test(host) ||
      host === 'goo.gl' ||
      host.endsWith('.googleusercontent.com') ||
      host.endsWith('.ggpht.com');
    return ok ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Link to the listing on Google Maps from what we store (place ID, else imported CID). */
export function googleMapsLink(ref: { placeId?: string | null; cid?: string | null }) {
  if (ref.placeId) {
    return `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(ref.placeId)}`;
  }
  if (ref.cid && /^\d{5,20}$/.test(ref.cid)) return `https://maps.google.com/?cid=${ref.cid}`;
  return undefined;
}

interface PlacesLocalizedText {
  text?: string;
  languageCode?: string;
}
interface PlacesReview {
  rating?: number;
  relativePublishTimeDescription?: string;
  publishTime?: string;
  text?: PlacesLocalizedText;
  originalText?: PlacesLocalizedText;
  authorAttribution?: { displayName?: string; uri?: string; photoUri?: string };
  googleMapsUri?: string;
  flagContentUri?: string;
}
export interface PlaceDetailsResponse {
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  googleMapsLinks?: { reviewsUri?: string; writeAReviewUri?: string; placeUri?: string };
  reviews?: PlacesReview[];
}

const clampRating = (n: unknown) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(5, Math.max(0, n)) : undefined;

/** Keeps the fields the page shows, in Google's order, without changing any review text. */
export function toReviewsData(p: PlaceDetailsResponse): GoogleReviewsData {
  return {
    rating: clampRating(p.rating),
    ratingCount:
      typeof p.userRatingCount === 'number' && p.userRatingCount > 0 ? p.userRatingCount : 0,
    mapsUrl: safeGoogleUrl(p.googleMapsLinks?.placeUri ?? p.googleMapsUri),
    reviewsUrl: safeGoogleUrl(p.googleMapsLinks?.reviewsUri ?? p.googleMapsUri),
    writeReviewUrl: safeGoogleUrl(p.googleMapsLinks?.writeAReviewUri),
    reviews: (p.reviews ?? []).slice(0, 5).flatMap((r): GoogleReview[] => {
      const text = r.text?.text ?? r.originalText?.text ?? '';
      const rating = clampRating(r.rating);
      if (rating === undefined) return [];
      const translated =
        !!r.originalText?.text &&
        !!r.text?.text &&
        r.originalText.languageCode !== r.text.languageCode;
      return [
        {
          authorName: r.authorAttribution?.displayName || 'A Google user',
          authorUrl: safeGoogleUrl(r.authorAttribution?.uri),
          authorPhotoUrl: safeGoogleUrl(r.authorAttribution?.photoUri),
          rating,
          relativeTime: r.relativePublishTimeDescription ?? '',
          publishTime: r.publishTime,
          text,
          originalText: translated ? r.originalText?.text : undefined,
          originalLanguage: translated ? r.originalText?.languageCode : undefined,
          reviewUrl: safeGoogleUrl(r.googleMapsUri),
          flagUrl: safeGoogleUrl(r.flagContentUri),
        },
      ];
    }),
  };
}

export async function fetchPlaceReviews(
  placeId: string,
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<GoogleReviewsData> {
  if (!isPlaceId(placeId)) throw new Error('Invalid place ID');
  const url = `https://places.googleapis.com/v1/places/${placeId}?languageCode=en&regionCode=in`;
  const res = await fetchFn(url, {
    headers: { 'X-Goog-Api-Key': apiKey, 'X-Goog-FieldMask': PLACE_DETAILS_FIELDS },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Place Details failed: HTTP ${res.status}`);
  return toReviewsData((await res.json()) as PlaceDetailsResponse);
}
