#!/usr/bin/env bash
# Builds the staging preview inside the repository checkout, for hosts that build from Git
# (e.g. Hostinger Node.js Git deploys). Run after `pnpm install`; start with
# `node scripts/staging/server.mjs`. Sample data only.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

pnpm --filter @doctordm/database generate
pnpm --filter @doctordm/shared --filter @doctordm/validation --filter @doctordm/database build
# Webpack rather than Turbopack: Turbopack needs the native SWC binary, which some shared
# hosts cannot load (glibc too old); webpack falls back to the WASM SWC build.
NEXT_OUTPUT=standalone NEXT_PUBLIC_ALLOW_INDEXING=false pnpm --filter @doctordm/web exec next build --webpack

STANDALONE="$ROOT/apps/web/.next/standalone"
rm -rf "$STANDALONE/apps/web/.next/static"
cp -a apps/web/.next/static "$STANDALONE/apps/web/.next/static"
[ -d apps/web/public ] && cp -a apps/web/public "$STANDALONE/apps/web/public"

mkdir -p "$STANDALONE/data"
node scripts/staging/seed-snapshot.mjs "$ROOT" "$STANDALONE/data/doctordm-sample.tar.gz"
echo "Staging preview built. Start with: node scripts/staging/server.mjs"
