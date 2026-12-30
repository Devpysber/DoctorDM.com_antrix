# Changelog

All notable changes to DoctorDM 2.0 are recorded here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow milestones until the first release.

## [Unreleased] — Legal compliance

### Added

- **`/report/`**: anyone can report a wrong listing, ask for their listing to be removed, report unlawful content, or ask to see, correct or delete their personal data or withdraw consent. They get a reference by email at once. "Report Incorrect Information" on every profile opens it for that listing (before, it only opened the contact page).
- Staff queue `/admin/requests/` (`compliance.review`), most urgent first, with the answer emailed to the person. Staff can hide the listing a request is about, and show it again; until now there was no way to take a listing down. Staff are emailed about new requests at `MAIL_REPLY_TO`.
- Text owners publish on their profile is refused if it claims to be the best, promises cures or results, offers discounts or mentions sex determination (`packages/validation/src/ad-claims.ts`).
- `docs/incident-response.md`: what to do in a data breach, with the CERT-In and DPDP deadlines.
- Migration `20261231090000_report_and_privacy_requests`.

### Changed

- Grievances are resolved in 7 days, not 15 (IT Rules amendment in force from 20 February 2026).
- WhatsApp consent now says the details are shared with the listing, as already happens for claimed listings. All three contact forms confirm the sender is 18 or older.
- Terms list prohibited content and say paid plans are a fixed fee, never per patient or enquiry. Privacy Notice now covers sales outreach, invitations, AI providers and processing outside India. Notice version `2026-12-31`.
- The home page, Terms and Verification Policy say that unclaimed listings come from public online business listings. The home page said official registers, which was not true of the launch data.

## [Unreleased] — Refer-a-friend

### Added

- **Invite & earn** (`/account/invite/`, short link `/invite`): every member gets a personal invite link and a prewritten, editable message for a doctor, a clinic or hospital, or a friend, shared in one tap through WhatsApp, the phone's share sheet, SMS, email or copy. The page shows shares, link visits, sign-ups and verified invites, a rank with a progress bar (Bronze, Silver, Gold, Platinum), badges, rewards and a monthly leaderboard (short names only, opt-out). Linked from the account page and both dashboards.
- Invite links `/r/CODE/` count the visit and remember the invite for 30 days; sign-up credits the referrer. An invite counts only once the invited account is verified (email for members, approved claim or listing for doctors, clinics and hospitals).
- Non-cash rewards, editable by staff: free Pro months for doctors, clinics and hospitals at verified-colleague milestones (1, 3 and 10 by default; staff switch them on), points with no cash value for members. Professionals never earn for bringing in patients (NMC). See `docs/referrals.md`.
- Anti-abuse: one mailbox (Gmail dots and +tags collapsed), account and phone count once; self-invites, sign-ups from the referrer's network, bursts from one network and more than 10 verified invites a day wait for a staff check.
- Staff pages `/admin/referrals/` (funnel, invites needing a check, links to CRM prospects), `/admin/referrals/rewards/` (switch on or revoke Pro months) and `/admin/referrals/settings/`, under the new `referrals.manage` permission.
- Sales CRM: an approved referred listing and its referrer get CRM activities, so sales can offer ads and marketing services to new verified listings and their advocates.
- Migration `20261221090000_referrals` (`referral_codes`, `referral_clicks_daily`, `referrals`, `referral_rewards`).

## [Unreleased] — Ready for paid ads

### Fixed

- **Intermittent HTTP 500 ("This page couldn't load") on the first visit.** The host starts the app on the first request after it was idle, and Next.js listened before the database was open, so that request failed and a reload worked. `scripts/staging/server.mjs` now holds page and API requests until the database (and API) are ready, and shows a self-refreshing "starting up" page only if that takes over 45 s (`DDM_READY_TIMEOUT_MS`). During a redeploy handover requests are held while the database socket is missing (checked every 0.5 s instead of 2 s), and public-page reads retry dropped database connections briefly (`apps/web/lib/db.ts`).
- Claim document upload: after each upload the document type now moves on to the next missing document. Before, it reset to the first one, so a second upload was saved as another registration certificate and "Submit for review" stayed disabled.
- `/dashboard` (named in approval emails) redirected to the account page instead of a 404. `/claim` goes to Claim Your Profile.

### Added

- **Meta Pixel** for ads to doctors and clinics, set on `/admin/seo/` (off until an ID is entered). It needs the visitor's new "Advertising" cookie consent (consent version 2, so everyone is asked again) and runs only on professional pages; Meta's automatic page-view and button tracking is off. Privacy notice updated.
- **For clinics** page (`/institutions/`, `/for-clinics`) rewritten as a landing page: search your listing, how claiming works, what you can manage, register if not listed.
- **`/unsubscribe/`**: anyone can stop DoctorDM marketing/outreach email to an address (`email_opt_outs`). Automated sequences skip those addresses; managers download the list on `/admin/sales/settings/`. `/email-preferences/` without a token shows the same form.

### Changed

- Wording made true for today's data: home hero ("Find doctors, clinics and hospitals, with the facts made clear"), "check what is verified" step, and the For doctors FAQ (DoctorDM is not a telemedicine or prescription service; not every listing is verified).
- Terms, Privacy Notice and Contact now name the Grievance Officer (Radha Shah) with a postal address (Mumbai; full street address still to come), set in `apps/web/lib/legal.ts`.
- Doctors who find no profile on Claim Your Profile get a clear "Create my free profile" button.
- WhatsApp button on the doctor and clinic pages asks about getting listed, and the WhatsApp message says the sender is a doctor or clinic.

## [Unreleased] — Clinic and hospital registration

### Added

- **Institution Registration** (`/institution-registration/`) is live instead of "upcoming release". A representative first searches for the establishment (listed ones go to the existing claim flow), then registers a new clinic, hospital or centre with its address, legal registration (Clinical Establishments Act 2010 / state act or licence, or ABDM HFR ID), issuing authority and their own details. It reuses the claim flow: official email code, private document upload (authorisation letter, registration certificate, photo ID), staff review, and the clinic dashboard after approval.
- Duplicate checks: same registration number already listed (send to claim) or under review; same name in the same city (shows the listings with claim links, then lets the applicant confirm theirs is different).
- `POST /api/v1/claims/new-institution-listing`.
- Structured error `details` are now passed through from services (used for similar-listing matches).

### Changed

- **Sign-up** now requires accepting the Terms of Use (with an 18+ confirmation) and consenting to a short DPDP Act privacy notice, recorded in `consent_records` with the notice version. `POST /auth/register` needs `termsAccepted` and `privacyConsent`.
- Approval of a new clinic or hospital publishes it and records its registration as an `institution_identifiers` row; suspension hides it again. IndexNow is pinged for institution pages too.
- The claim page's "no listing matches" for clinics now links to registration instead of the contact page.

## [Unreleased] — Dependency security patches

### Security

- Patched the 37 dependency vulnerabilities reported by Hostinger's scanner (2026-12-19): `next` 16.5.3, `nodemailer` 10.6.8, and pnpm overrides for transitive packages: `mysql2` 3.27.0 (via prisma, unused at runtime), `effect` 3.22.x (via @prisma/config), `unzipper` 0.12.5 and `uuid` 11.1.1 (via exceljs), `glob` 14 and `minimatch` 11 (via exceljs/archiver and dev tooling). `pnpm audit` reports no known vulnerabilities.

## [Unreleased] — SEO and launch fixes

### Fixed

- Canonical links on the home page and every fixed public page (directories, For Doctors, For Institutions, Locations, Specialties, policies), so search and filter variants such as `?q=` and `?page=` fold into one page in Google and Bing.
- `pages.xml` now lists the For Doctors (`/professionals/`) and For Institutions pages, the main registration landing pages.
- The sitemap index no longer points at an empty `professionals-1.xml` while no professional profile is public.
- Link previews (WhatsApp, Facebook, LinkedIn) of fixed pages showed the home page's title and URL; they now use the page's own title and description.
- City pages no longer say "0 professionals" in their search description; empty doctor sections now invite local doctors to get listed or claim a profile.

### Added

- Full **Terms of Use**, **Privacy Notice** (DPDP Act 2023: purposes, recipients, cookies, retention, rights, Grievance Officer) and **Professional Policy** pages, and a real **Contact** page, replacing the "coming soon" notices. The Privacy Notice no longer says callback numbers are checked by SMS. Operator name, contact email and "last updated" date live in `apps/web/lib/legal.ts`.
- Short redirect addresses for marketing: `/for-doctors`, `/doctors`, `/get-listed`, `/register`, `/for-clinics`, `/for-hospitals`.

### Changed

- Health Resources is out of the menus and the sitemap, and not indexed, until the first reviewed articles are published. The home page's "Healthcare resources: coming soon" section is removed too.

## [Unreleased] — Occasion theme

### Added

- **Occasion theme** (Admin → Website → Occasion theme, `settings.manage`): festive looks for the public site for Christmas, New Year, Makar Sankranti/Pongal/Lohri, Republic Day, Holi, Eid, World Health Day, National Doctors' Day, Independence Day, Ganesh Chaturthi, Onam, Navratri/Durga Puja/Dussehra, Diwali and long weekends. Apply now, Back to normal look, staff-only Preview, Edit text and + Schedule per occasion.
- **Automatic yearly schedule** in India time: fixed-date occasions repeat every year and moving festivals take their dates from a yearly table in `packages/shared/src/occasions.ts` (2026 to 2030, Eid and Onam to 2032). Staff can change or remove any row; the admin page warns when a coming year's dates are missing.
- "What changes" switches: colours, greeting strip, decorations (respect reduced motion, once per visit), logo badge, banners (home, Find a Doctor, Clinics, Hospitals) and the light touches on dashboards and account pages. Listings, phone-number gating, forms and staff pages never change.
- "How it's doing": cookieless counts of pages shown with the theme, taps on the greeting strip and banners, and callbacks/enquiries sent after a tap (`occasion_stats_daily`).

## [Unreleased] — WhatsApp leads and sales CRM

### Added

- **WhatsApp button on every public page** (hidden until staff save DoctorDM's WhatsApp number). The visitor leaves a name, mobile, optional email and need; DoctorDM creates or updates their patient contact and a lead for the listing they were viewing (or a general enquiry), then opens WhatsApp with a message quoting the listing and a reference code (`DDM-…`). Profiles also get a WhatsApp button next to "Book / Get callback". Free click-to-chat today; the official WhatsApp Business (Meta Cloud) API plugs in through `WHATSAPP_*` variables (sending adapter and signed webhook included).
- **Patient contacts**: every callback and WhatsApp lead now links to one contact per mobile number.
- **First-party traffic counts**: cookieless daily page views per page type and per listing, plus WhatsApp clicks per listing. Bots and private pages are not counted.
- **Sales CRM** (Admin → Sales): every hospital, clinic and doctor is a prospect. "My day" shows today's numbers, the next 5 calls with the reason for each, and follow-ups due. Prospects list with filters (mine, not owned, due, never called, city, stage). Prospect page with what DoctorDM achieved for the listing, contacts, a call/WhatsApp/email/meeting/note log with outcomes, stage and follow-up, a WhatsApp pitch draft, the activity log and (for managers) reassignment. Whoever logs the first call on a listing owns it.
- **Team & cities**: managers add salespeople (a one-time password is shown once; they change it on their account page) and assign cities, overlaps allowed. Roles `SALES_EXECUTIVE` and `SALES_MANAGER`, permissions `sales.work` and `sales.manage`.
- **Sales dashboard**: page views, profile views, WhatsApp clicks, enquiries by source per day, results per listing, cities, pipeline, conversions by month and each salesperson's calls, follow-ups and conversions.
- **Lead scoring**: an explainable 0 to 100 score from patient enquiries, views, WhatsApp clicks, follow-ups due, call history and listing facts. Optional AI (any OpenAI-compatible API such as Groq's free tier with Llama 3.3 70B: `AI_API_BASE_URL`, `AI_API_KEY`, `AI_MODEL`) picks each person's next 5 from their top 20 and writes the reason and an opening line, and polishes WhatsApp drafts. The AI sees listing names, cities and counts only.
- **Automations** (every 10 minutes, one process at a time): prospects for new listings, conversions recorded when a listing claims its profile or goes Pro, hourly rescoring, a 9 am digest email to each salesperson, and two email sequences that are off until switched on (claim invitation for unclaimed listings with patient enquiries; monthly results report for claimed listings), with a daily cap and a working unsubscribe page.
- Change password on the account page (`POST /auth/password`).
- Privacy page: WhatsApp chat and visit counts.

### Changed

- Admin → "Callback leads" is now "Patient leads" and shows the source, reference and general WhatsApp enquiries.

## [Unreleased] — Contact details behind login

### Changed

- Phone numbers and Directions on doctor, clinic and hospital cards and profiles are only for signed-in visitors. Anonymous visitors see "Show number" and "Directions" buttons that open the login page ("Log in or create a free account to see phone numbers and directions"), and "Book / Get callback" stays open to everyone. Phone numbers are no longer in page HTML or JSON-LD (`telephone` removed); signed-in visitors get them from `GET /api/v1/contact/{institution|professional}/{slug}`. Addresses stay public.

## [Unreleased] — Real email and email change

### Added

- Email is sent over SMTP when `SMTP_HOST`, `SMTP_PORT` (465 default), `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` and optionally `MAIL_REPLY_TO` are set (Hostinger: smtp.hostinger.com, noreply@doctordm.com). Without them email only reaches the in-memory outbox, as before. A failed send is logged and never fails the request; delivered emails do not keep their text in memory. The outbox page shows sent or failed per email.
- Change your login email from the account page: enter the new address and your current password, then the 6-digit code sent to the new address. Nothing changes until the code is entered. The new address counts as verified, other sessions are signed out, the old address is told, and the change is written to `audit_logs` (`user.email_changed`). New code purpose `EMAIL_CHANGE` (migration `20261210200000_email_change_code`).

## [Unreleased] — Patient callback leads

### Added

- "Book / Get callback" is the main button on every doctor, clinic and hospital profile (header on desktop, bottom bar on phones). The patient gives a name, mobile and an optional short reason (300 characters), and confirms the mobile with a 6-digit SMS code before the request is saved.
- Leads on unclaimed listings stay with DoctorDM: staff see them at Admin → Callback leads with the listing's lead count and a "Copy claim invitation" message ("3 patients asked for a callback from you on DoctorDM. Claim your free profile to see …"). Staff can mark spam.
- Unclaimed profiles and their claim pages show "N patients asked for a callback here. Claim this profile to see their requests."
- Once a claim is approved, the listing's owners see every callback request (name, number, reason) on their dashboard Enquiries page, free on every plan, and get an email (without patient details) for each new one.
- `LEAD_PHONE_VERIFICATION` (`off` by default, or `sms`). With no SMS provider, callback requests are saved without a code, flagged "not verified" for staff to confirm by phone, and limited to 3 per number per day. `SmsService` keeps codes in the email outbox until a provider is added.
- Live-site switches for the Hostinger build: `SITE_URL` (canonical tags, sitemap, IndexNow, and email links and form checks through `WEB_ORIGIN`) and `DDM_ALLOW_INDEXING=true` (robots.txt, sitemap, no noindex and no preview banner; needed at build time).
- Privacy page: how callback requests are handled.

### Changed

- Call and Directions stay on profiles as secondary (outline) buttons; on phones they are icons beside the callback button.

## [Unreleased] — Clinic and hospital listing pages

### Changed

- Clinics and Hospitals pages use the Find a Doctor layout: full-width result rows with type, claim state, address with city and PIN, phone, website, timings and departments when present, and View profile, Directions and Claim actions. "Profile Unclaimed" is now a quiet "Not yet claimed" note.
- Compact pagination (Previous, 1 … 136 137 138 … 274, Next; "Page X of Y" on phones) on every listing page.
- The Clinics page has a type filter (clinic, dental clinic, diagnostic, physiotherapy, healthcare centre). City, locality and department filters only offer choices that have listings.
- Find a Doctor explains that doctor profiles are coming when none are published, with links to clinics, hospitals and "Get listed".

### Fixed

- Clinics and Hospitals pages overflowed sideways on desktop and mobile, pushing the sidebar off screen: the results column could not shrink below the width of a 274-button pagination row.

## [Unreleased] — DoctorDM Pro and enquiries

### Added

- Software plans (PRD part 14): `plans`, `subscriptions`, `upgrade_requests` and `enquiries` tables with one-subject CHECKs and one-active-subscription indexes. The `PRO` plan has no stored price.
- Enquiries page in the doctor and clinic dashboards. Free accounts see a blurred "How enquiries work" explainer behind an "Upgrade to DoctorDM Pro" overlay; Pro accounts see the enquiries our team has delivered.
- DoctorDM Pro page in both dashboards: what Pro includes (planned features marked "Coming soon"), what Pro never does, and a "Request Pro" form. No online payment: staff call back and switch Pro on.
- Enquiry form on public profiles that are on Pro, with a medical-details warning, consent checkbox, honeypot and a 3/min rate limit. Every enquiry is screened by staff before delivery; the notification email carries a link, not the message.
- Staff pages `/admin/enquiries/` (`enquiries.review`) and `/admin/upgrade-requests/` (`subscriptions.manage`), with audit-logged decisions.
- 11 integration tests (`plans.e2e-spec.ts`).

### Not included, by design

- No public Pro badge (product owner decision), no search boost or "stand out in search", no paid verification, no review import. Pro never changes search ordering or verification labels (PRD 14.3, 17.2).
- No payment integration yet (PRD part 15).

## [Unreleased] — Staging: persistent database with the imported listings

### Added

- `DDM_DATA_DIR` makes the staging database persistent on the host's disk, outside the deployed app: first start loads an initial data tarball, pending migrations apply at every start (with a backup first), daily backups keep the last 7, and a lock lets only one process open the database (`scripts/staging/persistent-db.mjs`, `migrate.mjs`).
- While no initial data has been loaded, the staging app checks for the tarball once a minute and exits when it appears, so the host restarts it with the data (the host has no working restart control).
- Staging can create test logins for a super administrator, a doctor and a clinic manager from host environment variables (`STAGING_ADMIN_*`, `STAGING_DOCTOR_*`, `STAGING_CLINIC_*`); the doctor and clinic logins get record access only through an approved claim.
- `scripts/staging/build-listings-data.mjs` builds that initial tarball: migrations, reference data only and the listing import (3,839 institutions from the supplied exports).

### Fixed

- Embedded database: parallel queries from different connections could interleave inside one extended-protocol exchange ("bind message supplies N parameters"); `pglite-server.mjs` keeps each exchange and transaction together.
- The staging server now starts listening before it opens the database.

## [Unreleased] — Cookie consent

### Added

- Cookie banner (`components/cookie-consent.tsx`, `lib/consent.ts`). Google Analytics 4 and Microsoft Clarity load only after the visitor agrees, each chosen separately; "Reject all" is as prominent as "Accept all". The choice is kept for six months, or until the purposes change (`CONSENT_VERSION`), and can be changed or withdrawn from "Cookie settings" in the footer, which also clears GA4 and Clarity cookies (DPDP Act 2023, section 6).

## [Unreleased] — Clinic and hospital claiming, and the clinic dashboard

### Added

- Clinic and hospital claiming by authorised representatives (PRD 8.4): `/claim-profile/clinic/{slug}/`, a clinic search on `/claim-profile/`, `POST /claims/institution`, institution-specific documents and reviewer checks, and an institution-aware staff review page.
- Clinic dashboard at `/dashboard/institution/` (PRD 8.5, part 12): listing status and completeness, improvement tips, description and website, per-location timings and contact, departments and facilities, doctors (confirm, decline, invite, remove), verification summary, staff-reviewed name, registration and address corrections, and change history.
- `deriveInstitutionLabel` in `@doctordm/shared`.
- Doctors can confirm or decline a clinic's request from the professional dashboard.
- 18 integration tests (`institutions.e2e-spec.ts`) and 5 unit tests.

### Changed

- A doctor asking to join a claimed clinic is now confirmed by the clinic instead of staff.
- Staff profile-change queue shows institution changes.

### Not included, by design

- Patient reviews, ratings, replies or testimonials (product owner decision; PRD 17.6), paid visibility (PRD 17.2), online consultations and patient records (PRD 2.2).

## [Unreleased] — Doctor onboarding (Practo-style sign-up)

### Added

- `/professionals/` rewritten as a "For doctors" page: three-step get-started path, what you get, what we never do, and FAQs.
- New-listing applications at `/claim-profile/new/` for doctors who are not on DoctorDM yet (`POST /api/v1/claims/new-listing`). The profile is created hidden, with `OWNER_SUBMISSION` provenance, and published only when staff approve. Registration certificate, degree certificate and photo ID are required, as on Practo.
- Staff queue and review page mark new-listing applications.
- Dashboard "Get your profile ready for patients" checklist with progress; profile completeness now counts the same steps.
- Online consultation on the profile: doctors say whether they consult by video, phone or chat and link their own https booking page. Shown publicly only after registration is verified, with a note that DoctorDM does not arrange or take payment for consultations.
- 11 integration tests and 6 unit tests.

### Fixed

- Dashboard verification card compared against `MATCHED`, which is not a verification result; it now uses `CONFIRMED`.
- Regular claims can no longer target a hidden profile.

## [Unreleased] — Admin listing import wizard

### Added

- Staff sidebar with a _Listings & claims_ section: All listings, Claims, Import listings, Import history. Staff pages use DoctorDM blue.
- Import wizard at `/admin/imports/`: upload CSV/XLSX or sync a Google Sheet → analyze → column mapping → duplicates & cities → preview & confirm → progress. Sample CSV template, optional "update listings that already exist" (never touches claimed or owner-verified listings), city exclusions, required source note, stop and resume.
- Doctors can be imported alongside clinics and hospitals: matched by registration number or name at the same practice, linked to their practice as `FROM_SOURCE`, registrations `UNKNOWN` and degrees `UNVERIFIED` until checked.
- Import history with row-by-row outcomes, and an All listings page.
- `listings.import` permission (Operations Manager); `/api/v1/admin/imports/*` and `/api/v1/admin/listings` endpoints. Migration `20261208201548_admin_import_wizard`.

### Changed

- The CLI importer and the wizard share one `ImportEngine`. `@doctordm/database` now builds `import/` too (`dist/src`, `dist/import`).
- Public doctor profiles show `FROM_SOURCE` practice links, marked "not yet confirmed by the institution".

## [Unreleased] — Search visibility (SEO and AI search)

### Added

- Admin **Search integrations** page (`/admin/seo/`, new permission `settings.manage`): Google, Bing and Yandex verification codes, GA4 Measurement ID, Microsoft Clarity project ID, IndexNow switch and AI crawler switch. Stored in `system_settings`, audited, live within a minute. API `GET`/`PUT /api/v1/admin/seo/settings` and `POST /api/v1/admin/seo/indexnow`.
- GA4 and Clarity loaded only when configured; private pages (accounts, claims, staff) never send page views and are masked in recordings. Events: profile views, `sign_up`, `claim_started`, `claim_submitted`.
- IndexNow submissions after imports publish records, when a claim is approved or suspended, and on demand; key served at `/indexnow-key.txt`. New `SITE_URL` setting.
- `robots.txt` with private paths blocked and the AI crawler switch; sitemap index with chunked profile sitemaps and real `lastmod`; `llms.txt` and `llms-full.txt`.
- schema.org structured data: Organization, WebSite, BreadcrumbList, Person, Hospital / MedicalClinic / DiagnosticLab / Dentist and FAQPage. No ratings or review markup.
- Open Graph share images for every professional, clinic and hospital (`/og/...png`), plus descriptions and Open Graph tags on all directory pages.
- Landing pages "Hospitals in <city>" and "Clinics in <city>"; city × specialty, city and specialty pages get data-driven intros and FAQs, and are `noindex` with fewer than 3 listings.
- `docs/seo.md`.

### Fixed

- API validation errors now include each field's message (`details.issues`), so web forms show field errors again (Zod 4 hid them).

## [Unreleased] — Public website redesign (search first)

### Changed

- Homepage is search first: one joined city, locality and search bar, popular-specialty chips, quick-pick tiles (doctor, clinics, hospitals, claim), a "Not sure which specialist you need?" grid that maps plain-language concerns to a specialty (navigation only, not medical advice), round specialty tiles, city chips and a "How DoctorDM works" strip.
- Search results (doctors, clinics, hospitals): filters move from a tall sidebar to a chip bar under the heading; doctor results are full-width rows with qualifications, years since first qualification, clinic, locality and View profile, Directions and Call actions; a side panel explains neutral ordering and the claim flow. Headings name the specialty and city.
- Professional profile: qualifications, years since first qualification and area in the header; a "Practises at" card with address, hours, Get directions and phone; a Call and Directions bar fixed to the bottom on phones. Institution profiles get Call and Directions in the header and the same mobile bar.
- Footer: "Popular searches" links to city and city × specialty pages with at least 3 listings.
- Still no ratings, reviews, patient stories, fees or sponsored placement anywhere (PRD 17.6, medical council advertising rules).

## [Unreleased] — Directory data: listing import

### Added

- Bulk listing importer (`pnpm db:import -- <files>`): reads Google Maps CSV and Bing Maps XLSX listing exports, keeps Indian healthcare establishments, cleans keyword-stuffed names, normalises phones (E.164), websites (tracking parameters removed), PIN code, state and city, and creates institutions with a main branch and address. Records are created `PUBLIC` (product-owner decision); `--hidden` keeps them for review and `--publish-imported` publishes earlier hidden imports. The development banner now says which listings are sample data and which come from public business listings.
- Provenance: a `record_sources` row per record (data source, listing id, collection date); new `import_batches` and `import_rows` tables keep every source row, its normalised form and outcome. Migration `20261208143147_import_staging`.
- Dedupe: exact listing id, then phone, website domain or name within the same PIN code; near-identical names in one PIN code go to `duplicate_candidates` for staff. The same file is never imported twice unless `--force`. Claimed records are never edited by an import.
- Not imported by design: ratings and review counts (PRD 17.6), photos, opening-hours text, scraped emails, non-healthcare businesses, listings outside India, and any file that is not a listing export (contact lists, ad leads and patient lists are refused by their columns).
- Unit tests for normalisation (`pnpm --filter @doctordm/database test`) and an integration test of the importer with a `[SAMPLE]` fixture.

## [Unreleased] — Milestone 5 (part): professional dashboard

### Added

- Professional dashboard at `/dashboard/professional/` (PRD part 11): overview with profile status, pending changes and missing information; edit title and introduction; consultation hours per practice location; verification summary; requests for name corrections, new qualifications and new hospitals or clinics; full change history with withdraw.
- Staff page `/admin/profile-changes/` to approve or reject requests (permission `profile_changes.review`). Approval applies the change in one transaction. Every change is recorded in `profile_change_requests` and `audit_logs`.
- API module `profiles` with 10 integration tests.

### Changed

- Brand primary colour switched from teal to blue.

## [Unreleased] — Milestone 2: profile claiming

### Added

- Accounts: sign up, sign in, sign out and email verification with 6-digit codes (`/api/v1/auth/*`). Argon2id passwords, http-only session cookie storing only a hash server-side, same-origin check on every write.
- Doctor profile claims (PRD part 7): claimant flow from search to submission (`/api/v1/claims/*`), contact verification code, private document upload (PDF/JPEG/PNG, type checked from file content, 10 MB max), required registration certificate and government ID.
- Staff review (`/api/v1/admin/claims/*`, permissions `claims.review` and `claims.documents.read`): queue with filters, side-by-side comparison, audited document viewing (`no-store`, `noindex`), approve / reject / request information / suspend. Approval runs in one transaction: verification record, owner access and the public label. Every status change writes `verification_events` and `audit_logs`.
- Web pages: login, signup, verify email, claim search and claim form, My account with claim status and document upload, staff claim queue and review page.
- Migration `20261208130000_accounts_and_codes`; `staff:create` CLI for local staff accounts; 18 API integration tests for the claim flow.

## [Unreleased] — Milestone 1: public website

### Added

- Public website pages (PRD parts 4–6, 8, 9): homepage with search hero, specialties, cities, institutions, claim and trust sections; Find a Doctor, Hospitals and Clinics with filters (category, specialty, city, locality, department, verified only); doctor, hospital and clinic profiles showing what was verified, by which source and when; specialty, city and city + specialty pages; policy and information pages; 404 page.
- Design system: brand tokens (deep teal, navy, coral), Inter and Plus Jakarta Sans, logo, sticky header with mobile menu, footer, `Card` and `Chip` components.
- Neutral ordering note on every result list. Sample records show a visible "Sample" tag and a site-wide development notice.
- Seed: localities for each city and a generated `[SAMPLE]` set (30 more professionals, 9 more institutions), added to existing databases without a reset.

## [Unreleased] — Milestone 0: environment and architecture

### Added

- `PRD.md` (master product requirements, v2.0, 8 Dec 2026) and `CLAUDE.md` (permanent development rules).
- pnpm + Turborepo monorepo with shared TypeScript, ESLint and Prettier configuration (`packages/config`).
- `packages/shared`: claim statuses and transitions (PRD 7.5), claim reference format (PRD 7.6), verification labels and derivation (PRD 6.4), staff and account roles.
- `packages/validation`: Zod schemas for claims, search and pagination; normalisers for registration numbers, Indian mobiles, emails and slugs.
- `apps/api`: NestJS 11 API with URI versioning (`/api/v1`), validated environment config, structured error responses, Helmet security headers, CORS for the web origin, baseline rate limiting, Zod validation pipe, `GET /api/v1/health`, Swagger UI at `/api/docs` and an OpenAPI export script. Unit tests (Jest + SWC) and e2e tests (Supertest).
- `packages/ui`: shadcn/ui-pattern design tokens, `Button`, and `VerificationBadge` (shows what was checked, per PRD 6.4). Vitest + Testing Library tests.
- `apps/web`: Next.js 16 (App Router) + Tailwind CSS 4 placeholder page that reports API health; security headers, trailing-slash URLs (PRD 4.2), `noindex` outside production. Vitest tests.
- Local PostgreSQL 16 + PostGIS 3.4 with `pg_trgm`, `citext` and `unaccent`: `docker-compose.yml` (plus optional MinIO and Mailpit profiles), `scripts/db/init.sql`, and `scripts/db/setup-native.sh` for machines without Docker. Separate `doctordm_dev` and `doctordm_test` databases. `.env.example` with local-only defaults.
- GitHub Actions CI: format check, lint, typecheck, unit tests and build; integration job with a PostgreSQL 16 + PostGIS service that also fails on schema/migration drift.
- Documentation set: `docs/architecture.md`, `database-schema.md` (ER diagram and database-level rules), `api-specification.md`, `user-flows.md`, `compliance-matrix.md`, `security.md`, `testing.md`, `deployment.md`; full setup `README.md`.
- `packages/database`: Prisma 7 schema (45 tables: identity and access, locations, professionals, registrations, qualifications, specialties, institutions, branches, departments, facilities, affiliations, claims, claim documents, verification sources/records/events, profile changes, reports, provenance, duplicates, merges, slug redirects, audit, consent, privacy, support, notifications, settings) and the first migration. Database-level rules written in SQL: exactly-one-target CHECKs on claims and verification records, registration numbers unique per authority, one active owner per record, one main branch, one primary specialty, one open claim per claimant, branch FKs that cannot cross institutions, claim reference format and sequence, append-only `audit_logs` and `verification_events`, document size/type limits, generated PostGIS location and full-text search columns, trigram indexes.
- Development seed (`pnpm db:seed`): reference taxonomies, registration authorities, verification sources, staff roles and permissions; plus clearly labelled `[SAMPLE]` records (`is_sample = true`, `SAMPLE-` registration numbers, linked to the SAMPLE data source). Refuses to run with `NODE_ENV=production`; `SEED_SAMPLE_DATA=false` loads reference data only.
- Database integration tests (`pnpm test:integration`, 25 tests) against the separate test database for every database-level rule above, plus search vector, trigram and distance queries.

### Changed

- Database and storage passwords are no longer written in `docker-compose.yml`, the CI workflow or the setup script: they come from `.env` (`POSTGRES_PASSWORD`, `MINIO_ROOT_PASSWORD`), and CI uses a password-less throwaway container.
- Local `doctordm` database role is a superuser in development only, so Prisma's shadow database can create extensions.
