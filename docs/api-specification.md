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

| Method | Path                                 | Status        | Description                                                                                                                                                   |
| ------ | ------------------------------------ | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/health`                     | Milestone 0 ✓ | Liveness: `{ status, service, version, time }`                                                                                                                |
| GET    | `/api/v1/professionals`              | Milestone 1   | Neutral directory search                                                                                                                                      |
| GET    | `/api/v1/professionals/{slug}`       | Milestone 1   | Public profile with derived label and what was checked                                                                                                        |
| GET    | `/api/v1/institutions`, `/{slug}`    | Milestone 1   | Institution search and profile with branches                                                                                                                  |
| POST   | `/api/v1/claims`                     | Milestone 2   | Start a claim (returns `DDM-CLM-…` reference)                                                                                                                 |
| POST   | `/api/v1/claims/{id}/documents`      | Milestone 2   | Upload evidence to private storage                                                                                                                            |
| POST   | `/api/v1/admin/claims/{id}/decision` | Milestone 3   | Staff decision through the state machine                                                                                                                      |
| GET    | `/api/v1/admin/seo/settings`         | SEO ✓         | Search integrations and IndexNow status (`settings.manage`)                                                                                                   |
| PUT    | `/api/v1/admin/seo/settings`         | SEO ✓         | Save search integrations; audited (`settings.manage`)                                                                                                         |
| POST   | `/api/v1/admin/seo/indexnow`         | SEO ✓         | Submit given URLs, or all changed profiles, to IndexNow                                                                                                       |
| POST   | `/api/v1/claims/new-listing`         | Onboarding ✓  | Doctor not yet listed applies; creates a hidden profile and a claim on it (409 if the registration is already listed, or the account has an open application) |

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
