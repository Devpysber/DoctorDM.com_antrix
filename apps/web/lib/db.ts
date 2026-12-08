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

function client(): PrismaClient {
  globalForPrisma.prisma ??= createPrismaClient();
  return globalForPrisma.prisma;
}

export const db = new Proxy({} as PrismaClient, {
  get: (_target, prop) => Reflect.get(client(), prop),
});
