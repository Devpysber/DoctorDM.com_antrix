/* eslint-disable no-console -- build script */
/**
 * Builds the initial data directory for the persistent staging database: migrations,
 * reference data (no sample records) and the listing import, written to a gzipped PGlite
 * data-directory tarball. Upload the tarball to the host as $DDM_DATA_DIR/initial.tar.gz; the
 * server loads it the first time it starts with an empty data directory.
 *
 * Listing files are not in Git. Pass them in the order they should be imported:
 *   node scripts/staging/build-listings-data.mjs <repo-root> <out.tar.gz> <file.csv|xlsx> ...
 * Needs the packages in scripts/staging/package.json (run from a directory where they are
 * installed, or set NODE_PATH).
 */
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { postgis } from '@electric-sql/pglite-postgis';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyMigrations } from './migrate.mjs';
import { startPgliteSocket } from './pglite-server.mjs';

const [repo, out, ...files] = process.argv.slice(2);
if (!repo || !out || files.length === 0) {
  console.error('Usage: build-listings-data.mjs <repo-root> <out.tar.gz> <files...>');
  process.exit(2);
}

const db = await PGlite.create({ extensions: { postgis, pg_trgm } });
await applyMigrations(db, path.join(repo, 'packages/database/prisma/migrations'));

const socketDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddm-pg-'));
const server = await startPgliteSocket(db, path.join(socketDir, '.s.PGSQL.5432'));
const env = {
  ...process.env,
  NODE_ENV: 'development',
  DATABASE_URL: `postgresql://postgres:postgres@localhost/postgres?host=${socketDir}`,
};
// Must be async: a blocking spawn would stall the socket server in this process.
const run = (args, extra = {}) =>
  new Promise((resolve) => {
    const child = spawn('pnpm', ['--filter', '@doctordm/database', ...args], {
      cwd: repo,
      stdio: 'inherit',
      env: { ...env, ...extra },
    });
    child.on('exit', resolve);
  });

// Reference data only: roles, councils, categories, specialties, states and cities.
if ((await run(['seed'], { SEED_SAMPLE_DATA: 'false' })) !== 0) throw new Error('Seed failed');
const report = path.join(os.tmpdir(), `ddm-import-${Date.now()}.json`);
const abs = files.map((f) => path.resolve(f));
if ((await run(['import:listings', '--', '--report', report, ...abs])) !== 0)
  throw new Error('Import failed');
await server.stop();
fs.rmSync(socketDir, { recursive: true, force: true });

const count = async (sql) => (await db.query(sql)).rows[0].n;
console.log(
  `Institutions: ${await count('SELECT count(*)::int AS n FROM institutions')}, ` +
    `public: ${await count(`SELECT count(*)::int AS n FROM institutions WHERE visibility = 'PUBLIC'`)}, ` +
    `sample: ${await count('SELECT count(*)::int AS n FROM institutions WHERE is_sample')}`,
);
await db.exec('VACUUM ANALYZE');
const blob = await db.dumpDataDir('gzip');
fs.writeFileSync(out, Buffer.from(await blob.arrayBuffer()));
await db.close();
console.log(`Wrote ${out}. Import report: ${report}`);
