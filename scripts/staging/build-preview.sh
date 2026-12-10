#!/usr/bin/env bash
# Builds the self-contained staging preview bundle (Next.js standalone + PGlite sample DB).
# Output: dist/staging-preview/ (start with `node dist/staging-preview/server.mjs`) and
# dist/staging-preview.zip for archive uploads (skip the zip with STAGING_ZIP=0).
#
# The build runs in a scratch copy of the repository installed with pnpm's hoisted linker,
# so the bundle has a plain node_modules tree with no symlinks (hosting file managers and
# zip extractors do not keep pnpm's symlinked layout). Your own node_modules is not touched.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
BUNDLE="$ROOT/dist/staging-preview"
# The app lives in app/ with its own node_modules. The bundle root has a dependency-free
# package.json, so a host that runs `npm install` at the root cannot prune the app's modules.
OUT="$BUNDLE/app"
# Scratch copy inside dist/ (git-ignored), not /tmp: shared hosts often mount /tmp noexec.
mkdir -p "$ROOT/dist"
WORK="$(mktemp -d "$ROOT/dist/.build.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

rm -rf "$BUNDLE" "$ROOT/dist/staging-preview.zip"
find "$ROOT/dist" -maxdepth 1 -name '.build.*' ! -path "$WORK" -exec rm -rf {} +
cd "$ROOT"
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  git ls-files -co --exclude-standard -z | tar --null -T - -cf - | tar -xf - -C "$WORK"
else
  tar --exclude=./node_modules --exclude='*/node_modules' --exclude='*/.next' --exclude=./dist -cf - . | tar -xf - -C "$WORK"
fi

cd "$WORK"
pnpm install --frozen-lockfile --config.node-linker=hoisted
pnpm --filter @doctordm/database generate
pnpm --filter @doctordm/shared --filter @doctordm/validation --filter @doctordm/database build
pnpm --filter @doctordm/api build
# Webpack rather than Turbopack: Turbopack needs the native SWC binary, which some shared
# hosts cannot load (glibc too old); webpack falls back to the WASM SWC build.
# Indexing is off unless the host sets DDM_ALLOW_INDEXING=true (the live site; see server.mjs).
INDEXING=false
[ "${DDM_ALLOW_INDEXING:-}" = "true" ] && INDEXING=true
NEXT_OUTPUT=standalone NEXT_PUBLIC_ALLOW_INDEXING="$INDEXING" pnpm --filter @doctordm/web exec next build --webpack

# Standalone server plus the assets Next leaves out of it. -L dereferences every symlink;
# with the hoisted layout each copied package still resolves its deps from app/node_modules.
mkdir -p "$OUT"
cp -aL apps/web/.next/standalone/. "$OUT/"
mkdir -p "$OUT/apps/web/.next"
cp -a apps/web/.next/static "$OUT/apps/web/.next/static"
[ -d apps/web/public ] && cp -a apps/web/public "$OUT/apps/web/public"

# NestJS API with its production dependencies (served in-process by server.mjs under /api/).
pnpm --filter @doctordm/api deploy --legacy --prod --config.node-linker=hoisted "$WORK/.api-deploy"
cp -aL "$WORK/.api-deploy" "$OUT/api"
rm -rf "$OUT/api/node_modules/.bin" "$OUT/api/src" "$OUT/api/test"

# Runtime: PGlite and the launcher. Installed in a scratch dir and copied in,
# because npm would prune the traced Next.js modules.
cp scripts/staging/package.json scripts/staging/server.mjs scripts/staging/persistent-db.mjs \
  scripts/staging/pglite-server.mjs scripts/staging/migrate.mjs "$OUT/"
# Migrations, applied at start-up to a persistent database (DDM_DATA_DIR).
cp -a packages/database/prisma/migrations "$OUT/migrations"
cp scripts/staging/bundle-package.json "$BUNDLE/package.json"
printf "import './app/server.mjs';\n" > "$BUNDLE/server.mjs"
mkdir -p "$WORK/.deps"
cp scripts/staging/package.json "$WORK/.deps/"
(cd "$WORK/.deps" && npm install --omit=dev --no-audit --no-fund --no-package-lock)
mkdir -p "$OUT/node_modules/@electric-sql"
cp -a "$WORK/.deps/node_modules/@electric-sql/." "$OUT/node_modules/@electric-sql/"

# The argon2 native addon cannot load on hosts with an old glibc (and cannot compile there),
# so the staging API uses a WebAssembly stand-in with the same PHC hash format.
rm -rf "$OUT/api/node_modules/argon2"
cp -a scripts/staging/argon2-wasm "$OUT/api/node_modules/argon2"
cp -a "$WORK/.deps/node_modules/hash-wasm" "$OUT/api/node_modules/hash-wasm"

# Sample-data snapshot (migrations + development seed).
mkdir -p "$OUT/data"
cp scripts/staging/seed-snapshot.mjs "$OUT/"
node "$OUT/seed-snapshot.mjs" "$WORK" "$OUT/data/doctordm-sample.tar.gz"
rm "$OUT/seed-snapshot.mjs"

if [ -n "$(find "$BUNDLE" -type l -print -quit)" ]; then
  echo "Bundle still contains symlinks:" >&2
  find "$BUNDLE" -type l >&2
  exit 1
fi
if [ "${STAGING_ZIP:-1}" = "1" ]; then
  (cd "$BUNDLE" && zip -qr ../staging-preview.zip .)
  echo "Bundle: $ROOT/dist/staging-preview.zip"
fi
echo "Preview built in $BUNDLE. Start with: node $BUNDLE/server.mjs"
