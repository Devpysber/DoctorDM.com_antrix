/* eslint-disable no-console -- process entry point */
/**
 * DoctorDM staging preview entry point. NOT for production.
 *
 * Shared hosting has no PostgreSQL and runs one Node.js process per site, so this:
 * 1. starts an in-process PGlite (WASM Postgres with PostGIS and pg_trgm) on a private Unix
 *    socket: persistent on disk when DDM_DATA_DIR is set (real listings), otherwise in memory
 *    from the sample-data snapshot built by seed-snapshot.mjs;
 * 2. starts the NestJS API in the same process without a port, and routes /api/* to it;
 * 3. starts the Next.js standalone server for everything else.
 * Without DDM_DATA_DIR every restart goes back to the sample snapshot.
 *
 * Optional environment (set on the host, never committed):
 *   DDM_DATA_DIR  absolute path OUTSIDE the deployed app (redeploys replace the app folder) for
 *     the persistent database, its backups and uploaded claim documents. On first start an
 *     empty data directory is created from $DDM_DATA_DIR/initial.tar.gz when present
 *     (build-listings-data.mjs). Pending migrations are applied at every start.
 *   SITE_URL  public origin, e.g. https://doctordm.com: canonical tags, sitemap, IndexNow, and
 *     (as WEB_ORIGIN, unless set) email links and the same-origin check on forms.
 *   DDM_ALLOW_INDEXING=true  let search engines in (robots.txt, sitemap, no noindex, no preview
 *     banner). Needed at build time too, so rebuild after changing it.
 *   STAGING_STAFF_EMAIL / STAGING_STAFF_PASSWORD  create a verification staff account at start,
 *     and protect /__staging/outbox/ (recent emails and whether they were delivered) with HTTP
 *     Basic auth.
 *   SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASSWORD / MAIL_FROM / MAIL_REPLY_TO  send real
 *     email (see apps/api env.ts). Without SMTP_HOST, email only reaches the outbox page.
 */
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { postgis } from '@electric-sql/pglite-postgis';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startPgliteSocket } from './pglite-server.mjs';

// server.mjs is copied into the bundle next to the standalone apps/web/server.js and api/.
const appRoot = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.join(appRoot, 'api');

// ── 1. Database ─────────────────────────────────────────────────────────────────────
// With DDM_DATA_DIR set, the database lives on disk there and survives restarts and
// redeploys (see persistent-db.mjs). Without it, an in-memory copy of the sample snapshot.
const dataRoot = process.env.DDM_DATA_DIR?.trim();
const persistent = dataRoot ? await import('./persistent-db.mjs') : null;
// No database and no initial data found yet: run on the sample snapshot rather than create an
// empty database (set DDM_ALLOW_EMPTY_DB=yes to start empty on purpose). The app restarts
// itself within a minute of the upload appearing.
const awaitingUpload =
  dataRoot &&
  process.env.DDM_ALLOW_EMPTY_DB !== 'yes' &&
  !process.env.DDM_INITIAL_DATA_URL &&
  !fs.existsSync(path.join(dataRoot, 'pgdata/PG_VERSION')) &&
  !persistent.findInitialData(dataRoot);
if (awaitingUpload) {
  const list = (d) => (fs.existsSync(d) ? fs.readdirSync(d).join(', ') : '(missing)');
  console.warn(
    `No initial data found: serving the sample snapshot. ${dataRoot}: ${list(dataRoot)}; ` +
      `${path.dirname(dataRoot)}: ${list(path.dirname(dataRoot))}`,
  );
}
// ── Readiness gate ─────────────────────────────────────────────────────────────────
// The host starts this process on the first request after it was idle, and Next.js listens
// before the database is open. Pages read the database directly, so a request that arrived in
// that window used to fail with HTTP 500 ("This page couldn't load") and work on reload. Page
// requests now wait for the database (and /api/* for the API) instead; only if that takes too
// long do they get a short "starting up" page that retries by itself.
const READY_TIMEOUT_MS = Number(process.env.DDM_READY_TIMEOUT_MS) || 45_000;
function createGate() {
  let open = false;
  let release;
  let pending = new Promise((r) => (release = r));
  return {
    get isOpen() {
      return open;
    },
    open() {
      if (open) return;
      open = true;
      release();
    },
    close() {
      if (!open) return;
      open = false;
      pending = new Promise((r) => (release = r));
    },
    /** Resolves true once open, false after the timeout. */
    wait(ms = READY_TIMEOUT_MS) {
      if (open) return Promise.resolve(true);
      return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(false), ms);
        timer.unref();
        pending.then(() => {
          clearTimeout(timer);
          resolve(true);
        });
      });
    },
  };
}
const dbGate = createGate();
const apiGate = createGate();

let socketDir;
let openDatabase;
if (dataRoot && !awaitingUpload) {
  const opened = persistent.preparePersistentDatabase({
    dataRoot,
    migrationsDir: path.join(appRoot, 'migrations'),
    // While another copy of the app hands the database over (redeploys), hold requests.
    onUnavailable: () => dbGate.close(),
    onAvailable: () => dbGate.open(),
  });
  socketDir = opened.socketDir;
  openDatabase = opened.open;
  process.env.PRIVATE_STORAGE_DIR ??= path.join(dataRoot, 'storage/private');
} else {
  // A private Unix socket (mode 0700 directory), not a TCP port: on shared hosting
  // 127.0.0.1 ports are shared with other accounts on the same server.
  socketDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ddm-pg-'));
  process.on('exit', () => fs.rmSync(socketDir, { recursive: true, force: true }));
  openDatabase = async () => {
    const snapshot = fs.readFileSync(path.join(appRoot, 'data/doctordm-sample.tar.gz'));
    const db = await PGlite.create({
      loadDataDir: new Blob([snapshot]),
      extensions: { postgis, pg_trgm },
    });
    await startPgliteSocket(db, path.join(socketDir, '.s.PGSQL.5432'));
    console.log('Preview database ready (sample snapshot, in memory)');
  };
}
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));

process.env.DATABASE_URL = `postgresql://postgres:postgres@localhost/postgres?host=${socketDir}`;
process.env.NODE_ENV = 'production';
// Search engines stay out unless the host sets DDM_ALLOW_INDEXING=true (the live site). The build
// reads the same variable (build-preview.sh), because Next.js bakes NEXT_PUBLIC_* in at build time.
process.env.NEXT_PUBLIC_ALLOW_INDEXING =
  process.env.DDM_ALLOW_INDEXING === 'true' ? 'true' : 'false';
// Links in emails and the same-origin check on forms follow the public site address.
if (process.env.SITE_URL) process.env.WEB_ORIGIN ??= process.env.SITE_URL.replace(/\/+$/, '');
console.log(
  `Site ${process.env.SITE_URL ?? '(SITE_URL not set)'}, indexing ${process.env.NEXT_PUBLIC_ALLOW_INDEXING}, data directory ${dataRoot ?? '(none)'}`,
);
process.env.PORT ??= '3000';
process.env.HOSTNAME = process.env.PREVIEW_HOSTNAME ?? '0.0.0.0';

// ── 2. API ──────────────────────────────────────────────────────────────────────────
let apiHandler = null;
let apiFailed = false;
let outbox = null;

// Booted after Next.js is listening: the host expects listen() within a few seconds.
async function startApi() {
  if (!fs.existsSync(path.join(apiRoot, 'dist/app.module.js'))) return;
  const apiRequire = createRequire(path.join(apiRoot, 'package.json'));
  process.env.SWAGGER_ENABLED ??= 'true';
  process.env.PRIVATE_STORAGE_DIR ??= path.join(appRoot, 'storage/private');
  apiRequire('reflect-metadata');
  const { NestFactory } = apiRequire('@nestjs/core');
  const { AppModule } = apiRequire('./dist/app.module.js');
  const { configureApp, mountSwagger } = apiRequire('./dist/bootstrap.js');
  const { loadEnv } = apiRequire('./dist/common/config/env.js');
  const { MailService } = apiRequire('./dist/mail/mail.service.js');
  const { PrismaService } = apiRequire('./dist/prisma/prisma.service.js');

  const env = loadEnv();
  const nest = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log'],
    // Raw request bodies for the WhatsApp webhook signature check.
    rawBody: true,
  });
  configureApp(nest, env);
  if (env.SWAGGER_ENABLED) mountSwagger(nest);
  await nest.init();

  // Keep recent emails for the outbox page; log each one (without its text).
  const mail = nest.get(MailService);
  outbox = mail.outbox;
  const send = mail.send.bind(mail);
  mail.send = async (m) => {
    await send(m);
    const last = outbox[outbox.length - 1];
    console.log(
      `[staging mail] to=${m.to} subject="${m.subject}" ${last?.delivery ?? 'not sent (no SMTP)'}`,
    );
  };

  await ensureStaffAccount(nest.get(PrismaService).db, apiRequire);
  apiHandler = nest.getHttpAdapter().getInstance();
  console.log('API ready under /api/v1 (docs at /api/docs)');
}

/**
 * Staging test logins, each from a pair of host environment variables (never from Git):
 * STAGING_STAFF_* is a verification executive, STAGING_ADMIN_* a super administrator, and
 * STAGING_DOCTOR_* / STAGING_CLINIC_* are plain logins with no record access: they get access to
 * a listing only through a claim that staff approve, as on the live site.
 */
const STAGING_ACCOUNTS = [
  { env: 'STAFF', name: 'Staging Reviewer', role: 'VERIFICATION_EXECUTIVE' },
  { env: 'ADMIN', name: 'Staging Administrator', role: 'SUPER_ADMINISTRATOR' },
  { env: 'DOCTOR', name: 'Staging Doctor', role: null },
  { env: 'CLINIC', name: 'Staging Clinic Manager', role: null },
];

async function ensureStaffAccount(prisma, apiRequire) {
  const argon2 = apiRequire('argon2');
  for (const account of STAGING_ACCOUNTS) {
    const email = process.env[`STAGING_${account.env}_EMAIL`]?.trim().toLowerCase();
    const password = process.env[`STAGING_${account.env}_PASSWORD`];
    if (!email || !password) continue;
    const role = account.role
      ? await prisma.role.findUnique({ where: { code: account.role } })
      : null;
    if (account.role && !role) throw new Error(`Role ${account.role} missing from the snapshot`);
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        fullName: `[SAMPLE] ${account.name}`,
        emailVerifiedAt: new Date(),
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      },
    });
    if (role) {
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        update: {},
        create: { userId: user.id, roleId: role.id },
      });
    }
    console.log(`Staging ${account.env.toLowerCase()} account ready`);
  }
}

// ── Staging outbox: the emails the app would have sent (verification codes etc.) ─────
function sameSecret(a, b) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function outboxHandler(req, res) {
  const email = process.env.STAGING_STAFF_EMAIL?.trim().toLowerCase();
  const password = process.env.STAGING_STAFF_PASSWORD;
  if (!email || !password || !outbox) {
    res.writeHead(404).end();
    return;
  }
  const header = req.headers.authorization ?? '';
  const given = header.startsWith('Basic ')
    ? Buffer.from(header.slice(6), 'base64').toString()
    : '';
  if (!sameSecret(given, `${email}:${password}`)) {
    res
      .writeHead(401, { 'WWW-Authenticate': 'Basic realm="DoctorDM staging outbox"' })
      .end('Sign in with the staging staff account.');
    return;
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const items = [...outbox]
    .reverse()
    .map(
      (m) =>
        `<article><h2>${esc(m.subject)}</h2><p>To: ${esc(m.to)} · ${esc(m.delivery ?? 'not sent (no SMTP)')}</p><pre>${esc(m.text)}</pre></article>`,
    )
    .join('');
  res
    .writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    })
    .end(
      `<!doctype html><meta name="robots" content="noindex"><title>Staging outbox</title>` +
        `<style>body{font:15px system-ui;max-width:720px;margin:2rem auto;padding:0 1rem}article{border:1px solid #ddd;border-radius:8px;padding:1rem;margin:1rem 0}pre{white-space:pre-wrap}</style>` +
        `<h1>Outbox</h1><p>The last ${outbox.length} emails the app sent or would have sent, newest first. Delivered emails do not keep their text. The list is lost on restart.</p>` +
        (items || '<p>Nothing yet.</p>'),
    );
}

function apiUnavailable(res, message) {
  if (res.headersSent) return;
  res
    .writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '5' })
    .end(JSON.stringify({ statusCode: 503, error: 'Service Unavailable', message }));
}

/** Shown only if the database is still not ready after READY_TIMEOUT_MS. Retries itself. */
function startingUp(res) {
  if (res.headersSent) return;
  res
    .writeHead(503, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': '5',
    })
    .end(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<meta http-equiv="refresh" content="5"><title>DoctorDM</title>' +
        '<style>body{font:16px system-ui;display:grid;place-items:center;min-height:90vh;margin:0;color:#0f2b46;text-align:center}</style>' +
        '<div><h1>DoctorDM is starting up</h1><p>This page will load in a few seconds.</p></div>',
    );
}

// ── 3. Web: route /api/* and the outbox before Next.js sees the request ────────────────
const createServer = http.createServer;
http.createServer = function (...args) {
  const i = args.findIndex((a) => typeof a === 'function');
  if (i >= 0) {
    const next = args[i];
    args[i] = (req, res) => {
      const url = req.url ?? '/';
      if (url.startsWith('/api/')) {
        if (apiHandler) return apiHandler(req, res);
        if (apiFailed) return apiUnavailable(res, 'The API failed to start.');
        apiGate.wait().then((ok) => {
          if (ok && apiHandler) apiHandler(req, res);
          else apiUnavailable(res, 'The API is starting. Try again in a few seconds.');
        });
        return;
      }
      if (url.startsWith('/__staging/outbox')) return outboxHandler(req, res);
      // Built files and health checks never touch the database.
      if (dbGate.isOpen || url.startsWith('/_next/static/') || url === '/favicon.ico') {
        return next(req, res);
      }
      dbGate.wait().then((ok) => (ok ? next(req, res) : startingUp(res)));
      return;
    };
  }
  http.createServer = createServer;
  return createServer.apply(this, args);
};

// Next.js listens first (the host expects that within a few seconds); the database and API
// follow. DATABASE_URL already points at the socket, and Prisma connects on first query.
await import(pathToFileURL(path.join(appRoot, 'apps/web/server.js')).href);
const startedAt = Date.now();
await openDatabase();
dbGate.open();
console.log(`Accepting page requests (database opened in ${Date.now() - startedAt} ms)`);
if (awaitingUpload) persistent.exitWhenInitialDataArrives(dataRoot);
startApi()
  .then(() => apiGate.open())
  .catch((err) => {
    apiFailed = true;
    apiGate.open();
    console.error('API failed to start', err);
  });
