/* eslint-disable no-console -- process entry point */
/**
 * DoctorDM staging preview entry point. NOT for production.
 *
 * Shared hosting has no PostgreSQL, so this starts an in-process PGlite (WASM Postgres
 * with PostGIS and pg_trgm) from the sample-data snapshot built by seed-snapshot.mjs,
 * exposes it on 127.0.0.1 over the Postgres wire protocol, and then starts the
 * Next.js standalone server, which connects through DATABASE_URL as usual.
 * The database lives in memory: every restart goes back to the snapshot.
 */
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { postgis } from '@electric-sql/pglite-postgis';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const DB_PORT = Number(process.env.PREVIEW_DB_PORT ?? 54329);

// Two layouts: the uploaded bundle (server.mjs sits next to apps/web/server.js) or an
// in-place Git build (scripts/staging/server.mjs, standalone output under apps/web/.next).
const appRoot = fs.existsSync(path.join(here, 'apps/web/server.js'))
  ? here
  : path.resolve(here, '../../apps/web/.next/standalone');
const snapshot = fs.readFileSync(path.join(appRoot, 'data/doctordm-sample.tar.gz'));
const db = await PGlite.create({
  loadDataDir: new Blob([snapshot]),
  extensions: { postgis, pg_trgm },
});
const dbServer = new PGLiteSocketServer({
  db,
  host: '127.0.0.1',
  port: DB_PORT,
  maxConnections: 20,
});
await dbServer.start();
console.log(`Preview database listening on 127.0.0.1:${DB_PORT}`);

process.env.DATABASE_URL = `postgresql://postgres:postgres@127.0.0.1:${DB_PORT}/postgres?sslmode=disable`;
process.env.NODE_ENV = 'production';
process.env.NEXT_PUBLIC_ALLOW_INDEXING = 'false';
process.env.PORT ??= '3000';
process.env.HOSTNAME = process.env.PREVIEW_HOSTNAME ?? '0.0.0.0';

await import(pathToFileURL(path.join(appRoot, 'apps/web/server.js')).href);
