/* eslint-disable no-console -- CLI script: progress output is intended. */
/**
 * Bulk import of business listing exports into the directory.
 *
 *   pnpm db:import -- [--dry-run] [--hidden] [--force] [--collected-at YYYY-MM-DD]
 *                     [--report report.json] <file.csv|file.xlsx> ...
 *
 *   pnpm db:import -- --publish-imported     (make earlier hidden imports public)
 *
 * New records are PUBLIC by default (product-owner decision, 8 Dec 2026); --hidden keeps them
 * out of the public site for staff review.
 *
 * Only Google Maps CSV and Bing Maps XLSX listing exports are accepted; any other file
 * (contact lists, ad leads, patient lists) is refused by its columns and never read further.
 * Refuses to run against NODE_ENV=production unless IMPORT_ALLOW_PRODUCTION=yes is set
 * (CLAUDE.md rule 8: production needs written approval from the product owner).
 *
 * After records are published, search engines that support IndexNow are told about the new and
 * changed profile URLs when SITE_URL is set and IndexNow is on in admin (docs/seo.md).
 */
import { config } from 'dotenv';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createPrismaClient } from '../src/client';
import { pingIndexNow } from '../src/seo';
import { publishImported, runImport, type FileReport } from './load';

config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

function parseArgs(argv: string[]) {
  const files: string[] = [];
  const opts = {
    dryRun: false,
    publish: true,
    publishImported: false,
    force: false,
    collectedAt: undefined as Date | undefined,
    report: undefined as string | undefined,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--') continue;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--publish') opts.publish = true;
    else if (a === '--hidden') opts.publish = false;
    else if (a === '--publish-imported') opts.publishImported = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--collected-at') {
      const d = new Date(argv[++i] ?? '');
      if (Number.isNaN(d.getTime()))
        throw new Error('--collected-at needs a date, e.g. 2026-12-01');
      opts.collectedAt = d;
    } else if (a === '--report') opts.report = argv[++i];
    else if (a.startsWith('--')) throw new Error(`Unknown option ${a}`);
    else files.push(path.resolve(process.env.INIT_CWD ?? process.cwd(), a));
  }
  if (!files.length && !opts.publishImported)
    throw new Error('Give at least one .csv or .xlsx file to import.');
  return { files, ...opts };
}

function printSummary(reports: FileReport[]) {
  const total = {
    rows: 0,
    CREATED: 0,
    MATCHED_EXISTING: 0,
    UPDATED_EXISTING: 0,
    DUPLICATE_IN_BATCH: 0,
    SKIPPED: 0,
    ERROR: 0,
  };
  const reasons: Record<string, number> = {};
  const types: Record<string, number> = {};
  let individuals = 0;
  let dupes = 0;
  for (const r of reports) {
    total.rows += r.rows;
    for (const [k, v] of Object.entries(r.outcomes)) total[k as keyof typeof r.outcomes] += v;
    for (const [k, v] of Object.entries(r.skipReasons)) reasons[k] = (reasons[k] ?? 0) + v;
    for (const [k, v] of Object.entries(r.created.byType)) types[k] = (types[k] ?? 0) + v;
    individuals += r.looksLikeIndividual;
    dupes += r.duplicateCandidates;
  }
  console.log('\nTotal:', total);
  console.log('New institutions by type:', types);
  console.log('Skipped by reason:', reasons);
  console.log(`New records named like one doctor's practice (for staff to review): ${individuals}`);
  console.log(`Possible duplicates queued for staff review: ${dupes}`);
}

async function notifySearchEngines(prisma: ReturnType<typeof createPrismaClient>) {
  const result = await pingIndexNow(prisma, { siteUrl: process.env.SITE_URL });
  if (!result) console.log('IndexNow: skipped (SITE_URL not set or IndexNow switched off).');
  else if (result.error) console.log(`IndexNow: could not reach the endpoint (${result.error}).`);
  else
    console.log(
      `IndexNow: submitted ${result.submitted} URLs (HTTP ${result.statuses.join(', ') || '—'}).`,
    );
}

async function main() {
  if (process.env.NODE_ENV === 'production' && process.env.IMPORT_ALLOW_PRODUCTION !== 'yes') {
    throw new Error(
      'Refusing to import into production without IMPORT_ALLOW_PRODUCTION=yes (needs product-owner approval).',
    );
  }
  const args = parseArgs(process.argv.slice(2));
  const prisma = createPrismaClient();
  try {
    if (args.publishImported) {
      const n = await publishImported(prisma);
      console.log(`Published ${n} imported institutions that were hidden.`);
      if (n > 0) await notifySearchEngines(prisma);
      if (!args.files.length) return;
    }
    const reports = await runImport(prisma, {
      ...args,
      importedBy: process.env.USER ?? process.env.USERNAME,
      log: (m) => console.log(m),
    });
    printSummary(reports);
    if (args.report) {
      await writeFile(args.report, JSON.stringify(reports, null, 2));
      console.log(`Report written to ${args.report}`);
    }
    if (args.dryRun) console.log('\nDry run: nothing was written to the database.');
    else if (args.publish) await notifySearchEngines(prisma);
    else if (!args.publish)
      console.log(
        '\nNew records are HIDDEN. Publish them later with: pnpm db:import -- --publish-imported',
      );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
