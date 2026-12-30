# Database schema

Source of truth: [`packages/database/prisma/schema.prisma`](../packages/database/prisma/schema.prisma) and the SQL
migrations in `packages/database/prisma/migrations/`. Update this file in the same pull request as any schema change.

PostgreSQL 16 with `postgis`, `pg_trgm`, `citext`, `unaccent`. Every core table has a UUID primary key,
`created_at` and `updated_at`; directory records and documents also have `deleted_at` (soft delete).

## How the core entities relate

```mermaid
erDiagram
  USER ||--o{ PROFESSIONAL_ACCOUNT_USER : "has access via"
  USER ||--o{ INSTITUTION_ACCOUNT_USER : "has access via"
  USER ||--o{ CLAIM : "submits"
  PROFESSIONAL ||--o{ PROFESSIONAL_ACCOUNT_USER : "managed by"
  INSTITUTION ||--o{ INSTITUTION_ACCOUNT_USER : "managed by"
  INSTITUTION_BRANCH |o--o{ INSTITUTION_ACCOUNT_USER : "optionally scoped to"

  PROFESSIONAL_CATEGORY ||--o{ PROFESSIONAL : "classifies"
  PROFESSIONAL ||--o{ PROFESSIONAL_REGISTRATION : "holds"
  REGISTRATION_AUTHORITY ||--o{ PROFESSIONAL_REGISTRATION : "issues"
  PROFESSIONAL ||--o{ PROFESSIONAL_QUALIFICATION : "earned"
  QUALIFICATION ||--o{ PROFESSIONAL_QUALIFICATION : "type of"
  PROFESSIONAL ||--o{ PROFESSIONAL_SPECIALTY : "practises"
  SPECIALTY ||--o{ PROFESSIONAL_SPECIALTY : "type of"

  INSTITUTION ||--o{ INSTITUTION_BRANCH : "operates"
  INSTITUTION ||--o{ INSTITUTION_IDENTIFIER : "identified by"
  INSTITUTION_BRANCH }o--|| ADDRESS : "located at"
  PROFESSIONAL ||--o{ PROFESSIONAL_INSTITUTION : "affiliated"
  INSTITUTION ||--o{ PROFESSIONAL_INSTITUTION : "affiliates"
  INSTITUTION_BRANCH |o--o{ PROFESSIONAL_INSTITUTION : "at branch"

  CLAIM }o--o| PROFESSIONAL : "targets one of"
  CLAIM }o--o| INSTITUTION : "targets one of"
  CLAIM ||--o{ CLAIM_DOCUMENT : "evidence"
  VERIFICATION_SOURCE ||--o{ VERIFICATION_RECORD : "checked against"
  PROFESSIONAL_REGISTRATION |o--o{ VERIFICATION_RECORD : "subject (one of)"
  PROFESSIONAL_QUALIFICATION |o--o{ VERIFICATION_RECORD : "subject (one of)"
  INSTITUTION |o--o{ VERIFICATION_RECORD : "subject (one of)"
  INSTITUTION_BRANCH |o--o{ VERIFICATION_RECORD : "subject (one of)"
  CLAIM ||--o{ VERIFICATION_EVENT : "status history"
```

In words:

- **Professional accounts.** A `users` row is a login only. It gets access to a professional record through
  `professional_account_users` (role `OWNER` or `MANAGER`), created when a claim is approved. One active owner per record.
- **Institution accounts.** Same pattern through `institution_account_users` (`OWNER`, `ADMIN`, `EDITOR`), optionally
  limited to one branch. Institution access never grants edit rights on a professional's credentials.
- **Branches.** An institution has one or more `institution_branches`, exactly one marked main. Each branch has its own
  address (with a generated PostGIS point), hours and contacts. Departments and facilities attach to the whole
  institution or to one branch.
- **Registrations.** `professional_registrations` links a professional to a `registration_authorities` row
  (NMC, a state council, DCI…). Uniqueness is `(authority_id, registration_number_normalized)`.
- **Qualifications.** `professional_qualifications` links a professional to a `qualifications` row with institution,
  year and its own verification status. A specialty can cite the qualification that supports it.
- **Verification.** A `verification_records` row is one check of exactly one subject (a registration, a qualification,
  an institution or a branch) against one `verification_sources` row, with a `scope` listing what was checked, a result,
  the reviewer and an optional expiry. Public labels are derived from these rows. `verification_events` is the
  append-only history of claim and verification status changes.

## Tables by domain (67)

| Domain                  | Tables                                                                                                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity and access     | `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `sessions`, `login_events`, `professional_account_users`, `institution_account_users`                                                                              |
| Locations               | `countries`, `states`, `cities`, `localities`, `addresses`                                                                                                                                                                            |
| Professionals           | `professional_categories`, `professionals`, `registration_authorities`, `registration_authority_categories`, `professional_registrations`, `qualifications`, `professional_qualifications`, `specialties`, `professional_specialties` |
| Institutions            | `institutions`, `institution_identifiers`, `institution_branches`, `departments`, `institution_departments`, `facilities`, `institution_facilities`, `professional_institutions`                                                      |
| Claims and verification | `claims`, `claim_documents`, `verification_sources`, `verification_records`, `verification_events`, `profile_change_requests`, `information_reports`                                                                                  |
| Provenance and quality  | `data_sources`, `record_sources`, `duplicate_candidates`, `record_merges`, `slug_redirects`, `import_batches`, `import_rows`                                                                                                          |
| Plans and enquiries     | `plans`, `subscriptions`, `upgrade_requests`, `enquiries`, `leads`, `phone_otps`, `patient_contacts`                                                                                                                                  |
| Sales and traffic       | `sales_prospects`, `sales_activities`, `sales_territories`, `sales_sequence_enrollments`, `email_opt_outs`, `site_traffic_daily`, `listing_stats_daily`                                                                               |
| Referrals               | `referral_codes`, `referral_clicks_daily`, `referrals`, `referral_rewards`                                                                                                                                                            |
| Governance              | `audit_logs`, `consent_records`, `privacy_requests`, `support_tickets`, `notifications`, `system_settings`                                                                                                                            |

Deferred to later milestones: payments and invoices (Razorpay, PRD part 15), content/articles, reviews. Plans never affect search ordering.

## Database-level rules

These are hand-written in the first migration and covered by `packages/database/test/constraints.int-spec.ts`.

| Rule                                                                    | Mechanism                                                                                |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Registration number unique per authority, not globally                  | unique `(authority_id, registration_number_normalized)`                                  |
| A claim targets exactly one record, matching its type                   | `claims_exactly_one_target_chk`                                                          |
| Claim reference is `DDM-CLM-YYYY-NNNNNN`                                | `claims_reference_format_chk` + `claim_reference_seq`                                    |
| One open claim per claimant per record                                  | partial unique indexes on non-final statuses                                             |
| A verification record has exactly one subject and a non-empty scope     | `verification_records_exactly_one_subject_chk`, `…_scope_not_empty_chk`                  |
| Change requests, reports, record sources target exactly one record      | `num_nonnulls(...) = 1` CHECKs                                                           |
| One active owner per professional / institution                         | partial unique indexes `WHERE role = 'OWNER' AND revoked_at IS NULL`                     |
| One main branch per institution                                         | partial unique index                                                                     |
| One primary specialty per professional                                  | partial unique index                                                                     |
| A branch reference cannot point to another institution's branch         | composite FK `(branch_id, institution_id)` → `institution_branches (id, institution_id)` |
| Departments/facilities listed once per institution and once per branch  | paired partial unique indexes                                                            |
| Merges: never into self; `MERGED` status iff `merged_into_id` set       | CHECKs on `professionals` and `institutions`                                             |
| Claim documents ≤ 10 MB and PDF/JPEG/PNG only                           | CHECKs on `claim_documents`                                                              |
| `audit_logs` and `verification_events` are append-only                  | `forbid_mutation()` trigger on UPDATE/DELETE                                             |
| User email stored lowercase                                             | CHECK                                                                                    |
| Location point generated from latitude/longitude                        | generated `geography(Point,4326)` column + GIST index                                    |
| Search vectors generated from names                                     | generated `tsvector` columns + GIN; trigram GIN on names                                 |
| A new-listing application targets the record it created                 | `claims_creates_listing_subject_chk`, `claims_identifier_scheme_institution_chk`         |
| Online consultation link is https and needs at least one mode           | `professionals_online_consult_url_chk`                                                   |
| Subscriptions, upgrade requests and enquiries target exactly one record | `num_nonnulls(professional_id, institution_id) = 1` CHECKs                               |
| One ACTIVE subscription and one PENDING upgrade request per account     | partial unique indexes                                                                   |
| Enquiry message 10 to 1000 characters; reviewed iff decided             | `enquiries_message_length_chk`, `enquiries_decision_chk`                                 |

### Clinic and hospital registration (migration `20261219140000`)

- `claims.creates_listing` now also applies to `INSTITUTION` claims. A representative of a clinic, hospital or
  centre that is not listed registers it: the API creates the `institutions` row with `visibility = HIDDEN`, a
  main `institution_branches` row (public phone optional, shown only to signed-in visitors), its `addresses`
  row and a `record_sources` row (`OWNER_SUBMISSION`, claim reference). Approval sets `visibility = PUBLIC`;
  suspension hides it again. Required documents: authorisation letter, establishment registration and photo ID.
- `claims.submitted_identifier_scheme` (`InstitutionIdentifierScheme`, institution claims only): the legal
  registration given (`CLINICAL_ESTABLISHMENT_REGISTRATION` for the Clinical Establishments Act 2010 or a state
  act/licence, or `HFR_ID`). The number is in `submitted_registration_number`, the issuing authority in
  `submitted_registration_details`. The `institution_identifiers` row is created only on approval.
- `cities.is_user_submitted` (boolean, default false): a town typed by an applicant that was not in the
  reference list. Public city lists leave it out until a listing there is live.
- Sign-up writes three `consent_records` rows (`terms_of_use`, `account_privacy_notice`, `age_18_or_over`) with
  the notice version (`LEGAL_NOTICE_VERSION` in `packages/validation`) and IP, as DPDP Act 2023 evidence.
- `privacy_requests` holds everything sent through `/report/`: DPDP rights requests plus `LISTING_CORRECTION`,
  `LISTING_REMOVAL` and `CONTENT_COMPLAINT`, with a public `reference`, at most one listing (CHECK), a `due_at`
  (7 days, 36 hours for content complaints) and the `outcome_note` emailed to the requester. `information_reports` is unused.

### New-listing applications and online consultation (migrations `20261208200000`, `20261208201000`)

- `claims.creates_listing` (boolean, default false). True when a doctor who was not listed applies for a listing.
  The API creates the `professionals` row with `visibility = HIDDEN`, a primary specialty if given, and a
  `record_sources` row pointing at the `OWNER_SUBMISSION` data source with the claim reference. Approval sets
  `visibility = PUBLIC`; suspension hides it again. Such claims need a `DEGREE_CERTIFICATE` as well as the
  registration certificate and photo ID.
- `professionals.online_consult_modes` (`OnlineConsultMode[]`: `VIDEO`, `PHONE`, `CHAT`, default empty) and
  `professionals.online_consult_url` (the professional's own https booking page). Informational only:
  DoctorDM does not host, arrange or take payment for consultations (PRD 2.2). The public profile shows it only
  when the label is `REGISTRATION_VERIFIED`.

### Plans, subscriptions and enquiries (migration `20261209122158_plans_and_enquiries`)

- `plans`: `code` (unique), `name`, `description`, `features` (codes from `@doctordm/shared` `PlanFeature`),
  `is_active`. No prices yet (PRD 14.6). The migration inserts the `PRO` plan; the seed upserts it too.
  Free is the absence of a live subscription.
- `subscriptions`: one account, one plan, `status` (`SubscriptionStatus`, PRD 15.3), `source` (`MANUAL` until
  payments exist, then `PAYMENT`), `starts_at`, `ends_at`, `activated_by_id`. A subscription grants features
  only while `ACTIVE` and inside its dates (`liveSubscriptionWhere` in `@doctordm/database`).
- `upgrade_requests`: the "Request Pro" button. Staff with `subscriptions.manage` approve (creating an `ACTIVE`
  `MANUAL` subscription in the same transaction) or reject with a note.
- `enquiries`: messages from the public enquiry form on Pro profiles. `PENDING_REVIEW` → `DELIVERED` or
  `DECLINED` by staff with `enquiries.review`; accounts only ever see `DELIVERED` rows. Not a medical record:
  short, no attachments, and the form asks visitors not to send clinical details. Decisions are written to
  `audit_logs` without the message text.
- Nothing here feeds search ordering or verification labels (CLAUDE.md rule 4, PRD 14.3).

### Patient callback leads (migration `20261209210000_patient_callback_leads`)

- `leads`: "Book / Get callback" requests from any public profile (free, not a Pro feature). One listing per
  row (`leads_exactly_one_subject_chk`), `patient_name` (2 to 120), `patient_phone` (E.164 Indian mobile,
  `leads_phone_e164_chk`), optional `need` (at most 300 characters, `leads_need_length_chk`: no clinical
  histories), `phone_verified_at` (null when no SMS code was used, migration `20261210183000_leads_unverified_phone`), `consent_at`, `status` (`NEW` or `SPAM`; `marked_by_id`, `marked_at`).
  With `LEAD_PHONE_VERIFICATION=sms` a lead needs a `phone_otps` code; with `off` it is saved unverified
  (at most 3 per number per day) and staff confirm it by phone. Leads on unclaimed listings stay with
  staff (`enquiries.review`); accounts see `NEW` leads for their listing once a claim is `APPROVED`. Staff
  marking spam is written to `audit_logs` without patient details.
- `phone_otps`: anonymous one-time SMS codes. Salted SHA-256 hash only, 10-minute expiry, 5 attempts, at most
  3 codes per number per 15 minutes; a new code voids older unused ones.

### WhatsApp leads, traffic and the sales CRM (migration `20261211090000_sales_crm_whatsapp_leads`)

- `leads` gains `source` (`CALLBACK` or `WHATSAPP`), `contact_id`, `ref_code` (unique, e.g. `DDM-7K3QX9`,
  quoted in the patient's WhatsApp message) and `page_path`. A lead now names **at most** one listing
  (`leads_at_most_one_subject_chk`): a WhatsApp enquiry from a non-listing page has none. Callback leads must
  still name one (`leads_callback_has_subject_chk`).
- `patient_contacts`: one row per patient mobile (`phone` unique, E.164 check), name, optional email,
  `first_source`, `lead_count`, `last_lead_at`. Every callback and WhatsApp lead links to it. Not a login and
  never clinical (rule 6).
- `site_traffic_daily (day, page_type, views)` and `listing_stats_daily (day, subject_kind, subject_id, views,
whatsapp_opens)`: first-party, cookieless counters (IST days). No IP, user agent or visitor id is stored.
  `subject_id` has no foreign key so counts survive a listing merge or deletion.
- `occasion_stats_daily (day, occasion_key, metric, count)`: cookieless counts for the occasion theme that
  is live (`view`, `tap:greeting`, `tap:banner`, `lead`). No visitor identifiers.
- `sales_prospects`: exactly one listing per row (CHECK), unique per institution and per professional;
  `city_id` (from the main branch address, for territories), `stage` (`NEW`, `CONTACTED`, `INTERESTED`,
  `CONVERTED`, `LOST`, `DO_NOT_CONTACT`), `owner_id`, `next_follow_up_at`, `last_contacted_at`, `last_outcome`,
  `contact_attempts`, `converted_at`, `conversion_type` (`CLAIMED`, `PRO`, `SALES`), `score` (0 to 100, CHECK)
  with `score_reasons`, and `email_opt_out_at`. Internal to the sales team: never used in search ordering or
  labels (rule 4).
- `sales_activities`: append-only CRM log (call with outcome, WhatsApp, email, meeting, note, stage change,
  assignment, system events such as a new patient enquiry or a conversion). `user_id` is null for automations.
  Stage and owner changes are also written to `audit_logs`.
- `sales_territories (user_id, city_id)`: the cities a salesperson works; two people may share a city.
- `sales_sequence_enrollments`: a prospect's place in an automated email sequence (`CLAIM_INVITE`,
  `MONTHLY_RESULTS`), unique per prospect and sequence.
- Reference rows added by the migration itself (the live database is not re-seeded): permissions
  `sales.work` and `sales.manage`; roles `SALES_EXECUTIVE` (`sales.work`) and `SALES_MANAGER` (`sales.work`,
  `sales.manage`, `enquiries.review`); the super administrator gets both permissions.

### Email change codes (migration `20261210200000_email_change_code`)

- `CodePurpose` gains `EMAIL_CHANGE`: a `verification_codes` row whose `target` is the new address. The
  login email changes only when that code is consumed; the change is written to `audit_logs`
  (`user.email_changed`, before and after address).

## Sample data

`pnpm db:seed` loads reference data (categories, authorities, qualifications, specialties, departments, facilities,
verification sources, roles, permissions) and a small set of **sample** records: names start with `[SAMPLE]`,
`is_sample = true`, registration numbers start with `SAMPLE-`, and each is linked to the `SAMPLE` data source.
Sample users use a non-hash password value and cannot log in. The seed refuses to run when `NODE_ENV=production`.

## Bulk imports

`import_batches` records one run of the listing importer per file (data source, file name, SHA-256, row count,
outcome totals). `import_rows` keeps every source row: the raw values exactly as read (staff-only; may hold
scraped contact emails), the normalised form, the outcome (`CREATED`, `MATCHED_EXISTING`, `DUPLICATE_IN_BATCH`,
`SKIPPED`, `ERROR`), a skip reason and the institution it created or matched. Neither table is ever served publicly.
Every imported institution also gets a `record_sources` row (data source, listing id such as
`google-cid:…`, collection date); `record_sources (data_source_id, source_reference)` is indexed for matching.
See `docs/data-import.md`.

Admin import wizard (migration `20261208201548_admin_import_wizard`): `import_batches` gains `status`
(`DRAFT`, `RUNNING`, `COMPLETED`, `FAILED`, `CANCELLED`), `channel` (`CLI`, `ADMIN_UPLOAD`, `GOOGLE_SHEET`), the
staff-approved column `mapping`, `options` (publish, update existing, excluded cities), `source_note` (where the
staff member says the data came from), `processed_rows`, `error` and `created_by_id`. `import_uploads` holds the
uploaded file only until the import finishes or is cancelled. `import_rows` gains `professional_id` (doctors) and
`previous` (field values before an `UPDATED_EXISTING` row changed them, so updates can be reversed); outcome
`UPDATED_EXISTING` is new. `AffiliationStatus` gains `FROM_SOURCE`: a doctor-to-practice link taken from an
imported row that neither side has confirmed (shown publicly as "not yet confirmed").

### Email opt-outs (migration `20261220090000_email_opt_outs`)

- `email_opt_outs (email_normalized unique, source, created_at, updated_at)`: addresses that asked not to get
  DoctorDM marketing or outreach email, from the public `/unsubscribe/` page (`POST /api/v1/email-opt-outs`,
  same answer for every address) or staff. Stored lower-case and trimmed (CHECK). Automated sales emails skip
  them and stop their sequences; sales managers download the list on `/admin/sales/settings/` to clean manual
  outreach lists. Account email (sign-in codes, claim updates) is not affected.

### Refer-a-friend (migration `20261221090000_referrals`)

See `docs/referrals.md` for the rules.

- `referral_codes (user_id PK, code unique, leaderboard_opt_out)`: each member's 8-character invite code (CHECK:
  no look-alike characters), made the first time they open `/account/invite/`.
- `referral_clicks_daily (day, referrer_user_id, channel) PK, clicks, shares`: invite-link visits and share-button
  taps per day (India time) and channel. Counts only; no visitor identifiers.
- `referrals`: one row per invited account. `referred_user_id` unique (an account is referred once) and
  `email_key` unique (the mailbox, with Gmail dots and `+tags` collapsed, counts once even after the account is
  deleted). CHECK: referrer ≠ referred. `status` SIGNED_UP → QUALIFIED (verified email for members, approved
  claim or listing for professionals and institutions) or HELD (an anti-abuse rule fired, `hold_reason`) or
  REJECTED (staff). Partial unique index: a `phone_normalized` counts once among QUALIFIED referrals.
  `signup_ip_hash` is an HMAC of the sign-up network (/24 or /64) with `system_settings.referrals.ip_salt`.
- `referral_rewards`: `(user_id, rule_key)` unique so a milestone never pays twice (`pro:<count>` for Pro months,
  `points:<referral id>` for points). PRO_MONTHS rewards wait as PENDING until staff grant them, which creates or
  extends a `subscriptions` row (`subscription_id`); POINTS are granted at once and have no cash value.
- New permission `referrals.manage` (Super Administrator, Operations Manager, Sales Manager), added by the
  migration because the live database is not re-seeded.

## System settings

`system_settings` holds JSON values by key. `seo.integrations` holds the search integrations staff set on
`/admin/seo/` (verification codes, GA4, Clarity and Meta Pixel IDs, IndexNow and AI-crawler switches; all public values).
`seo.indexnow` holds the IndexNow key and the last submission's time and result. See `docs/seo.md`.
`sales.settings` holds the DoctorDM WhatsApp number and the automation switches (managers edit them on
`/admin/sales/settings/`); `sales.secret` the key that signs unsubscribe links; `sales.automations.lease` and
`sales.automations.state` let only one process run the sales automations and remember the last scoring and
digest.
`site.occasion-theme` holds the occasion theme settings from `/admin/occasions/`: the "what changes"
switches, edited greeting and banner text, auto-fill on or off, extra or changed schedule rows, and the
Apply now / Back to normal look override. See `docs/occasion-themes.md`.
`referrals.settings` holds the refer-a-friend programme from `/admin/referrals/settings/` (on/off, Pro-month
milestones, points, ranks, leaderboard, anti-abuse limits, prewritten messages); `referrals.ip_salt` the key
for sign-up network hashes. See `docs/referrals.md`.

## Changing the schema

1. Edit `schema.prisma`.
2. `pnpm db:migrate` (creates a new migration; never edit an applied one).
3. Add hand-written SQL to the new migration for rules Prisma cannot express, and check there is no drift:
   `pnpm --filter @doctordm/database exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`
4. Add or update integration tests and this document.
