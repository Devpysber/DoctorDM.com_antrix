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

/**
 * Where an initial data tarball may have been put: DDM_INITIAL_DATA, then any .tar.gz in the
 * data directory itself (initial.tar.gz first), then the same names one folder up.
 */
export function findInitialData(dataRoot) {
  const found = [];
  const uploaded = process.env.DDM_INITIAL_DATA?.trim();
  if (uploaded) found.push(uploaded);
  for (const dir of [dataRoot, path.dirname(dataRoot)]) {
    found.push(path.join(dir, 'initial.tar.gz'), path.join(dir, 'ddm-initial-data.tar.gz'));
    if (dir === dataRoot && fs.existsSync(dir)) {
      for (const f of fs.readdirSync(dir).sort()) {
        if (f.endsWith('.tar.gz')) found.push(path.join(dir, f));
      }
    }
  }
  const isFile = (f) => {
    try {
      return fs.statSync(f).isFile();
    } catch {
      return false;
    }
  };
  return found.find(isFile) ?? searchHome(path.dirname(dataRoot), isFile);
}

/**
 * DDM_INITIAL_DATA_URL: download the initial tarball (for hosts where uploading a large file is
 * awkward). Used only while the database has not been loaded from initial data yet.
 */
async function downloadInitialData(url, dest) {
  const shown = url.replace(/\?.*$/, '');
  console.log(`Downloading initial data from ${shown}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Initial data download failed: HTTP ${res.status} from ${shown}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 1e6 || buf[0] !== 0x1f || buf[1] !== 0x8b) {
    throw new Error(`Initial data from ${shown} is not a gzip tarball (${buf.length} bytes)`);
  }
  fs.writeFileSync(`${dest}.part`, buf, { mode: 0o600 });
  fs.renameSync(`${dest}.part`, dest);
  console.log(`Downloaded initial data (${buf.length} bytes)`);
}

/** Last resort: the file uploaded somewhere else under the home folder (a few levels deep). */
function searchHome(home, isFile) {
  const names = new Set(['initial.tar.gz', 'ddm-initial-data.tar.gz']);
  const skip = new Set(['node_modules', 'hbuilds', 'backups', 'pgdata', 'wp-content', 'vendor']);
  const walk = (dir, depth) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return undefined;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isFile() && names.has(e.name) && isFile(full) && fs.statSync(full).size > 1e6) {
        console.log(`Found initial data at ${full}`);
        return full;
      }
    }
    if (depth === 0) return undefined;
    for (const e of entries) {
      if (!e.isDirectory() || e.name.startsWith('.') || skip.has(e.name)) continue;
      const hit = walk(path.join(dir, e.name), depth - 1);
      if (hit) return hit;
    }
    return undefined;
  };
  return walk(home, 4);
}

/**
 * Started without initial data: some hosts cannot be told to restart the app, so check for the
 * upload once a minute and exit when it arrives. The host starts a fresh process on the next
 * request, and that process loads the data.
 */
export function exitWhenInitialDataArrives(dataRoot, intervalMs = 60_000) {
  const timer = setInterval(() => {
    const source = findInitialData(dataRoot);
    if (!source) return;
    console.log(`Initial data arrived (${source}); restarting to load it`);
    clearInterval(timer);
    process.exit(0);
  }, intervalMs);
  timer.unref();
  return timer;
}

export function preparePersistentDatabase({
  dataRoot,
  migrationsDir,
  onUnavailable = () => {},
  onAvailable = () => {},
}) {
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

    const initial = path.join(dataRoot, 'initial.tar.gz');
    const loadedMarker = path.join(dataRoot, 'initial.loaded');
    const url = process.env.DDM_INITIAL_DATA_URL?.trim();
    if (url && !fs.existsSync(loadedMarker) && !fs.existsSync(initial)) {
      await downloadInitialData(url, initial).catch((e) =>
        console.error(`Initial data download failed: ${e.message}`),
      );
    }
    const source = findInitialData(dataRoot);
    if (source && source !== initial) {
      fs.copyFileSync(source, initial);
      // An upload in a web-reachable folder is removed once copied.
      if (
        source === process.env.DDM_INITIAL_DATA?.trim() ||
        source.split(path.sep).includes('public_html')
      ) {
        fs.rmSync(source, { force: true });
      }
      console.log(`Copied initial data from ${source}`);
    }
    if (!source && !fs.existsSync(loadedMarker)) {
      const list = (d) => (fs.existsSync(d) ? fs.readdirSync(d).join(', ') : '(missing)');
      console.warn(
        `No initial data found. ${dataRoot}: ${list(dataRoot)}; ` +
          `${path.dirname(dataRoot)}: ${list(path.dirname(dataRoot))}`,
      );
    }
    let fresh = !fs.existsSync(path.join(pgdata, 'PG_VERSION'));
    // A database created empty before the initial data arrived is set aside, never one with data.
    if (!fresh && fs.existsSync(initial) && !fs.existsSync(loadedMarker)) {
      const probe = await PGlite.create({ dataDir: pgdata, extensions: { postgis, pg_trgm } });
      const { rows } = await probe
        .query(
          'SELECT (SELECT count(*) FROM institutions)::int + (SELECT count(*) FROM professionals)::int AS n',
        )
        .catch(() => ({ rows: [{ n: 0 }] }));
      await probe.close();
      if (rows[0].n === 0) {
        const aside = `${pgdata}.empty-${Date.now()}`;
        fs.renameSync(pgdata, aside);
        console.log(`Set aside an empty database (${path.basename(aside)}) to load initial data`);
        fresh = true;
      } else {
        fs.writeFileSync(loadedMarker, 'existing data kept\n');
      }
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
    if (loadDataDir) fs.writeFileSync(loadedMarker, `${new Date().toISOString()}\n`);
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
    if (!fs.existsSync(loadedMarker)) exitWhenInitialDataArrives(dataRoot);
  }

  async function open() {
    if (tryLock(lockFile)) return becomeOwner();
    console.log('Another app process owns the database; using its socket');
    // Take over once that process has gone (a redeploy stops it shortly after this one starts).
    // Checked often, and requests are held (onUnavailable) while the socket is missing, so the
    // handover does not show visitors an error page.
    await new Promise((resolve) => {
      if (fs.existsSync(socketPath)) resolve();
      const timer = setInterval(() => {
        if (fs.existsSync(socketPath)) resolve();
        else onUnavailable();
        if (!tryLock(lockFile)) return;
        clearInterval(timer);
        onUnavailable();
        becomeOwner().then(
          () => {
            onAvailable();
            resolve();
          },
          (e) => {
            console.error('Database takeover failed', e);
            process.exit(1);
          },
        );
      }, 500);
    });
  }

  return { socketDir: runDir, open };
}
