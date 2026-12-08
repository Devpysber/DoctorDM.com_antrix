/* eslint-disable no-console -- build script */
/**
 * Builds the staging preview database snapshot.
 * Runs the Prisma migrations and the development seed (sample data only) against an
 * in-memory PGlite (WASM Postgres + PostGIS + pg_trgm), then writes the data directory
 * to a gzipped tarball that server.mjs loads at start-up.
 *
 * Usage: node seed-snapshot.mjs <repo-root> <out.tar.gz>
 */
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { postgis } from '@electric-sql/pglite-postgis';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const [repo, out] = process.argv.slice(2);
const migrationsDir = path.join(repo, 'packages/database/prisma/migrations');

const db = await PGlite.create({ extensions: { postgis, pg_trgm } });
for (const dir of fs.readdirSync(migrationsDir).sort()) {
  const file = path.join(migrationsDir, dir, 'migration.sql');
  if (!fs.existsSync(file)) continue;
  console.log(`Applying migration ${dir}`);
  await db.exec(fs.readFileSync(file, 'utf8'));
}

// A private Unix socket, not a TCP port: on shared hosting 127.0.0.1 ports are shared
// with other accounts on the same server.
const socketDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddm-pg-'));
const server = new PGLiteSocketServer({
  db,
  path: path.join(socketDir, '.s.PGSQL.5432'),
  maxConnections: 10,
});
await server.start();
// Must be async: a blocking spawn would stall the socket server in this process.
const status = await new Promise((resolve) => {
  const child = spawn('pnpm', ['--filter', '@doctordm/database', 'seed'], {
    cwd: repo,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'development',
      SEED_SAMPLE_DATA: 'true',
      DATABASE_URL: `postgresql://postgres:postgres@localhost/postgres?host=${socketDir}`,
    },
  });
  child.on('exit', resolve);
});
await server.stop();
fs.rmSync(socketDir, { recursive: true, force: true });
if (status !== 0) {
  console.error('Seed failed');
  process.exit(1);
}

const { rows } = await db.query('SELECT count(*)::int AS n FROM professionals');
console.log(`Snapshot holds ${rows[0].n} professionals`);
const blob = await db.dumpDataDir('gzip');
fs.writeFileSync(out, Buffer.from(await blob.arrayBuffer()));
await db.close();
console.log(`Wrote ${out}`);
