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

| Method | Path                                 | Status        | Description                                                 |
| ------ | ------------------------------------ | ------------- | ----------------------------------------------------------- |
| GET    | `/api/v1/health`                     | Milestone 0 ✓ | Liveness: `{ status, service, version, time }`              |
| GET    | `/api/v1/professionals`              | Milestone 1   | Neutral directory search                                    |
| GET    | `/api/v1/professionals/{slug}`       | Milestone 1   | Public profile with derived label and what was checked      |
| GET    | `/api/v1/institutions`, `/{slug}`    | Milestone 1   | Institution search and profile with branches                |
| POST   | `/api/v1/claims`                     | Milestone 2   | Start a claim (returns `DDM-CLM-…` reference)               |
| POST   | `/api/v1/claims/{id}/documents`      | Milestone 2   | Upload evidence to private storage                          |
| POST   | `/api/v1/admin/claims/{id}/decision` | Milestone 3   | Staff decision through the state machine                    |
| GET    | `/api/v1/admin/seo/settings`         | SEO ✓         | Search integrations and IndexNow status (`settings.manage`) |
| PUT    | `/api/v1/admin/seo/settings`         | SEO ✓         | Save search integrations; audited (`settings.manage`)       |
| POST   | `/api/v1/admin/seo/indexnow`         | SEO ✓         | Submit given URLs, or all changed profiles, to IndexNow     |
