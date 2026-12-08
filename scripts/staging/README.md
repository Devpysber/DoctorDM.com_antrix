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
- The database is in memory: every restart resets it to the snapshot. Indexing is off
  (`NEXT_PUBLIC_ALLOW_INDEXING=false`) and the sample-data banner is shown.
- The NestJS API is not part of the bundle. Pages that only read the directory work;
  anything that needs `/api/v1` (sign-in, claim submission) does not.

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
