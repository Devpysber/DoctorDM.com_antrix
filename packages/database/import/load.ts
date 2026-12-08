/**
 * Loads normalised listings into the directory as institutions.
 *
 * Rules (PRD 19.9, CLAUDE.md "never fabricate"):
 * - Only fields present in the source are written. Nothing is inferred beyond the state from a
 *   PIN code and the institution type from the search keyword.
 * - Every created or matched record gets a `record_sources` row naming the file's data source,
 *   the listing id and the collection date. Every source row, kept or not, gets an `import_rows`
 *   row with the raw values and the outcome, so any decision can be audited and reversed.
 * - Ratings, review counts, photos and scraped emails are never written to public tables.
 * - Records are created PUBLIC unless `publish` is false (CLI `--hidden`), in which case staff
 *   publish them later with `publishImported`.
 * - A claimed record is never edited by an import; it only gains a source link.
 * - Duplicates: exact listing id, then phone, website domain or name within the same PIN code.
 *   Near-identical names in the same PIN code are created but queued in
 *   `duplicate_candidates` for staff to merge or dismiss.
 */
import { slugify } from '@doctordm/validation';
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client';
import {
  nameKey,
  nameSimilarity,
  normalizeListing,
  normalizePhone,
  normalizeWebsite,
  type NormalizedListing,
} from './normalize';
import { detectFormat, readSource, type SourceFormat } from './readers';

export const DATA_SOURCES: Record<
  SourceFormat,
  { code: string; name: string; licenceNotes: string }
> = {
  'google-maps-csv': {
    code: 'GOOGLE_MAPS_LISTING_EXPORT',
    name: 'Google Maps business listing export (third-party extraction tool)',
    licenceNotes:
      'Business name, address, phone and website copied from public Google Maps listings by a ' +
      'third-party extraction tool. Ratings and reviews are not imported (PRD 17.6). Google Maps ' +
      'terms restrict copying of Maps content: legal review is needed before these records are ' +
      'made public; owners should confirm details through the claim flow.',
  },
  'bing-maps-xlsx': {
    code: 'BING_MAPS_LISTING_EXPORT',
    name: 'Bing Maps business listing export (Maps Leads Finder)',
    licenceNotes:
      'Business name, address, coordinates, phone and website from public Bing Maps listings, ' +
      'exported with a third-party tool. Ratings, photos and opening-hours text are not imported. ' +
      'Legal review of the source terms is needed before these records are made public.',
  },
};

export interface ImportOptions {
  files: string[];
  dryRun: boolean;
  publish: boolean;
  /** Re-import a file whose exact contents were already imported. */
  force: boolean;
  /** When the listings were collected. Defaults to each file's modification time. */
  collectedAt?: Date;
  importedBy?: string;
  log?: (msg: string) => void;
}

type Outcome = 'CREATED' | 'MATCHED_EXISTING' | 'DUPLICATE_IN_BATCH' | 'SKIPPED' | 'ERROR';

export interface FileReport {
  file: string;
  format: SourceFormat;
  rows: number;
  outcomes: Record<Outcome, number>;
  skipReasons: Record<string, number>;
  created: { hospitals: number; clinics: number; byType: Record<string, number> };
  looksLikeIndividual: number;
  duplicateCandidates: number;
  alreadyImported?: boolean;
}

interface Known {
  institutionId: string;
  postalCode: string;
  nameKey: string;
  createdInBatch?: string;
  isClaimed: boolean;
}

/** In-memory index of existing non-sample institutions for exact matching. */
class MatchIndex {
  byRef = new Map<string, Known>();
  byPhone = new Map<string, Known>();
  byDomain = new Map<string, Known>();
  byName = new Map<string, Known>();
  byPostal = new Map<string, Known[]>();

  add(k: Known, keys: { ref?: string | null; phone?: string | null; domain?: string | null }) {
    if (keys.ref) this.byRef.set(keys.ref, k);
    if (keys.phone) this.byPhone.set(`${keys.phone}|${k.postalCode}`, k);
    if (keys.domain) this.byDomain.set(`${keys.domain}|${k.postalCode}`, k);
    this.byName.set(`${k.nameKey}|${k.postalCode}`, k);
    const list = this.byPostal.get(k.postalCode) ?? [];
    if (!list.includes(k)) list.push(k);
    this.byPostal.set(k.postalCode, list);
  }

  find(l: NormalizedListing): { known: Known; via: string } | null {
    const pc = l.postalCode;
    const hit =
      (l.externalRef &&
        this.byRef.get(l.externalRef) && {
          k: this.byRef.get(l.externalRef)!,
          via: 'listing-id',
        }) ||
      (l.keys.phone &&
        this.byPhone.get(`${l.keys.phone}|${pc}`) && {
          k: this.byPhone.get(`${l.keys.phone}|${pc}`)!,
          via: 'phone+pin',
        }) ||
      (l.keys.domain &&
        this.byDomain.get(`${l.keys.domain}|${pc}`) && {
          k: this.byDomain.get(`${l.keys.domain}|${pc}`)!,
          via: 'website+pin',
        }) ||
      (this.byName.get(`${l.keys.name}|${pc}`) && {
        k: this.byName.get(`${l.keys.name}|${pc}`)!,
        via: 'name+pin',
      }) ||
      null;
    return hit ? { known: hit.k, via: hit.via } : null;
  }

  similar(l: NormalizedListing, exclude: string): { known: Known; score: number }[] {
    return (this.byPostal.get(l.postalCode) ?? [])
      .filter((k) => k.institutionId !== exclude)
      .map((k) => ({ known: k, score: nameSimilarity(l.keys.name, k.nameKey) }))
      .filter((x) => x.score >= 0.6);
  }
}

async function buildIndex(prisma: PrismaClient): Promise<MatchIndex> {
  const index = new MatchIndex();
  const rows = await prisma.institution.findMany({
    where: { isSample: false, deletedAt: null, recordStatus: 'ACTIVE' },
    select: {
      id: true,
      name: true,
      website: true,
      isClaimed: true,
      branches: {
        where: { isMain: true, deletedAt: null },
        select: { phone: true, address: { select: { postalCode: true } } },
      },
      recordSources: { select: { sourceReference: true } },
    },
  });
  for (const r of rows) {
    const main = r.branches[0];
    const postalCode = main?.address?.postalCode;
    if (!postalCode) continue;
    const known: Known = {
      institutionId: r.id,
      postalCode,
      nameKey: nameKey(r.name),
      isClaimed: r.isClaimed,
    };
    index.add(known, {
      phone: normalizePhone(main.phone ?? undefined),
      domain: normalizeWebsite(r.website ?? undefined)?.domain,
    });
    for (const s of r.recordSources)
      if (s.sourceReference) index.byRef.set(s.sourceReference, known);
  }
  return index;
}

/** Lazily created states and cities, keyed by code / slug. */
class Places {
  private states = new Map<string, string>();
  private cities = new Map<string, string>();
  constructor(
    private prisma: PrismaClient,
    private countryId: string,
  ) {}

  static async load(prisma: PrismaClient) {
    const country = await prisma.country.upsert({
      where: { isoCode: 'IN' },
      update: {},
      create: { isoCode: 'IN', name: 'India' },
    });
    return new Places(prisma, country.id);
  }

  get country() {
    return this.countryId;
  }

  async state(tx: Prisma.TransactionClient, code: string, name: string) {
    const hit = this.states.get(code);
    if (hit) return hit;
    const row = await tx.state.upsert({
      where: { countryId_code: { countryId: this.countryId, code } },
      update: {},
      create: { countryId: this.countryId, code, name, slug: slugify(name) },
    });
    this.states.set(code, row.id);
    return row.id;
  }

  /** City slugs are global; a same-named city in another state gets "-<state>" appended. */
  async city(tx: Prisma.TransactionClient, l: NormalizedListing, stateId: string) {
    const key = `${l.stateCode}|${l.citySlug}`;
    const hit = this.cities.get(key);
    if (hit) return hit;
    let row = await tx.city.findFirst({
      where: {
        stateId,
        OR: [{ slug: l.citySlug }, { name: { equals: l.cityName, mode: 'insensitive' } }],
      },
    });
    if (!row) {
      const taken = await tx.city.findUnique({ where: { slug: l.citySlug } });
      const slug = taken ? `${l.citySlug}-${slugify(l.stateName)}` : l.citySlug;
      row = await tx.city.create({ data: { stateId, name: l.cityName, slug } });
    }
    this.cities.set(key, row.id);
    return row.id;
  }
}

async function uniqueSlug(tx: Prisma.TransactionClient, base: string): Promise<string> {
  const root = base.slice(0, 80).replace(/-+$/, '') || 'institution';
  for (let n = 1; ; n++) {
    const slug = n === 1 ? root : `${root}-${n}`;
    const [inst, redirect] = await Promise.all([
      tx.institution.findUnique({ where: { slug }, select: { id: true } }),
      tx.slugRedirect.findFirst({ where: { oldSlug: slug }, select: { id: true } }),
    ]);
    if (!inst && !redirect) return slug;
  }
}

function emptyReport(file: string, format: SourceFormat, rows: number): FileReport {
  return {
    file,
    format,
    rows,
    outcomes: { CREATED: 0, MATCHED_EXISTING: 0, DUPLICATE_IN_BATCH: 0, SKIPPED: 0, ERROR: 0 },
    skipReasons: {},
    created: { hospitals: 0, clinics: 0, byType: {} },
    looksLikeIndividual: 0,
    duplicateCandidates: 0,
  };
}

export async function runImport(prisma: PrismaClient, opts: ImportOptions): Promise<FileReport[]> {
  const log = opts.log ?? (() => {});
  const index = await buildIndex(prisma);
  const places = await Places.load(prisma);
  const reports: FileReport[] = [];
  const pendingPairs = new Set<string>();

  for (const file of opts.files) {
    const format = detectFormat(file);
    const bytes = await readFile(file);
    const sha = createHash('sha256').update(bytes).digest('hex');
    const rows = await readSource(file, format);
    const report = emptyReport(path.basename(file), format, rows.length);
    reports.push(report);

    const src = DATA_SOURCES[format];
    const previous = await prisma.importBatch.findFirst({
      where: { fileSha256: sha, dryRun: false, finishedAt: { not: null } },
    });
    if (previous && !opts.force) {
      report.alreadyImported = true;
      log(
        `${report.file}: already imported on ${previous.startedAt.toISOString()} — skipped (use --force to re-run)`,
      );
      continue;
    }

    const collectedAt = opts.collectedAt ?? (await stat(file)).mtime;
    const dataSource = opts.dryRun
      ? null
      : await prisma.dataSource.upsert({
          where: { code: src.code },
          update: { licenceNotes: src.licenceNotes },
          create: {
            code: src.code,
            name: src.name,
            kind: 'PUBLIC_WEB',
            licenceNotes: src.licenceNotes,
          },
        });
    const batch = dataSource
      ? await prisma.importBatch.create({
          data: {
            dataSourceId: dataSource.id,
            fileName: report.file,
            fileSha256: sha,
            rowCount: rows.length,
            importedBy: opts.importedBy,
          },
        })
      : null;

    for (const row of rows) {
      const result = normalizeListing(row.listing);
      let outcome: Outcome;
      let skipReason: string | undefined;
      let institutionId: string | undefined;
      let normalized: NormalizedListing | undefined;

      try {
        if (!result.ok) {
          outcome = 'SKIPPED';
          skipReason = result.reason;
        } else {
          normalized = result.listing;
          const l = normalized;
          const match = index.find(l);
          if (match) {
            institutionId = match.known.institutionId;
            outcome =
              match.known.createdInBatch === (batch?.id ?? 'dry')
                ? 'DUPLICATE_IN_BATCH'
                : 'MATCHED_EXISTING';
            skipReason = `matched by ${match.via}`;
            if (!opts.dryRun && dataSource) {
              await linkExisting(
                prisma,
                institutionId,
                match.known.isClaimed,
                l,
                dataSource.id,
                collectedAt,
              );
            }
            index.add(match.known, {
              ref: l.externalRef,
              phone: l.keys.phone,
              domain: l.keys.domain,
            });
          } else {
            outcome = 'CREATED';
            institutionId = opts.dryRun
              ? `dry:${report.file}:${row.rowNumber}`
              : await createInstitution(
                  prisma,
                  places,
                  l,
                  dataSource!.id,
                  collectedAt,
                  opts.publish,
                );
            report.created.byType[l.type] = (report.created.byType[l.type] ?? 0) + 1;
            if (l.type === 'HOSPITAL') report.created.hospitals++;
            else report.created.clinics++;
            if (l.looksLikeIndividual) report.looksLikeIndividual++;

            const known: Known = {
              institutionId,
              postalCode: l.postalCode,
              nameKey: l.keys.name,
              createdInBatch: batch?.id ?? 'dry',
              isClaimed: false,
            };
            for (const s of index.similar(l, institutionId)) {
              const [left, right] = [institutionId, s.known.institutionId].sort();
              const pair = `${left}|${right}`;
              if (pendingPairs.has(pair)) continue;
              pendingPairs.add(pair);
              report.duplicateCandidates++;
              if (!opts.dryRun) {
                await prisma.duplicateCandidate.upsert({
                  where: {
                    leftInstitutionId_rightInstitutionId: {
                      leftInstitutionId: left!,
                      rightInstitutionId: right!,
                    },
                  },
                  update: {},
                  create: {
                    entityType: 'INSTITUTION',
                    leftInstitutionId: left!,
                    rightInstitutionId: right!,
                    score: s.score.toFixed(4),
                    features: {
                      reason: 'similar name, same PIN code',
                      postalCode: l.postalCode,
                      source: report.file,
                    },
                  },
                });
              }
            }
            index.add(known, { ref: l.externalRef, phone: l.keys.phone, domain: l.keys.domain });
          }
        }
      } catch (err) {
        outcome = 'ERROR';
        skipReason = err instanceof Error ? err.message.slice(0, 500) : String(err);
        institutionId = undefined;
      }

      report.outcomes[outcome]++;
      if (outcome === 'SKIPPED' && skipReason)
        report.skipReasons[skipReason] = (report.skipReasons[skipReason] ?? 0) + 1;
      if (outcome === 'ERROR') log(`${report.file} row ${row.rowNumber}: ${skipReason}`);

      if (batch) {
        await prisma.importRow.create({
          data: {
            batchId: batch.id,
            rowNumber: row.rowNumber,
            raw: row.raw as Prisma.InputJsonValue,
            normalized: normalized ? (normalized as unknown as Prisma.InputJsonValue) : undefined,
            externalRef: normalized?.externalRef ?? row.listing.externalRef ?? null,
            outcome,
            skipReason,
            institutionId:
              institutionId && !institutionId.startsWith('dry:') ? institutionId : null,
          },
        });
      }
    }

    if (batch) {
      await prisma.importBatch.update({
        where: { id: batch.id },
        data: { finishedAt: new Date(), stats: report as unknown as Prisma.InputJsonValue },
      });
    }
    log(
      `${report.file}: ${rows.length} rows → ${report.outcomes.CREATED} new, ${report.outcomes.MATCHED_EXISTING} matched, ` +
        `${report.outcomes.DUPLICATE_IN_BATCH} repeats, ${report.outcomes.SKIPPED} skipped, ${report.outcomes.ERROR} errors`,
    );
  }
  return reports;
}

async function createInstitution(
  prisma: PrismaClient,
  places: Places,
  l: NormalizedListing,
  dataSourceId: string,
  collectedAt: Date,
  publish: boolean,
): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const stateId = await places.state(tx, l.stateCode, l.stateName);
    const cityId = await places.city(tx, l, stateId);
    const slug = await uniqueSlug(tx, slugify(`${l.name} ${l.cityName}`));
    const address = await tx.address.create({
      data: {
        line1: l.addressLine,
        cityId,
        stateId,
        countryId: places.country,
        postalCode: l.postalCode,
        latitude: l.latitude,
        longitude: l.longitude,
      },
    });
    const inst = await tx.institution.create({
      data: {
        slug,
        name: l.name,
        type: l.type,
        website: l.website,
        visibility: publish ? 'PUBLIC' : 'HIDDEN',
        recordSources: { create: { dataSourceId, sourceReference: l.externalRef, collectedAt } },
        branches: {
          create: {
            name: l.cityName,
            slug: slugify(l.cityName) || 'main',
            isMain: true,
            addressId: address.id,
            phone: l.phone,
            website: l.website,
          },
        },
      },
    });
    return inst.id;
  });
}

/** Adds the source link and fills only empty fields; claimed records are never edited. */
async function linkExisting(
  prisma: PrismaClient,
  institutionId: string,
  isClaimed: boolean,
  l: NormalizedListing,
  dataSourceId: string,
  collectedAt: Date,
) {
  await prisma.$transaction(async (tx) => {
    const exists = await tx.recordSource.findFirst({
      where: { institutionId, dataSourceId, sourceReference: l.externalRef },
      select: { id: true },
    });
    if (!exists) {
      await tx.recordSource.create({
        data: { institutionId, dataSourceId, sourceReference: l.externalRef, collectedAt },
      });
    }
    if (isClaimed) return;
    const inst = await tx.institution.findUniqueOrThrow({
      where: { id: institutionId },
      select: {
        website: true,
        branches: {
          where: { isMain: true, deletedAt: null },
          select: { id: true, phone: true, website: true, address: true },
        },
      },
    });
    if (!inst.website && l.website)
      await tx.institution.update({ where: { id: institutionId }, data: { website: l.website } });
    const main = inst.branches[0];
    if (!main) return;
    const branchPatch: Prisma.InstitutionBranchUpdateInput = {};
    if (!main.phone && l.phone) branchPatch.phone = l.phone;
    if (!main.website && l.website) branchPatch.website = l.website;
    if (Object.keys(branchPatch).length)
      await tx.institutionBranch.update({ where: { id: main.id }, data: branchPatch });
    if (main.address && main.address.latitude == null && l.latitude != null) {
      await tx.address.update({
        where: { id: main.address.id },
        data: { latitude: l.latitude, longitude: l.longitude },
      });
    }
  });
}

/**
 * Makes every hidden institution that an import created public. Records hidden for any other
 * reason (not created by an import, merged, deleted or sample) are left alone.
 */
export async function publishImported(prisma: PrismaClient): Promise<number> {
  const { count } = await prisma.institution.updateMany({
    where: {
      visibility: 'HIDDEN',
      isSample: false,
      deletedAt: null,
      recordStatus: 'ACTIVE',
      importRows: { some: { outcome: 'CREATED', batch: { dryRun: false } } },
    },
    data: { visibility: 'PUBLIC' },
  });
  return count;
}
