# Staging preview bundle

A click-through preview of the public website for shared/cloud hosting that has Node.js
but no PostgreSQL (for example Hostinger web/cloud hosting). **Sample data only. Never
point this at doctordm.com or any production system.**

## What it is

- `apps/web` built with `NEXT_OUTPUT=standalone`.
- An in-process [PGlite](https://pglite.dev) (WASM Postgres with PostGIS and `pg_trgm`)
  loaded from a snapshot taken after running the Prisma migrations and the development
  seed (`[SAMPLE]` records only). `server.mjs` exposes it on a private Unix socket over the Postgres
  wire protocol and sets `DATABASE_URL`, so the app code is unchanged.
- Without `DDM_DATA_DIR` the database is in memory: every restart resets it to the snapshot.
  With it, the database is persistent (see below). Indexing is off
  (`NEXT_PUBLIC_ALLOW_INDEXING=false`) and the sample-data banner is shown.
- The NestJS API runs in the same process with no port: `server.mjs` routes `/api/*` to it
  before Next.js sees the request (Swagger at `/api/docs`).
- No email is sent. Set `STAGING_STAFF_EMAIL` and `STAGING_STAFF_PASSWORD` on the host to
  create a verification staff account at start-up and to open `/__staging/outbox/` (HTTP
  Basic auth with the same values), which shows the messages the app would have sent, such
  as verification codes. Uploaded claim documents are stored on the host's disk.
- Optional test logins, created at start-up when both variables of a pair are set:
  `STAGING_ADMIN_EMAIL`/`_PASSWORD` (super administrator: import wizard, `/admin/seo`),
  `STAGING_DOCTOR_EMAIL`/`_PASSWORD` and `STAGING_CLINIC_EMAIL`/`_PASSWORD` (plain logins with
  no record access; they reach a listing only through a claim that staff approve).

## Build and deploy

### From Git (Hostinger Node.js Git deploy)

Root directory `.`, package manager `pnpm`, Node.js 22, app type `express`,
build script `staging:build`, entry file `dist/staging-preview/server.mjs`.
The build runs migrations and the sample seed into the snapshot; nothing else is needed.
The bundle has no symlinks, because hosts that copy the build output (Hostinger does)
break pnpm's symlinked `node_modules`. Next builds with webpack, which also works where the
native SWC binary cannot load (old glibc).

### As an uploaded archive

```bash
bash scripts/staging/build-preview.sh   # -> dist/staging-preview.zip
```

Upload `dist/staging-preview.zip` as a Node.js archive deploy with app type `express`,
entry file `server.mjs`, Node.js 22, root directory `.`. The host's `PORT` is honoured.

## Persistent database (real listings)

Set `DDM_DATA_DIR` on the host to an absolute path **outside** the deployed app, for example
`/home/<user>/doctordm-data`. `server.mjs` then keeps the PGlite data directory there, so data
survives restarts and redeploys (`persistent-db.mjs`):

- **First start:** an empty data directory is created from `$DDM_DATA_DIR/initial.tar.gz`, or
  from the file named by `DDM_INITIAL_DATA` (moved into the data directory, then deleted, so it
  can be uploaded to a web-reachable folder such as `public_html`), or downloaded from
  `DDM_INITIAL_DATA_URL`. Without any of these the site serves the sample snapshot instead of
  creating an empty database (set `DDM_ALLOW_EMPTY_DB=yes` to start empty). A database that was
  created empty before the data arrived is set aside (`pgdata.empty-*`) and replaced.
- **Data arriving later:** while no initial data has been loaded, the app checks for it once a
  minute (including anywhere a few levels under the home folder, such as a Git clone in
  `public_html/ddm-data/`) and exits when it appears, because some hosts cannot be told to
  restart the app. The host starts a new process on the next request, which loads the data.
- **Every start:** migrations in `app/migrations/` that the database has not had yet are applied
  (tracked in `_ddm_migrations`), after a backup.
- **Backups:** `$DDM_DATA_DIR/backups/`, before migrations and once a day; the last 7 are kept.
  A backup is a PGlite data-directory tarball: rename it to `initial.tar.gz` in an empty data
  directory to restore.
- **One owner:** only the process holding `db.lock` opens the database. A second copy of the app
  (the host starts the new version before stopping the old one) uses the owner's socket and takes
  over when it exits. Claim documents go to `$DDM_DATA_DIR/storage/private/`.

Build `initial.tar.gz` from the listing exports (not in Git) with:

```bash
mkdir -p /tmp/pgl && cp scripts/staging/package.json /tmp/pgl/ && (cd /tmp/pgl && npm install --omit=dev)
cp scripts/staging/{build-listings-data,migrate,pglite-server}.mjs /tmp/pgl/
node /tmp/pgl/build-listings-data.mjs "$PWD" initial.tar.gz <file.csv|file.xlsx> ...
```

It runs the migrations, loads reference data only (no `[SAMPLE]` records) and imports the files
with `pnpm db:import`. PGlite is one Postgres session; `pglite-server.mjs` keeps parallel
connections from interleaving inside a transaction or an extended-protocol exchange.

This is a staging setup. Before doctordm.com launches, move the data to managed PostgreSQL
(PostGIS + `pg_trgm`) with `pg_dump` from a backup.

## Cold starts and redeploys

The host starts the app on the first request after it has been idle, and Next.js listens before the
database is open. `server.mjs` holds every page and `/api/*` request until the database (and API) are ready,
so that first visitor waits a few seconds instead of getting an error page. If start-up takes longer than
`DDM_READY_TIMEOUT_MS` (default 45 000) the visitor gets a "starting up" page that refreshes itself. The log
line `Accepting page requests (database opened in … ms)` shows how long start-up took.
