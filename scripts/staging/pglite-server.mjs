/**
 * PGlite over a Unix socket, safe for several client connections.
 *
 * PGlite is one Postgres session. @electric-sql/pglite-socket queues client messages one at a
 * time and keeps a client in charge while a transaction is open, but it lets another client's
 * message in between an extended-protocol Parse/Bind/Execute and its Sync. node-postgres (and
 * so Prisma) runs queries in parallel on several connections, which then fails with errors
 * such as "bind message supplies 11 parameters, but prepared statement requires 1".
 *
 * This replaces the queue's scheduler so a client also keeps the session from its first
 * extended-protocol message until its Sync, and so a client that disconnects mid-exchange
 * cannot leave the session waiting for a Sync that never comes.
 */
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

// Extended-protocol messages that must be followed by Sync before another client may run.
const NEEDS_SYNC = new Set(['P', 'B', 'D', 'E', 'C', 'H', 'F'].map((c) => c.charCodeAt(0)));
const SYNC = 'S'.charCodeAt(0);
const QUERY = 'Q'.charCodeAt(0);
const SYNC_MESSAGE = new Uint8Array([SYNC, 0, 0, 0, 4]);

export async function startPgliteSocket(db, socketPath, { maxConnections = 20 } = {}) {
  const server = new PGLiteSocketServer({ db, path: socketPath, maxConnections });
  patchQueue(server.queryQueue, db);
  await server.start();
  return server;
}

function patchQueue(q, db) {
  if (!q || typeof q.processQueue !== 'function') {
    throw new Error('pglite-socket internals changed: re-check scripts/staging/pglite-server.mjs');
  }
  /** Handler that owns the session (open transaction or extended exchange without Sync). */
  let owner = null;
  let awaitingSync = false;

  q.processQueue = async function processQueue() {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;
    try {
      while (this.queue.length > 0) {
        const held = owner !== null && (awaitingSync || db.isInTransaction());
        if (!held) owner = null;
        const i = held ? this.queue.findIndex((x) => x.handlerId === owner) : 0;
        if (i === -1) break; // wait for the owner's next message
        const [query] = this.queue.splice(i, 1);
        const type = query.message[0];
        let size = 0;
        try {
          await db.runExclusive(() =>
            db.execProtocolRawStream(query.message, {
              onRawData: (data) => {
                size += data.length;
                query.onData(data);
              },
            }),
          );
        } catch (err) {
          query.reject(err);
          continue;
        }
        owner = query.handlerId;
        this.lastHandlerId = query.handlerId;
        if (NEEDS_SYNC.has(type)) awaitingSync = true;
        else if (type === SYNC || type === QUERY) awaitingSync = false;
        query.resolve(size);
      }
    } finally {
      this.processing = false;
    }
  };

  // A client that goes away while it owns the session: end its exchange and transaction.
  const clear = q.clearTransactionIfNeeded.bind(q);
  q.clearTransactionIfNeeded = async function (handlerId) {
    if (owner === handlerId) {
      if (awaitingSync) {
        await db.runExclusive(() => db.execProtocolRaw(SYNC_MESSAGE)).catch(() => {});
        awaitingSync = false;
      }
      if (db.isInTransaction()) await db.exec('ROLLBACK').catch(() => {});
      owner = null;
      this.lastHandlerId = null;
      await this.processQueue();
      return;
    }
    return clear(handlerId);
  };
}
