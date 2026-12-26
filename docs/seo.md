# Search visibility (SEO and AI search)

PRD part 21 (SEO and AI search) and 22.1–22.2 (analytics, Search Console). This document describes what is
built, where it lives and how to switch it on in production.

## Admin: Search integrations (`/admin/seo/`)

Staff with the `settings.manage` permission (Super Administrator by default) manage everything below without a
redeploy. Settings are stored as one JSON row in `system_settings` (key `seo.integrations`, validated by
`seoSettingsSchema` in `packages/validation`) and every change writes `audit_logs` (`settings.seo_updated`).
Pages pick up a change within about a minute (cached for 60 s).

| Setting                      | Effect                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google site verification     | `<meta name="google-site-verification">` on every page. Paste the code or the whole meta tag.                                                                                                                                                                                                                                                                                                           |
| Bing (`msvalidate.01`)       | Bing Webmaster Tools verification. Bing also feeds ChatGPT search and Copilot.                                                                                                                                                                                                                                                                                                                          |
| Yandex                       | Optional Yandex Webmaster verification.                                                                                                                                                                                                                                                                                                                                                                 |
| GA4 Measurement ID (`G-…`)   | Loads Google Analytics 4 for visitors who accept analytics cookies in the cookie banner.                                                                                                                                                                                                                                                                                                                |
| Microsoft Clarity project ID | Loads Clarity heatmaps and recordings for visitors who accept session recordings.                                                                                                                                                                                                                                                                                                                       |
| Meta Pixel ID                | Loads the Meta Pixel only on the pages for doctors and clinics (`/professionals/`, `/institutions/`, claim, registration and sign-up pages), only for visitors who accept advertising cookies. Sends `PageView` there, `Lead` when a claim or listing application is started and `CompleteRegistration` on sign-up, with no parameters. Never on patient search, listing or profile pages. Empty = off. |
| Ping IndexNow                | Tell IndexNow engines about new and changed profiles (on by default).                                                                                                                                                                                                                                                                                                                                   |
| Allow AI crawlers            | Allow or block AI search and training bots in robots.txt (on by default).                                                                                                                                                                                                                                                                                                                               |

API: `GET`/`PUT /api/v1/admin/seo/settings`, `POST /api/v1/admin/seo/indexnow` (body `{ urls?: string[] }`).

## Production checklist

1. Set `SITE_URL=https://www.doctordm.com` (API, web and importer) and `NEXT_PUBLIC_ALLOW_INDEXING=true` (web, at
   build time). Without both, every page is `noindex`, robots.txt blocks everything and nothing is submitted.
2. Re-run the reference seed once so the `settings.manage` permission exists.
3. In `/admin/seo/`: paste the Google and Bing verification codes, then verify in each console.
4. Submit `https://www.doctordm.com/sitemap.xml` in Google Search Console and Bing Webmaster Tools.
5. Paste the GA4 Measurement ID. In GA4 → Admin → Data streams → Enhanced measurement, turn **off** "Page
   changes based on browser history events" (the site sends its own page views and skips private pages), and
   mark `sign_up` and `claim_submitted` as key events (conversions).
6. Paste the Clarity project ID. In Clarity → Settings → Masking, choose **Strict**. Account and staff pages
   also carry `data-clarity-mask` so their text is never recorded.
7. Press "Submit changed pages now" once, to send every public profile to IndexNow.

## What search engines see

- **Metadata**: every public page has a title, description, canonical URL and Open Graph / X card tags.
- **Share images**: `/og/site.png`, `/og/professional/<slug>.png`, `/og/clinic/<slug>.png`,
  `/og/hospital/<slug>.png` (1200×630, generated on request, cached for a day). They show public fields only:
  name, role, qualifications, city, specialties or departments, and "Registration verified" when true.
- **Structured data** (schema.org JSON-LD, `apps/web/lib/jsonld.ts`): `Organization` and `WebSite` (with search
  action) on every page; `BreadcrumbList` wherever breadcrumbs show; `Person` with credentials, council
  membership and confirmed workplaces on professional profiles; `Hospital`, `MedicalClinic`, `DiagnosticLab` or
  `Dentist` with address, geo and specialties on institution profiles; `FAQPage` on landing pages.
  **Never `AggregateRating` or `Review`**: DoctorDM does not publish ratings or reviews (PRD 21.3, product-owner
  decision 8 Dec 2026). Registration numbers are not placed in structured data.
- **robots.txt** (`app/robots.ts`): allows public pages, always blocks `/admin/`, `/account/`, `/api/`,
  `/claim-profile/`, `/login/`, `/signup/`, `/verify-email/`. The AI crawler switch covers GPTBot,
  OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, Google-Extended, ClaudeBot, Claude-SearchBot,
  Claude-User, Applebot-Extended, Amazonbot, CCBot, meta-externalagent and Bytespider (`AI_CRAWLERS` in
  `packages/shared`). Googlebot and Bingbot are never blocked by it.
- **Sitemaps**: `/sitemap.xml` is an index of `/sitemaps/pages.xml`, `/sitemaps/locations.xml`,
  `/sitemaps/professionals-N.xml` and `/sitemaps/institutions-N.xml` (10,000 URLs per file). `<lastmod>` is the
  record's real `updated_at`. Sample records are never listed.
- **llms.txt / llms-full.txt** ([llmstxt.org](https://llmstxt.org)): a Markdown guide for AI assistants with the
  facts they should cite (what verification means, neutral ordering, no ratings), the main sections, every city
  with enough listings and its top specialty pages; the full file adds every city × specialty page and every
  clinic and hospital by city.

## Landing pages (programmatic SEO)

Built from live data, never from templates with invented text (`apps/web/lib/landing.ts`):

| Page                               | Example                                |
| ---------------------------------- | -------------------------------------- |
| `/specialties/<specialty>/`        | Cardiology specialists in India        |
| `/locations/<city>/`               | Doctors, clinics and hospitals in Pune |
| `/locations/<city>/<specialty>/`   | Cardiology in Mumbai                   |
| `/locations/<city>/hospitals/`     | Hospitals in Pune                      |
| `/locations/<city>/clinics/`       | Clinics in Bengaluru                   |
| `/locations/<city>/<care>/`        | Dental clinics in Mumbai               |
| `/locations/<city>/<area>/`        | Clinics and hospitals in Powai, Mumbai |
| `/locations/<city>/<area>/<care>/` | Skin clinics in Andheri West, Mumbai   |

Every sentence and FAQ answer comes from counts in the database (listings, how many are registration
verified, today's month). A page is **indexable and in the sitemap only with at least 3 public listings**
(`MIN_LISTINGS_FOR_INDEX`); thinner pages and later result pages are `noindex, follow` (PRD 4.7: no indexable
pages with insufficient information; PRD 21.4: avoid thousands of thin pages).

### Area and care pages

`lib/care.ts` works out two things from facts a listing already has, without writing to the database:

- **Kind of care** (dental, skin, IVF, blood banks and so on): from the listing's type, name and departments. A
  name that does not say what the clinic does is left out rather than guessed, and the pages say the grouping is
  not a check of services. Ambulance, blood bank and home-care listings never appear on hospital, clinic or
  medical care pages for an area.
- **Area**: the address's locality when set, otherwise the area at the end of the imported address line
  ("…, Shastri Nagar, Andheri West"). Roads, landmarks and block numbers are ignored.

`lib/place-index.ts` builds the city → area → care tree and `lib/places.ts` keeps it in memory for 5 minutes.
Rules against thin or repeated pages:

- indexable, linked and in the sitemap only with **5 or more** listings (`MIN_LISTINGS_FOR_CARE_PAGE`); 1 to 4 is
  `noindex`, none is a 404, and pages appear by themselves as listings are added;
- an area that is at least 90% one side redirects to it (Bandra → Bandra West);
- a page whose list is at least 90% the same as a narrower or wider page has its canonical set to that page.

To add a kind of care, add an entry to `CARES`. Its slug must not equal a specialty slug.

Landing pages, city pages, footer, `/locations/`, specialty pages and every clinic and hospital profile link to
each other. Each list has `ItemList` structured data (names and links only). Contact details typed into an
imported address are removed from public pages (`publicAddressLine`).

## Faster indexing: IndexNow

[IndexNow](https://www.indexnow.org) tells Bing, Yandex, Seznam, Naver and Yep about a URL the moment it changes.
The key is generated on first use, stored in `system_settings` (`seo.indexnow`) and served at
`/indexnow-key.txt`. Submissions happen:

- after the listing importer publishes records (`pnpm db:import`, `--publish-imported`): every profile changed
  since the last full submission;
- when a claim is approved or suspended (the profile's verification label changes);
- when staff press "Submit changed pages now", which also sends every page in `/sitemaps/locations.xml`.

Failures are recorded (shown on the admin page) and never block publishing.

**Sitemap pings are not used**: Google retired its sitemap ping endpoint in 2023 and Bing replaced pings with
IndexNow. Google discovers changes from the sitemap's `<lastmod>`, which is accurate here.

## Analytics events (PRD 22.1)

Sent by `track()` in `apps/web/lib/analytics.ts`: `page_view` (path only, no query string),
`professional_profile_viewed`, `institution_profile_viewed`, `sign_up`, `claim_started`, `claim_submitted`.
No page views are sent for `/admin/`, `/account/`, `/claim-profile/`, `/verify-email/`, `/login/` or `/signup/`,
and no event carries form contents, contact details, registration numbers or document details.
`search_submitted` and `search_results_viewed` are defined and will be wired into the search form with the
redesign.

## Not built yet

- Google Search Console API connection (clicks, impressions, queries and sitemap status in admin, PRD 22.2).
  Needs a Google Cloud OAuth client; verification and sitemap submission work without it.
- `Article` structured data, once health resources (articles) exist.
- A cookie consent banner. Review with the privacy lawyer before turning on GA4 and Clarity in production
  (DPDP Act 2023).
