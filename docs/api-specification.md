# API specification

The API is documented by OpenAPI generated from the code. This file states the conventions.

- Interactive docs (development): <http://localhost:4000/api/docs>
- Export: `pnpm --filter @doctordm/api openapi` writes `apps/api/openapi.json`.
- Swagger is enabled only when `SWAGGER_ENABLED=true`. It stays off in production unless behind staff authentication.

## Conventions

| Topic         | Rule                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------- |
| Base path     | `/api/v1` (URI versioning; breaking changes go to `/api/v2`)                                      |
| Format        | JSON, `camelCase` fields, ISO-8601 UTC timestamps                                                 |
| Validation    | Every body, query and param is a Zod schema from `packages/validation`; invalid input → 400       |
| Errors        | `{ statusCode, error, message, details? }` — `error` is the HTTP status name, e.g. `NOT_FOUND`    |
| Auth          | HTTP-only, `Secure`, `SameSite=Lax` session cookie `ddm_session` (Milestone 2)                    |
| Authorisation | Nest guards check staff permissions or account access rows; never only the UI                     |
| Pagination    | `?page=1&pageSize=20` (max 100); responses carry `{ items, page, pageSize, total }`               |
| Rate limiting | Global baseline 120 requests/minute/IP; stricter limits on login, OTP and claim submission        |
| Ordering      | Directory search sort is `relevance`, `distance` or `name`. No paid or sponsored ordering exists. |
| Auditing      | Every write by staff or account holders appends to `audit_logs`                                   |

## Endpoints

| Method | Path                                             | Status        | Description                                                                                                                                                   |
| ------ | ------------------------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/health`                                 | Milestone 0 ✓ | Liveness: `{ status, service, version, time }`                                                                                                                |
| GET    | `/api/v1/professionals`                          | Milestone 1   | Neutral directory search                                                                                                                                      |
| GET    | `/api/v1/professionals/{slug}`                   | Milestone 1   | Public profile with derived label and what was checked                                                                                                        |
| GET    | `/api/v1/institutions`, `/{slug}`                | Milestone 1   | Institution search and profile with branches                                                                                                                  |
| POST   | `/api/v1/claims`                                 | Milestone 2   | Start a claim (returns `DDM-CLM-…` reference)                                                                                                                 |
| POST   | `/api/v1/claims/{id}/documents`                  | Milestone 2   | Upload evidence to private storage                                                                                                                            |
| POST   | `/api/v1/admin/claims/{id}/decision`             | Milestone 3   | Staff decision through the state machine                                                                                                                      |
| GET    | `/api/v1/admin/seo/settings`                     | SEO ✓         | Search integrations and IndexNow status (`settings.manage`)                                                                                                   |
| PUT    | `/api/v1/admin/seo/settings`                     | SEO ✓         | Save search integrations; audited (`settings.manage`)                                                                                                         |
| POST   | `/api/v1/admin/seo/indexnow`                     | SEO ✓         | Submit given URLs, or all changed profiles, to IndexNow                                                                                                       |
| POST   | `/api/v1/claims/new-listing`                     | Onboarding ✓  | Doctor not yet listed applies; creates a hidden profile and a claim on it (409 if the registration is already listed, or the account has an open application) |
| POST   | `/api/v1/requests`                               | Compliance ✓  | Public report or privacy request; returns a `DDM-REQ-…` reference (3/minute)                                                                                  |
| GET    | `/api/v1/admin/requests`                         | Compliance ✓  | Staff queue by due date (`compliance.review`)                                                                                                                 |
| POST   | `/api/v1/admin/requests/{id}/decision`           | Compliance ✓  | Mark done or declined and email the answer; audited (`compliance.review`)                                                                                     |
| POST   | `/api/v1/admin/requests/{id}/listing-visibility` | Compliance ✓  | Hide or show the listing the request is about; audited (`compliance.review`)                                                                                  |

### Professional dashboard (PRD part 11)

All routes need a session and an active `professional_account_users` row for the profile (granted when a claim is approved); other users get 404. Writes reject cross-site `Origin`.

| Method | Path                                                                 | Description                                                                             |
| ------ | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| GET    | `/api/v1/me/professionals`                                           | Profiles the user manages                                                               |
| GET    | `/api/v1/me/professionals/{id}`                                      | Overview: label, registration checks, qualifications, missing info, history             |
| GET    | `/api/v1/me/professionals/{id}/options?q=`                           | Qualifications for the profession; institutions matching `q`                            |
| PATCH  | `/api/v1/me/professionals/{id}/details`                              | Title and introduction; applied at once and recorded                                    |
| PUT    | `/api/v1/me/professionals/{id}/affiliations/{affiliationId}/hours`   | Consultation hours; applied at once and recorded                                        |
| PUT    | `/api/v1/me/professionals/{id}/online-consultation`                  | `{ modes: VIDEO/PHONE/CHAT[], bookingUrl? }` (https only); applied at once and recorded |
| POST   | `/api/v1/me/professionals/{id}/change-requests`                      | `NAME` (owner only), `QUALIFICATION_ADD` (owner only), `AFFILIATION_ADD`                |
| POST   | `/api/v1/me/professionals/{id}/change-requests/{requestId}/withdraw` | Withdraw a pending request                                                              |
| GET    | `/api/v1/admin/profile-changes?status=`                              | Staff queue (`profile_changes.review`)                                                  |
| POST   | `/api/v1/admin/profile-changes/{id}/decision`                        | `APPROVE` applies the change in the same transaction; `REJECT` needs a note             |

Every change, direct or reviewed, is a `profile_change_requests` row (old value, new value, requested by, reviewed by, status, dates, note) plus an `audit_logs` entry. Staff cannot decide their own requests.

| Method | Path                                                                 | Description                                   |
| ------ | -------------------------------------------------------------------- | --------------------------------------------- |
| POST   | `/api/v1/me/professionals/{id}/affiliations/{affiliationId}/confirm` | Accept a clinic's request to list this doctor |
| POST   | `/api/v1/me/professionals/{id}/affiliations/{affiliationId}/decline` | Decline it                                    |

`AFFILIATION_ADD` for a **claimed** clinic creates a `PROPOSED_BY_PROFESSIONAL` link for the clinic to confirm (response `{ sentTo: "INSTITUTION" }`); for an unclaimed listing it goes to staff review as before.

### Clinic and hospital claiming (PRD 8.4)

| Method | Path                         | Description                                                                                                                                                         |
| ------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/v1/claims/institution` | `institutionId, fullName, designation, officialEmail, mobile, registrationDetails, declarationOfAuthority, privacyNoticeAccepted`. Code sent to the official email. |

The rest of the flow uses the claim routes above. Required documents: `AUTHORISATION_LETTER`, `INSTITUTION_REGISTRATION`, `GOVERNMENT_ID` (returned as `requiredDocuments`). On approval the reviewer records a source and scope from `establishment_registration`, `institution_name`, `address`, `representative_authority`; the API rejects doctor-only scopes. Approval writes an institution-level `verification_records` row and grants `OWNER`; suspension revokes every `institution_account_users` row for the listing. The public label comes from `deriveInstitutionLabel`: "Registration Verified" only when a current check confirmed the establishment registration.

### Clinic dashboard (PRD 8.5 and part 12)

All routes need a session and an active `institution_account_users` row; others get 404. Roles: `OWNER` and `ADMIN` do everything below, `EDITOR` keeps facts current (details, timings, contact, departments, facilities) but cannot manage doctors or request identity changes. A branch-scoped user sees and edits only that branch.

| Method | Path                                                                           | Description                                                                                                   |
| ------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/me/institutions`                                                      | Listings the user manages                                                                                     |
| GET    | `/api/v1/me/institutions/{id}`                                                 | Overview: label, last check, registrations, branches, departments, facilities, doctors, checklist, history    |
| GET    | `/api/v1/me/institutions/{id}/options?q=`                                      | Department and facility lists; public doctors matching `q` not yet linked                                     |
| PATCH  | `/api/v1/me/institutions/{id}/details`                                         | `about`, `website` (http/https only); applied at once                                                         |
| PUT    | `/api/v1/me/institutions/{id}/branches/{branchId}/contact`                     | Official `phone`, `email`; applied at once                                                                    |
| PUT    | `/api/v1/me/institutions/{id}/branches/{branchId}/hours`                       | `{ open24x7 }` or `{ hours: [{ days, hours }] }`; applied at once                                             |
| PUT    | `/api/v1/me/institutions/{id}/services`                                        | Replace institution-wide `departmentIds` and `facilityIds` (reference lists only)                             |
| POST   | `/api/v1/me/institutions/{id}/doctors`                                         | Propose a doctor (`PROPOSED_BY_INSTITUTION`); public only after the doctor confirms                           |
| POST   | `/api/v1/me/institutions/{id}/doctors/{affiliationId}/{confirm\|decline\|end}` | Confirm or decline a doctor's request; end a link                                                             |
| POST   | `/api/v1/me/institutions/{id}/change-requests`                                 | Staff-reviewed: `NAME`, `IDENTIFIER_ADD` (HFR ID, clinical establishment registration, NABH, NABL), `ADDRESS` |
| POST   | `/api/v1/me/institutions/{id}/change-requests/{requestId}/withdraw`            | Withdraw a pending request                                                                                    |

Institution changes appear in `/api/v1/admin/profile-changes` alongside professional ones. Institution access never edits a professional's name, registration or qualifications.

### Pro plan and enquiries (PRD 14)

`{kind}` is `professionals` or `institutions`. Access needs an active account row (else 404). Professionals: owners request Pro; owners and managers read enquiries. Institutions: listing-wide `OWNER`/`ADMIN` do both; editors and branch-scoped users see the plan only.

| Method | Path                                           | Description                                                                                                                                   |
| ------ | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/me/{kind}/{id}/plan`                  | `FREE` or `PRO`, features, subscription dates, pending request, `canRequestUpgrade`                                                           |
| POST   | `/api/v1/me/{kind}/{id}/upgrade-requests`      | Request Pro (`contactPhone?`, `message?`). 409 if already Pro or a request is pending                                                         |
| GET    | `/api/v1/me/{kind}/{id}/enquiries`             | `{ locked, enquiries }`: delivered enquiries only; `locked` when not on Pro                                                                   |
| POST   | `/api/v1/enquiries`                            | Public form (no login, 3/min): `subjectType`, `slug`, `name`, `email`, `phone?`, `message`, `consent: true`. 404 unless the profile is on Pro |
| GET    | `/api/v1/admin/enquiries?status=`              | `enquiries.review`: screening queue                                                                                                           |
| POST   | `/api/v1/admin/enquiries/{id}/decision`        | `DELIVER` (emails the account a link, not the message) or `DECLINE` with `reason`                                                             |
| GET    | `/api/v1/admin/upgrade-requests?status=`       | `subscriptions.manage`                                                                                                                        |
| POST   | `/api/v1/admin/upgrade-requests/{id}/decision` | `APPROVE` (optional `endsAt` date) creates an active subscription; `REJECT` needs a `note`                                                    |
| POST   | `/api/v1/admin/subscriptions/{id}/cancel`      | `subscriptions.manage`: end an active subscription now                                                                                        |

### Listing contact (signed-in visitors only)

| Method | Path                                  | Description                                                                                     |
| ------ | ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/contact/institution/{slug}`  | Signed in (30/min): `{ phones: [{ id, name, phone }] }` for a public listing, main branch first |
| GET    | `/api/v1/contact/professional/{slug}` | Signed in (30/min): practice phone numbers for a public profile                                 |

Public pages never include phone numbers (HTML or JSON-LD); anonymous visitors use "Book / Get callback".

### Account email change

| Method | Path                                | Description                                                                                                                              |
| ------ | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/v1/auth/email/change`         | Signed in (3/min): `newEmail`, `password`. 202; sends a 6-digit code to the new address. 401 wrong password, 409 address taken, 400 same |
| POST   | `/api/v1/auth/email/change/confirm` | Signed in (10/min): `code`. Switches the login email (verified), signs out other sessions, emails the old address, audited               |

### Patient callback leads ("Book / Get callback")

| Method | Path                            | Description                                                                                                                                                                                                     |
| ------ | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/api/v1/leads/otp`             | Public (3/min per IP, 3 per number per 15 min): `phone`. Sends a 6-digit SMS code                                                                                                                               |
| POST   | `/api/v1/leads`                 | Public (5/min): `subjectType`, `slug`, `name`, `phone`, `need?` (≤300), `code`, `consent: true`. Any public listing. Emails the listing managers a link                                                         |
| GET    | `/api/v1/me/{kind}/{id}/leads`  | `{ leads }`: non-spam leads. Same access as enquiries, free on every plan                                                                                                                                       |
| GET    | `/api/v1/admin/leads?status=`   | `enquiries.review`. `unclaimed` (default), `claimed`, `general` (WhatsApp, no listing), `all`, `spam`; rows carry `source`, `refCode`, `isClaimed`, `listingLeadCount`; `subject` is null for general enquiries |
| POST   | `/api/v1/admin/leads/{id}/spam` | `enquiries.review`: hide a lead everywhere (audited)                                                                                                                                                            |

### WhatsApp button, traffic and email opt-out (public)

| Method   | Path                        | Description                                                                                                                                                                                                                                                                  |
| -------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST     | `/api/v1/whatsapp/leads`    | 5/min, same-origin: `subjectType?`, `slug?`, `name`, `phone`, `email?`, `need?` (≤300), `pagePath?`, `consent: true`. Creates or updates the patient contact and a `WHATSAPP` lead; returns `{ ref, url }` (a wa.me link). 503 until a number is saved; 5 per number per day |
| POST     | `/api/v1/track`             | 60/min, same-origin, 204: `path`, `event` (`view` or `whatsapp_open`). Cookieless counters; bots and private pages are ignored                                                                                                                                               |
| POST     | `/api/v1/sales/unsubscribe` | `token` from an automated email: stops all DoctorDM emails to that listing                                                                                                                                                                                                   |
| GET/POST | `/api/v1/whatsapp/webhook`  | Official WhatsApp (Meta Cloud) API: verification and incoming messages, signed with `WHATSAPP_APP_SECRET`. 404 until configured                                                                                                                                              |

### Sales CRM (`sales.work`; managers with `sales.manage` see every city)

| Method | Path                                      | Description                                                                                                                      |
| ------ | ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/sales/me`                        | Today's calls, follow-ups due, open prospects, conversions, cities                                                               |
| GET    | `/api/v1/sales/next-calls?ai=1`           | `{ source: 'ai' or 'rules', picks }`: the next 5 calls with `why` (and `opener` from AI)                                         |
| GET    | `/api/v1/sales/prospects`                 | `view` (`all`, `open`, `mine`, `due`, `never_called`), `cityId?`, `stage?`, `kind?`, `q?`, `page`. 25 per page, best score first |
| GET    | `/api/v1/sales/prospects/{id}`            | Listing contacts, results (views, WhatsApp clicks, enquiry counts; no patient details), activity log, sequences                  |
| POST   | `/api/v1/sales/prospects/{id}/activities` | `type` (`CALL` needs `outcome`, `NOTE` needs `note`), `note?`, `stage?`, `nextFollowUpAt?` (ISO or null). First caller owns it   |
| GET    | `/api/v1/sales/prospects/{id}/pitch`      | WhatsApp message quoting the listing's results, and a wa.me link to the listing's mobile                                         |
| GET    | `/api/v1/sales/cities`                    | Cities with prospects, and who covers each                                                                                       |
| POST   | `/api/v1/sales/prospects/{id}/assign`     | `sales.manage`: `ownerId` (a sales user) or null                                                                                 |
| GET    | `/api/v1/sales/dashboard?days=`           | `sales.manage`: 7, 30 or 90 days of traffic, enquiries, results per listing, cities, pipeline, conversions, team                 |
| GET    | `/api/v1/sales/team`                      | `sales.manage`: members with cities and 7/30-day numbers                                                                         |
| POST   | `/api/v1/sales/team`                      | `sales.manage` + `users.manage_roles`: `email`, `fullName`, `role`. New logins get a one-time password, returned once            |
| DELETE | `/api/v1/sales/team/{userId}`             | `sales.manage` + `users.manage_roles`: revoke sales roles; their open prospects return to the pool                               |
| PUT    | `/api/v1/sales/team/{userId}/cities`      | `sales.manage`: `cityIds` (replaces the list)                                                                                    |
| GET    | `/api/v1/sales/settings`                  | `sales.manage`: settings plus whether AI and the official WhatsApp API are configured (never their keys)                         |
| PUT    | `/api/v1/sales/settings`                  | `sales.manage`: `whatsappNumber`, `claimInviteSequence`, `monthlyResultsSequence`, `dailyDigest`, `dailyEmailCap`                |
| POST   | `/api/v1/sales/automations/run`           | `sales.manage`: sync prospects, record conversions, rescore, run sequences now                                                   |

`POST /api/v1/auth/password` (`currentPassword`, `newPassword`) changes the signed-in user's password and signs out their other sessions.
