# Changelog

All notable changes to DoctorDM 2.0 are recorded here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow milestones until the first release.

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
