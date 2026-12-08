# Architecture

Status: Milestone 0 baseline (8 Dec 2026). Product requirements live in [`PRD.md`](../PRD.md).

## Shape

DoctorDM 2.0 is a **modular monolith**: one NestJS API, one Next.js web app, one PostgreSQL database.
Modules are separated by folder and by service boundary inside the API, not by network calls.
We split a module into its own service only when a documented need (scale, isolation, team) appears.

```
doctordm/
├── apps/
│   ├── web/            Next.js 16 (App Router) · React 19 · Tailwind 4 · shadcn/ui pattern
│   └── api/            NestJS 11 · REST /api/v1 · Swagger /api/docs · Zod validation
├── packages/
│   ├── database/       Prisma 7 schema, SQL migrations, seed, DB integration tests
│   ├── shared/         Enums, claim state machine, verification label derivation, roles
│   ├── validation/     Zod schemas and normalisers shared by web and API
│   ├── ui/             Design tokens and components (VerificationBadge, Button)
│   └── config/         tsconfig and ESLint presets
├── scripts/db/         Local database setup (Docker init SQL and a native fallback)
└── docker-compose.yml  PostgreSQL 16 + PostGIS; optional MinIO and Mailpit
```

## Stack and versions

| Layer      | Choice                                                 | Version                                                | Notes                                                                                  |
| ---------- | ------------------------------------------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Runtime    | Node.js                                                | 24 LTS (`.nvmrc`), ≥ 22.12                             |                                                                                        |
| Language   | TypeScript                                             | 5.9.3                                                  | strict, `noUncheckedIndexedAccess`. TS 7 deferred until typescript-eslint supports it. |
| Monorepo   | pnpm workspaces + Turborepo                            | 10.28 / 2.11                                           |                                                                                        |
| API        | NestJS                                                 | 11.x                                                   | Nest 12 deferred until `nestjs-zod` supports it.                                       |
| Web        | Next.js + React                                        | 16.x / 19.x                                            |                                                                                        |
| Styling    | Tailwind CSS + shadcn/ui pattern                       | 4.x                                                    | components live in `packages/ui`                                                       |
| Validation | Zod                                                    | 4.x                                                    | one schema used by web forms and API DTOs                                              |
| ORM        | Prisma                                                 | 7.10 (`prisma-client` generator, `@prisma/adapter-pg`) | 8.0 is still a release candidate                                                       |
| Database   | PostgreSQL + PostGIS + pg_trgm                         | 16 / 3.4                                               |                                                                                        |
| Tests      | Jest 30 + SWC (API), Vitest (packages, web), Supertest |                                                        |                                                                                        |

## Request flow

```
Browser ──► Next.js (server components fetch the API; public pages are SSR/ISR for SEO)
              │
              ▼
          NestJS API  /api/v1
            Helmet · CORS (web origin only) · rate limit · Zod pipe
            Auth guard (session cookie, Milestone 2) · Permission guard (RBAC)
            Controller ─► Service ─► Prisma (transaction for multi-step writes)
            Audit interceptor ─► audit_logs (append-only)
              │
              ▼
          PostgreSQL 16 (+ PostGIS, pg_trgm)      Private object storage (claim documents)
```

## API modules (planned order)

| Module       | Milestone | Owns                                                                     |
| ------------ | --------- | ------------------------------------------------------------------------ |
| health       | 0 ✓       | liveness                                                                 |
| reference    | 1         | categories, specialties, qualifications, authorities, locations          |
| directory    | 1         | professionals, institutions, branches, affiliations (read + admin write) |
| search       | 1         | neutral search: relevance, distance, exact match, alphabetical           |
| auth         | 2         | users, sessions, MFA, login events                                       |
| claims       | 2         | claim state machine, contact verification, documents, references         |
| verification | 3         | verification records/events, label derivation, re-verification           |
| accounts     | 3         | professional and institution dashboards, access rows                     |
| moderation   | 4         | profile change requests, information reports, duplicates, merges         |
| privacy      | 4         | consent, privacy requests, grievance                                     |
| seo          | 5         | slugs, redirects from the old site, sitemaps, structured data            |

## Key decisions

1. **Login is not the record.** A `User` is a login. Access to a professional or an institution is a row in
   `professional_account_users` / `institution_account_users`, created only when a claim is `APPROVED`.
2. **Registrations are unique per authority**, never globally. The same number can exist at two councils.
3. **Labels are derived**, never typed in. `deriveProfessionalLabel` (packages/shared) reads verification records.
   Every label says what was checked; none implies clinical competence.
4. **Neutral ranking.** The search sort enum allows only `relevance`, `distance`, `name`. There is no field
   for paid placement, and adding one is against `CLAUDE.md` rule 4.
5. **Integrity in the database**, not only in code: CHECK constraints, partial unique indexes, composite
   foreign keys and append-only triggers. See [database-schema.md](database-schema.md).
6. **Search starts in Postgres** (full-text + trigram + PostGIS). A separate search engine is added only when
   measured load or relevance needs it.
7. **Private documents** go to private object storage (MinIO locally, S3-compatible in production) and are
   served only by short-lived signed URLs after a permission check.
