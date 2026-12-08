# CLAUDE.md — DoctorDM 2.0 permanent development rules

This file is read at the start of every Claude Code session in this repository.
`PRD.md` is the master product specification. `docs/architecture.md` and
`docs/database-schema.md` are the implementation baseline. When this file, the
PRD and the docs disagree, stop and ask the product owner (Psyber Technologies).

## What DoctorDM is

A healthcare discovery and professional information platform for India first,
built as a custom Node.js modular monolith. It is **not** WordPress, **not** a
telemedicine product and **not** a marketplace that sells patient referrals.

## Non-negotiable rules

1. Read `PRD.md` and the relevant `docs/` file before changing a module.
2. Never fabricate professional or institution records. Development and test
   data must be clearly labelled sample data (`[SAMPLE]` prefix in names,
   `is_sample = true`) and must never be seeded into production.
3. Never bypass verification. A claim only grants account access after the
   claim state machine reaches `APPROVED`.
4. Never implement paid doctor rankings, subscription-based search boosts,
   sponsored ordering or patient referral commissions. Search ordering stays
   neutral: relevance, distance, exact match, alphabetical.
5. Never expose private verification documents. They live in private object
   storage, are served only via short-lived signed URLs after a permission
   check, and are never indexable.
6. Never store patient medical records, prescriptions or clinical histories.
7. Never hardcode credentials or secrets. Configuration comes from environment
   variables validated at startup; `.env` files are never committed.
8. Never connect to, modify or deploy to the live doctordm.com site or any
   production system without explicit written approval from the product owner.
9. Permissions are enforced in the API (NestJS guards), never only in the UI.
10. Every status change on claims, verification records and profile changes
    is written to `verification_events` and/or `audit_logs`.
11. Report incomplete work honestly. Do not mark a step done if its tests fail.

## Architecture in one paragraph

pnpm + Turborepo monorepo. `apps/web` is Next.js (App Router, Tailwind,
shadcn/ui). `apps/api` is NestJS serving REST at `/api/v1` with Swagger at
`/api/docs`. `packages/database` owns the Prisma schema, migrations and seed.
`packages/shared` holds enums and types, `packages/validation` holds Zod schemas
shared by web and API, `packages/ui` holds design-system components,
`packages/config` holds tsconfig/ESLint presets. PostgreSQL 16 + PostGIS +
`pg_trgm` is the only datastore until a documented need says otherwise.

## Data model rules

- UUID primary keys, `created_at`, `updated_at` on every core table;
  `deleted_at` where soft deletion applies.
- Registration numbers are unique per `(registration_authority_id,
registration_number_normalized)`, never globally.
- A claim and a verification record each target exactly one subject
  (enforced with CHECK constraints).
- A `User` is a login. Access to a professional or institution record is a row
  in `professional_account_users` / `institution_account_users`.
- Institution access never grants permission to edit professional credentials.
- Public verification labels are derived from verification records and must
  say what was checked. Verification is never presented as an endorsement of
  clinical competence.
- Schema changes go through Prisma migrations committed to Git. Never edit an
  applied migration; add a new one. Update `docs/database-schema.md` in the
  same pull request.

## How to work

For each milestone: review requirements → inspect code → explain the plan →
implement in small steps → test → security review → update docs and
`CHANGELOG.md` → report. Do not build the whole application in one go.

Commands (run from the repository root):

```bash
pnpm install
pnpm db:up            # start Postgres via Docker Compose
pnpm db:migrate       # apply migrations
pnpm db:seed          # load labelled sample data (development only)
pnpm dev              # web on :3000, api on :4000
pnpm lint && pnpm typecheck && pnpm test
```

## Code conventions

- TypeScript strict mode. No `any` without a comment explaining why.
- Validate every external input with Zod (`packages/validation`).
- Wrap multi-step writes (claim approval, merges) in a database transaction.
- API errors use the structured shape `{ statusCode, error, message, details? }`.
- Tests live next to code (`*.spec.ts`) or in `apps/api/test` for integration
  tests that need a database.
- Conventional commits (`feat:`, `fix:`, `docs:`, `chore:`, `test:`).
