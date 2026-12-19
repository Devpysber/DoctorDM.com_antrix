import 'server-only';
import { createPrismaClient, type PrismaClient } from '@doctordm/database';

/**
 * Read-only directory access for public pages.
 * Interim: pages read public directory data directly. When the API directory module lands
 * these reads move behind /api/v1 without changing page components.
 *
 * The client is created on first use, so `next build` does not need a database.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * Errors that mean "the database connection went away", not "the query is wrong": the database
 * socket is missing for a moment, or a pooled connection was closed (the live site hands its
 * database from one app process to the next on redeploy). These reads are retried briefly
 * instead of showing the visitor an error page.
 */
export function isConnectionError(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  if (code === 'P1001' || code === 'P1017') return true;
  const message = e instanceof Error ? e.message : String(e);
  return /ENOENT|ECONNREFUSED|ECONNRESET|ConnectionClosed|closed the connection|Can't reach database/i.test(
    message,
  );
}

const RETRY_DELAYS_MS = [200, 500, 1000, 2000];

/** Runs `run`, retrying connection errors only. Safe here because this client only reads. */
export async function withConnectionRetry<T>(
  run: () => Promise<T>,
  delays: readonly number[] = RETRY_DELAYS_MS,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (e) {
      const delay = delays[attempt];
      if (delay === undefined || !isConnectionError(e)) throw e;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}

function client(): PrismaClient {
  globalForPrisma.prisma ??= createPrismaClient().$extends({
    query: {
      $allOperations: ({ args, query }) => withConnectionRetry(() => query(args)),
    },
    // The extended client has the same model API; the cast keeps PrismaClient as the public type.
  }) as unknown as PrismaClient;
  return globalForPrisma.prisma;
}

export const db = new Proxy({} as PrismaClient, {
  get: (_target, prop) => Reflect.get(client(), prop),
});
