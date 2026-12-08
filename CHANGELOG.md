# Changelog

All notable changes to DoctorDM 2.0 are recorded here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow milestones until the first release.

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
