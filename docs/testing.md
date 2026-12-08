# Testing

Rule: a feature is not done until its tests pass (`CLAUDE.md` rule 11).

| Level               | Tool                             | Where                                  | Command                 | Needs DB                  |
| ------------------- | -------------------------------- | -------------------------------------- | ----------------------- | ------------------------- |
| Unit (packages)     | Vitest                           | `packages/*/src/**/*.spec.ts`          | `pnpm test`             | no                        |
| Unit (API)          | Jest 30 + SWC                    | `apps/api/src/**/*.spec.ts`            | `pnpm test`             | no                        |
| Component (web, ui) | Vitest + Testing Library + jsdom | `apps/web`, `packages/ui`              | `pnpm test`             | no                        |
| API e2e             | Jest + Supertest                 | `apps/api/test/*.e2e-spec.ts`          | `pnpm test:integration` | not yet                   |
| Database rules      | Vitest + `pg`                    | `packages/database/test/*.int-spec.ts` | `pnpm test:integration` | yes (`TEST_DATABASE_URL`) |
| Browser e2e         | Playwright                       | `apps/web/e2e`                         | Milestone 1             | yes                       |

## Current suite (Milestone 0)

| Package                | Tests                                                                              |
| ---------------------- | ---------------------------------------------------------------------------------- |
| `@doctordm/shared`     | 10 — claim transitions, reference format, label derivation                         |
| `@doctordm/validation` | 5 — normalisers and schemas                                                        |
| `@doctordm/api`        | 2 unit + 4 e2e — env validation, health, structured 404, security headers, OpenAPI |
| `@doctordm/ui`         | 2 — VerificationBadge shows what was checked                                       |
| `@doctordm/web`        | 4 — API client and status component                                                |
| `@doctordm/database`   | 25 — every database-level rule, sample labelling, search and distance              |

## Database tests

- Run only against `TEST_DATABASE_URL`; the setup refuses if it equals `DATABASE_URL` or `NODE_ENV=production`.
- Global setup applies migrations, truncates all tables, then loads reference data and `[SAMPLE]` records.
- Each test runs in a transaction that is rolled back. Expected failures use a savepoint and assert the
  Postgres error code and constraint name.

## Conventions

- Test behaviour, not implementation. One reason to fail per test.
- No real personal data in fixtures: use `[SAMPLE]` names, `example.test` emails, `SAMPLE-` registration numbers.
- When a run fails, re-run only the failing tests while fixing; run the full suite before opening a PR.
