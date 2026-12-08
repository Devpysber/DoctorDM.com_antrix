# DoctorDM 2.0

Healthcare discovery and professional information platform for India, by Psyber Technologies.
Patients find verified healthcare professionals and institutions; professionals and institutions claim and
maintain their listings through a reviewed claim process. DoctorDM is not a telemedicine product and does not
sell patient referrals or paid rankings.

- Product requirements: [`PRD.md`](PRD.md)
- Development rules: [`CLAUDE.md`](CLAUDE.md)
- Architecture: [`docs/architecture.md`](docs/architecture.md) · Database: [`docs/database-schema.md`](docs/database-schema.md)
- API: [`docs/api-specification.md`](docs/api-specification.md) · Flows: [`docs/user-flows.md`](docs/user-flows.md)
- Compliance: [`docs/compliance-matrix.md`](docs/compliance-matrix.md) · Security: [`docs/security.md`](docs/security.md)
- Testing: [`docs/testing.md`](docs/testing.md) · Deployment: [`docs/deployment.md`](docs/deployment.md)
- Changes: [`CHANGELOG.md`](CHANGELOG.md)

## Repository layout

```
apps/web            Next.js 16 web app (http://localhost:3000)
apps/api            NestJS 11 API (http://localhost:4000/api/v1, docs at /api/docs)
packages/database   Prisma schema, migrations, seed, database tests
packages/shared     Enums, claim state machine, verification labels
packages/validation Zod schemas and normalisers
packages/ui         Design system components
packages/config     TypeScript and ESLint presets
```

## Prerequisites

- Node.js 24 (`nvm use`) — 22.12+ works
- pnpm 10 (`corepack enable`)
- Docker with Compose, **or** a local PostgreSQL 16 with PostGIS 3.4 (see below)

## First-time setup

```bash
git clone https://github.com/Devpysber/DoctorDM.com_antrix.git doctordm
cd doctordm
corepack enable
pnpm install
cp .env.example .env          # then pick a local POSTGRES_PASSWORD and use it in both URLs; never commit .env
pnpm db:up                    # PostgreSQL 16 + PostGIS in Docker (creates doctordm_dev and doctordm_test)
pnpm db:deploy                # apply migrations
pnpm db:seed                  # reference data + clearly labelled [SAMPLE] records
pnpm dev                      # web :3000, api :4000
```

Open <http://localhost:3000> (shows API status) and <http://localhost:4000/api/docs> (Swagger).

### Without Docker (Ubuntu/Debian)

```bash
sudo POSTGRES_PASSWORD=<your local password> bash scripts/db/setup-native.sh   # installs PostgreSQL 16 + PostGIS, creates role, databases and extensions
```

On Windows, use Docker Desktop (recommended) or WSL2 with the script above.

### Optional services

```bash
docker compose --profile storage up -d minio    # S3-compatible private document storage (:9000, console :9001)
docker compose --profile email up -d mailpit     # catch-all SMTP with web UI (:8025)
```

## Everyday commands

| Command                               | What it does                                                            |
| ------------------------------------- | ----------------------------------------------------------------------- |
| `pnpm dev`                            | Run web and API in watch mode                                           |
| `pnpm lint` / `pnpm typecheck`        | ESLint / TypeScript across the workspace                                |
| `pnpm test`                           | Unit and component tests (no database)                                  |
| `pnpm test:integration`               | API e2e and database rule tests against `TEST_DATABASE_URL`             |
| `pnpm build`                          | Production build of every package                                       |
| `pnpm format`                         | Prettier                                                                |
| `pnpm db:migrate`                     | Create and apply a new migration after editing `schema.prisma`          |
| `pnpm db:deploy`                      | Apply committed migrations                                              |
| `pnpm db:seed`                        | Load reference and `[SAMPLE]` data (refuses with `NODE_ENV=production`) |
| `pnpm db:reset`                       | Drop and rebuild the **local dev** database, then seed                  |
| `pnpm --filter @doctordm/api openapi` | Export `apps/api/openapi.json`                                          |

## Environment variables

See [`.env.example`](.env.example). The API validates its configuration at startup and refuses to start if it is invalid.

| Variable                     | Used by       | Purpose                                                  |
| ---------------------------- | ------------- | -------------------------------------------------------- |
| `DATABASE_URL`               | API, database | Development database                                     |
| `TEST_DATABASE_URL`          | tests         | Separate test database (must differ from `DATABASE_URL`) |
| `API_PORT`                   | API           | Default 4000                                             |
| `WEB_ORIGIN`                 | API           | Allowed CORS origin                                      |
| `SWAGGER_ENABLED`            | API           | Serve `/api/docs`                                        |
| `API_BASE_URL`               | web           | Where the web app reaches the API                        |
| `NEXT_PUBLIC_ALLOW_INDEXING` | web           | `true` only in production; otherwise pages are `noindex` |

## Sample data

All development and test data is invented and labelled: names start with `[SAMPLE]`, `is_sample = true`,
registration numbers start with `SAMPLE-`. Never load it into production and never add real people's data to fixtures.

## Status

Milestone 0 (engineering foundation) is in progress. See [`CHANGELOG.md`](CHANGELOG.md).
