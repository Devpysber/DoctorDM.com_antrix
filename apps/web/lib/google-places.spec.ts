import { describe, expect, it, vi } from 'vitest';
import {
  fetchPlaceReviews,
  googleMapsLink,
  isPlaceId,
  PLACE_DETAILS_FIELDS,
  safeGoogleUrl,
  toReviewsData,
} from './google-places';
import { createRateLimiter } from './rate-limit';

const sample = {
  rating: 4.56,
  userRatingCount: 1234,
  googleMapsUri: 'https://maps.google.com/?cid=123456',
  googleMapsLinks: {
    reviewsUri: 'https://www.google.com/maps/place//data=reviews',
    writeAReviewUri: 'https://www.google.com/maps/place//data=write',
  },
  reviews: [
    {
      rating: 5,
      relativePublishTimeDescription: '2 weeks ago',
      publishTime: '2026-11-20T10:00:00Z',
      text: { text: 'Very caring staff.', languageCode: 'en' },
      originalText: { text: 'बहुत अच्छा स्टाफ।', languageCode: 'hi' },
      authorAttribution: {
        displayName: 'Asha',
        uri: 'https://www.google.com/maps/contrib/1',
        photoUri: 'https://lh3.googleusercontent.com/a/x',
      },
      googleMapsUri: 'https://www.google.com/maps/reviews/data=1',
      flagContentUri: 'https://www.google.com/local/review/rap/report?x',
    },
    {
      rating: 3,
      text: { text: 'Long wait.', languageCode: 'en' },
      originalText: { text: 'Long wait.', languageCode: 'en' },
      authorAttribution: { displayName: 'Ravi', uri: 'javascript:alert(1)' },
    },
  ],
};

describe('toReviewsData', () => {
  it('keeps Google order and text, and marks translations', () => {
    const d = toReviewsData(sample);
    expect(d.rating).toBe(4.56);
    expect(d.ratingCount).toBe(1234);
    expect(d.reviewsUrl).toContain('data=reviews');
    expect(d.reviews.map((r) => r.authorName)).toEqual(['Asha', 'Ravi']);
    expect(d.reviews[0]).toMatchObject({
      text: 'Very caring staff.',
      originalText: 'बहुत अच्छा स्टाफ।',
      originalLanguage: 'hi',
      authorPhotoUrl: 'https://lh3.googleusercontent.com/a/x',
    });
    expect(d.reviews[1]!.originalText).toBeUndefined();
  });

  it('drops links that are not https Google links', () => {
    expect(toReviewsData(sample).reviews[1]!.authorUrl).toBeUndefined();
    expect(safeGoogleUrl('https://evil.example/google.com')).toBeUndefined();
    expect(safeGoogleUrl('http://www.google.com/maps')).toBeUndefined();
    expect(safeGoogleUrl('https://www.google.co.in/maps')).toBe('https://www.google.co.in/maps');
  });

  it('caps at five reviews and handles an empty place', () => {
    const many = { reviews: Array.from({ length: 8 }, () => sample.reviews[1]!) };
    expect(toReviewsData(many).reviews).toHaveLength(5);
    expect(toReviewsData({})).toMatchObject({ ratingCount: 0, reviews: [] });
  });
});

describe('links and ids', () => {
  it('builds a Maps link from a place ID, else from a CID', () => {
    expect(googleMapsLink({ placeId: 'ChIJabc123xyz' })).toBe(
      'https://www.google.com/maps/place/?q=place_id:ChIJabc123xyz',
    );
    expect(googleMapsLink({ cid: '9482668215915827986' })).toBe(
      'https://maps.google.com/?cid=9482668215915827986',
    );
    expect(googleMapsLink({ cid: 'x' })).toBeUndefined();
  });

  it('accepts only place-ID-shaped tokens', () => {
    expect(isPlaceId('ChIJN1t_tDeuEmsRUsoyG83frY4')).toBe(true);
    expect(isPlaceId('../places:searchText')).toBe(false);
  });
});

describe('fetchPlaceReviews', () => {
  it('requests only the review fields, uncached', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(JSON.stringify(sample)));
    await fetchPlaceReviews('ChIJN1t_tDeuEmsRUsoyG83frY4', 'KEY', fetchFn);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe(
      'https://places.googleapis.com/v1/places/ChIJN1t_tDeuEmsRUsoyG83frY4?languageCode=en&regionCode=in',
    );
    expect(init.headers['X-Goog-FieldMask']).toBe(PLACE_DETAILS_FIELDS);
    expect(init.cache).toBe('no-store');
  });

  it('refuses a malformed place ID without calling Google', async () => {
    const fetchFn = vi.fn();
    await expect(fetchPlaceReviews('a/b', 'KEY', fetchFn)).rejects.toThrow();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('createRateLimiter', () => {
  it('allows up to the limit per window', () => {
    const allow = createRateLimiter({ limit: 2, windowMs: 1000 });
    expect([allow('a', 0), allow('a', 1), allow('a', 2), allow('b', 2)]).toEqual([
      true,
      true,
      false,
      true,
    ]);
    expect(allow('a', 1001)).toBe(true);
  });
});
