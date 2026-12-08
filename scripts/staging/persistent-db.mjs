/* eslint-disable no-console -- process entry point helper */
/**
 * Persistent PGlite database for the staging host (DDM_DATA_DIR).
 *
 * Layout under DDM_DATA_DIR (outside the deployed app, which redeploys replace):
 *   pgdata/            Postgres data directory
 *   initial.tar.gz     optional: loaded into an empty pgdata on first start (or moved here
 *                      from DDM_INITIAL_DATA)
 *   backups/           gzipped copies: before migrations, and once a day (last 7 kept)
 *   run/               the Unix socket the app connects to (mode 0700)
 *   db.lock            which process owns pgdata (pid + heartbeat)
 *   storage/private/   uploaded claim documents
 *
 * PGlite is single-process. The host can briefly run two copies of the app (a redeploy starts
 * the new one before the old one exits), so exactly one process opens pgdata: the one holding
 * db.lock. Any other copy connects to the owner's socket and takes over when the owner is gone.
 */
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { postgis } from '@electric-sql/pglite-postgis';
import fs from 'node:fs';
import path from 'node:path';
import { applyMigrations } from './migrate.mjs';
import { startPgliteSocket } from './pglite-server.mjs';

const HEARTBEAT_MS = 5_000;
const STALE_MS = 30_000;
const BACKUPS_KEPT = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

function tryLock(lockFile) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(lockFile, String(process.pid), { flag: 'wx', mode: 0o600 });
      return true;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    let pid = 0;
    let age = Infinity;
    try {
      pid = Number(fs.readFileSync(lockFile, 'utf8'));
      age = Date.now() - fs.statSync(lockFile).mtimeMs;
    } catch {
      continue; // removed meanwhile: try again
    }
    if (pid === process.pid) return true;
    if (pid > 0 && alive(pid) && age < STALE_MS) return false;
    console.log(`Database lock held by gone process ${pid}; taking over`);
    fs.rmSync(lockFile, { force: true });
  }
  return false;
}

async function backup(db, dir, label) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(dir, `${stamp}-${label}.tar.gz`);
  const blob = await db.dumpDataDir('gzip');
  fs.writeFileSync(`${file}.part`, Buffer.from(await blob.arrayBuffer()), { mode: 0o600 });
  fs.renameSync(`${file}.part`, file);
  const old = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.tar.gz'))
    .sort()
    .slice(0, -BACKUPS_KEPT);
  for (const f of old) fs.rmSync(path.join(dir, f), { force: true });
  console.log(`Database backup written: ${path.basename(file)}`);
}

export function preparePersistentDatabase({ dataRoot, migrationsDir }) {
  if (!path.isAbsolute(dataRoot)) throw new Error('DDM_DATA_DIR must be an absolute path');
  fs.mkdirSync(dataRoot, { recursive: true, mode: 0o700 });
  const pgdata = path.join(dataRoot, 'pgdata');
  const runDir = path.join(dataRoot, 'run');
  const lockFile = path.join(dataRoot, 'db.lock');
  const socketPath = path.join(runDir, '.s.PGSQL.5432');
  const backups = path.join(dataRoot, 'backups');
  fs.mkdirSync(runDir, { recursive: true, mode: 0o700 });

  let owner = false;
  process.on('exit', () => {
    if (!owner) return;
    try {
      if (Number(fs.readFileSync(lockFile, 'utf8')) === process.pid) fs.rmSync(lockFile);
      fs.rmSync(socketPath, { force: true });
    } catch {
      // best effort
    }
  });

  async function becomeOwner() {
    owner = true;
    setInterval(() => {
      const now = new Date();
      try {
        fs.utimesSync(lockFile, now, now);
      } catch {
        // lock removed by hand: keep running, the next start re-creates it
      }
    }, HEARTBEAT_MS).unref();

    const fresh = !fs.existsSync(path.join(pgdata, 'PG_VERSION'));
    const initial = path.join(dataRoot, 'initial.tar.gz');
    // DDM_INITIAL_DATA: a tarball uploaded somewhere the host's file upload can reach (such as
    // public_html). It is moved into the data directory so it does not stay web-reachable.
    const uploaded = process.env.DDM_INITIAL_DATA?.trim();
    if (fresh && uploaded && !fs.existsSync(initial) && fs.existsSync(uploaded)) {
      fs.copyFileSync(uploaded, initial);
      fs.rmSync(uploaded, { force: true });
      console.log('Moved DDM_INITIAL_DATA into the data directory');
    }
    let loadDataDir;
    if (fresh && fs.existsSync(initial)) {
      console.log('Creating the database from initial.tar.gz');
      loadDataDir = new Blob([fs.readFileSync(initial)]);
    } else if (fresh) {
      console.log('Creating an empty database (no initial.tar.gz)');
    }
    fs.mkdirSync(pgdata, { recursive: true, mode: 0o700 });
    const db = await PGlite.create({
      dataDir: pgdata,
      loadDataDir,
      extensions: { postgis, pg_trgm },
    });

    const { rows } = await db.query('SELECT name FROM _ddm_migrations').catch(() => ({ rows: [] }));
    const known = new Set(rows.map((r) => r.name));
    const pending = fs.readdirSync(migrationsDir).filter((d) => !known.has(d) && /^\d/.test(d));
    if (pending.length > 0 && !fresh) await backup(db, backups, 'before-migrations');
    await applyMigrations(db, migrationsDir);

    fs.rmSync(socketPath, { force: true }); // left over from a crash
    await startPgliteSocket(db, socketPath);
    console.log('Database ready (persistent)');

    const latest = () =>
      fs.existsSync(backups)
        ? Math.max(
            0,
            ...fs.readdirSync(backups).map((f) => fs.statSync(path.join(backups, f)).mtimeMs),
          )
        : 0;
    const daily = () => {
      if (Date.now() - latest() >= DAY_MS)
        backup(db, backups, 'daily').catch((e) => console.error('Backup failed', e));
    };
    setTimeout(daily, 60_000).unref();
    setInterval(daily, 60 * 60 * 1000).unref();
  }

  async function open() {
    if (tryLock(lockFile)) return becomeOwner();
    console.log('Another app process owns the database; using its socket');
    // Take over once that process has gone (a redeploy stops it shortly after this one starts).
    await new Promise((resolve) => {
      const timer = setInterval(() => {
        if (fs.existsSync(socketPath)) resolve();
        if (!tryLock(lockFile)) return;
        clearInterval(timer);
        becomeOwner().then(resolve, (e) => {
          console.error('Database takeover failed', e);
          process.exit(1);
        });
      }, 2_000);
    });
  }

  return { socketDir: runDir, open };
}
