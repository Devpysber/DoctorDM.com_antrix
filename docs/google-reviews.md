# Google ratings and reviews on clinic and hospital profiles

Clinic and hospital profiles show the listing's Google rating and up to five Google reviews, fetched
live from the [Places API (New)](https://developers.google.com/maps/documentation/places/web-service/place-details).
Requested by the product owner on 8 Dec 2026.

## What is stored, and what is not

Google's [Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies)
let us store the **place ID** indefinitely and nothing else. So:

| Data                                       | Stored?                                                            |
| ------------------------------------------ | ------------------------------------------------------------------ |
| Place ID                                   | Yes: `institution_branches.google_place_id`                        |
| When the place ID lookup last ran          | Yes: `institution_branches.google_place_checked_at`                |
| Rating, review count, review text, authors | **No.** Fetched per visit, sent with `Cache-Control: no-store`     |
| Ratings in the import files ("Rated 4.9…") | **No.** Scraped Maps content; never imported (docs/data-import.md) |

There is no AggregateRating or Review structured data (PRD 21.3, and Google's rules on self-serving
review markup), and review text is loaded in the browser after the page, so it is not part of DoctorDM's
indexed content.

## How it works

1. `pnpm db:resolve-places` looks up each public, unclaimed branch with Places Text Search
   (`places.id,displayName,formattedAddress,googleMapsUri`). A candidate is accepted when its Maps CID
   equals the CID from our import, or when its PIN code matches and its distinctive name words agree
   (Dice ≥ 0.5, generic words like "clinic" ignored). Ties and doubtful results are left unmatched. Only
   the place ID is saved. Options: `--dry-run`, `--limit N`, `--recheck-days N`, `--include-claimed`.
2. The profile page renders a **Google reviews** card. When the section scrolls into view the browser
   calls `GET /api/google-reviews/:branchId/`, which looks up the branch's place ID (public institutions
   only, so the key is not an open proxy), calls Place Details with the field mask
   `rating,userRatingCount,reviews,googleMapsUri,googleMapsLinks`, and returns the result unchanged except
   for dropping links that are not https Google links. 30 requests per minute per IP.
3. Without a key, or when Google fails, the card is a **Read reviews on Google Maps** link, built from
   the place ID or the imported Google CID. Listings with neither show no card.

## Display rules followed

- Every review shows the author's name (linked to their Google profile), photo, star rating and
  relative date, in Google's order. Text is never edited; long text is collapsed with "Read more".
- Translated reviews say "Translated by Google" and can show the original.
- "Report" (Google's `flagContentUri`), "View on Google" per review, "All reviews on Google Maps" and
  "Write a review" links are shown when Google provides them.
- "from Google Maps" attribution sits beside the heading, and a notice explains the order and that
  DoctorDM does not write, edit, filter or verify reviews and that they are not an assessment of
  clinical quality.
- Doctor profiles do not show reviews: professionals do not come from Google listings, PRD 17.6 rules
  out a doctor-rating product, and NMC rules limit testimonials for practitioners.

## Setup

1. In Google Cloud, enable **Places API (New)**, create an API key restricted to that API and to your
   server's IP addresses, and set budget alerts and a per-day quota.
2. Put it in the environment as `GOOGLE_MAPS_SERVER_KEY` (web app and CLI). Never in client code.
3. Run `pnpm db:resolve-places -- --dry-run --limit 50`, check the report, then run without `--dry-run`.

**Cost** (Google's price list, check before launch): Text Search Pro once per branch (about 3,900
lookups for the current import), and Place Details with reviews (Enterprise + Atmosphere) once per
profile view that scrolls to the reviews. Google's monthly free usage covers a few thousand of each;
beyond that the per-view cost grows with traffic, so set a quota.

## Open points

- PRD 17.6 says no doctor-rating or testimonial product in the MVP. This feature shows Google's own
  reviews of institutions, by product-owner request; legal review should confirm it before launch.
- Claimed listings are skipped by the resolver until owners can link or unlink their Google listing.
