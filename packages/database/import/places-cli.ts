/* eslint-disable no-console -- CLI script: progress output is intended. */
/**
 * Finds Google place IDs for imported clinics and hospitals, so their profiles can show Google
 * ratings and reviews live (see docs/google-reviews.md).
 *
 *   pnpm db:resolve-places -- [--dry-run] [--limit N] [--recheck-days N] [--include-claimed]
 *
 * Needs GOOGLE_MAPS_SERVER_KEY (a key restricted to the Places API). Only the place ID is
 * stored; Google's terms do not allow storing anything else from the Places API.
 * Refuses NODE_ENV=production unless IMPORT_ALLOW_PRODUCTION=yes (CLAUDE.md rule 8).
 */
import { config } from 'dotenv';
import path from 'node:path';
import { createPrismaClient } from '../src/client';
import { resolvePlaceIds } from './places';

config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

function parseArgs(argv: string[]) {
  const opts = {
    dryRun: false,
    limit: undefined as number | undefined,
    recheckDays: undefined as number | undefined,
    includeClaimed: false,
  };
  const num = (v: string | undefined, flag: string) => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) throw new Error(`${flag} needs a whole number`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--') continue;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--include-claimed') opts.includeClaimed = true;
    else if (a === '--limit') opts.limit = num(argv[++i], a);
    else if (a === '--recheck-days') opts.recheckDays = num(argv[++i], a);
    else throw new Error(`Unknown option ${a}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (process.env.NODE_ENV === 'production' && process.env.IMPORT_ALLOW_PRODUCTION !== 'yes') {
    throw new Error('Refusing to run against production (CLAUDE.md rule 8).');
  }
  const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY;
  if (!apiKey)
    throw new Error('Set GOOGLE_MAPS_SERVER_KEY in .env (a key restricted to the Places API).');
  const prisma = createPrismaClient();
  try {
    const report = await resolvePlaceIds(prisma, {
      ...opts,
      apiKey,
      delayMs: 100,
      log: (l) => console.log(l),
    });
    console.log(opts.dryRun ? '\nDry run, nothing saved:' : '\nDone:', report);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error((e as Error).message);
  process.exit(1);
});
