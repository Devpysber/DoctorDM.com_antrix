#!/usr/bin/env bash
# Sets up PostgreSQL 16 + PostGIS without Docker (Debian/Ubuntu), matching docker-compose.yml.
# Development only. Run with sudo/root.
set -euo pipefail
: "${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD (same value as in .env)}"
apt-get install -y postgresql-16 postgresql-16-postgis-3
pg_ctlcluster 16 main start || true
su postgres -c "psql -tAc \"SELECT 1 FROM pg_roles WHERE rolname='doctordm'\"" | grep -q 1 \
  || su postgres -c "psql -c \"CREATE ROLE doctordm LOGIN PASSWORD '${POSTGRES_PASSWORD}' SUPERUSER; -- local dev only, matches the Docker image\""
for db in doctordm_dev doctordm_test; do
  su postgres -c "psql -tAc \"SELECT 1 FROM pg_database WHERE datname='$db'\"" | grep -q 1 \
    || su postgres -c "createdb -O doctordm $db"
  su postgres -c "psql -d $db -c 'CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pg_trgm; CREATE EXTENSION IF NOT EXISTS citext; CREATE EXTENSION IF NOT EXISTS unaccent;'"
done
echo "PostgreSQL ready: postgresql://doctordm:<POSTGRES_PASSWORD>@localhost:5432/doctordm_dev"
