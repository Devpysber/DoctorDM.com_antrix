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
import { normalizeRegistrationNumber, slugify } from '@doctordm/validation';
import { createHash, randomUUID } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import type { Prisma, PrismaClient } from '../src/generated/prisma/client';
import type { MappedRecord, RawDoctor } from './mapping';
import {
  nameKey,
  nameSimilarity,
  normalizeDoctor,
  normalizeListing,
  normalizePhone,
  normalizeWebsite,
  type NormalizedListing,
  type RawListing,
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

/** Data sources for staff uploads through the admin wizard (kind ADMIN_ENTRY). */
export const ADMIN_DATA_SOURCES = {
  upload: {
    code: 'ADMIN_LISTING_UPLOAD',
    name: 'Listing file uploaded by DoctorDM staff (admin import wizard)',
    licenceNotes:
      'Files uploaded by staff through the admin import wizard. Each import batch records where ' +
      'the staff member says the data came from (source note). Ratings, reviews, photos and ' +
      'emails are never imported.',
  },
  sheet: {
    code: 'ADMIN_GOOGLE_SHEET',
    name: 'Google Sheet linked by DoctorDM staff (admin import wizard)',
    licenceNotes:
      'Rows read from a Google Sheet that staff linked in the admin import wizard. Ratings, ' +
      'reviews, photos and emails are never imported.',
  },
} as const;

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

export type Outcome =
  'CREATED' | 'MATCHED_EXISTING' | 'UPDATED_EXISTING' | 'DUPLICATE_IN_BATCH' | 'SKIPPED' | 'ERROR';

export interface FileReport {
  file: string;
  format: SourceFormat | 'mapped';
  rows: number;
  outcomes: Record<Outcome, number>;
  skipReasons: Record<string, number>;
  created: { hospitals: number; clinics: number; doctors: number; byType: Record<string, number> };
  looksLikeIndividual: number;
  duplicateCandidates: number;
  alreadyImported?: boolean;
}

interface Known {
  institutionId: string;
  postalCode: string;
  nameKey: string;
  name: string;
  createdInBatch?: string;
  /** Claimed, being claimed or owner-managed: an import never edits it. */
  isProtected: boolean;
}

interface KnownDoctor {
  professionalId: string;
  name: string;
  createdInBatch?: string;
  isProtected: boolean;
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
    const tries: [Known | undefined, string][] = [
      [l.externalRef ? this.byRef.get(l.externalRef) : undefined, 'listing-id'],
      [l.keys.phone ? this.byPhone.get(`${l.keys.phone}|${pc}`) : undefined, 'phone+pin'],
      [l.keys.domain ? this.byDomain.get(`${l.keys.domain}|${pc}`) : undefined, 'website+pin'],
      [this.byName.get(`${l.keys.name}|${pc}`), 'name+pin'],
    ];
    for (const [k, via] of tries) if (k) return { known: k, via };
    return null;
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
      verificationLabel: true,
      _count: { select: { accountUsers: true } },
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
      name: r.name,
      isProtected:
        r.isClaimed || r.verificationLabel !== 'PROFILE_UNCLAIMED' || r._count.accountUsers > 0,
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

async function uniqueSlug(
  tx: Prisma.TransactionClient,
  base: string,
  entity: 'INSTITUTION' | 'PROFESSIONAL' = 'INSTITUTION',
): Promise<string> {
  const root = base.slice(0, 80).replace(/-+$/, '') || entity.toLowerCase();
  for (let n = 1; ; n++) {
    const slug = n === 1 ? root : `${root}-${n}`;
    const [row, redirect] = await Promise.all([
      entity === 'INSTITUTION'
        ? tx.institution.findUnique({ where: { slug }, select: { id: true } })
        : tx.professional.findUnique({ where: { slug }, select: { id: true } }),
      tx.slugRedirect.findFirst({
        where: { oldSlug: slug, entityType: entity },
        select: { id: true },
      }),
    ]);
    if (!row && !redirect) return slug;
  }
}

export function emptyReport(file: string, format: FileReport['format'], rows: number): FileReport {
  return {
    file,
    format,
    rows,
    outcomes: {
      CREATED: 0,
      MATCHED_EXISTING: 0,
      UPDATED_EXISTING: 0,
      DUPLICATE_IN_BATCH: 0,
      SKIPPED: 0,
      ERROR: 0,
    },
    skipReasons: {},
    created: { hospitals: 0, clinics: 0, doctors: 0, byType: {} },
    looksLikeIndividual: 0,
    duplicateCandidates: 0,
  };
}

export interface EngineOptions {
  dryRun: boolean;
  publish: boolean;
  /** Replace an unclaimed record's values with the row's non-empty values. */
  updateExisting: boolean;
  collectedAt: Date;
  dataSourceId: string | null;
  /** Cities left out of this import, as "<state code>|<city slug>". */
  excludedCities?: ReadonlySet<string>;
  /** Label written to duplicate candidates (file name). */
  sourceLabel: string;
}

export interface RowResult {
  kind: 'institution' | 'doctor';
  outcome: Outcome;
  skipReason?: string;
  normalized?: Record<string, unknown>;
  institutionId?: string;
  professionalId?: string;
  previous?: Record<string, unknown>;
  /** What the row matched, for the duplicates step and history. */
  match?: { via: string; name: string; id: string };
  city?: { key: string; name: string; stateName: string };
  type?: string;
  looksLikeIndividual?: boolean;
  duplicateCandidates: number;
  /** Values that were in the row but could not be used (unknown specialty, council…). */
  notes?: string[];
}

interface Reference {
  categories: { id: string; code: string; name: string; slug: string }[];
  specialties: {
    id: string;
    code: string;
    name: string;
    slug: string;
    synonyms: string[];
    categoryId: string | null;
  }[];
  qualifications: {
    id: string;
    code: string;
    name: string;
    abbreviation: string;
    categoryId: string | null;
  }[];
  authorities: {
    id: string;
    code: string;
    name: string;
    shortName: string | null;
    categoryIds: string[];
  }[];
}

const CATEGORY_WORDS: [RegExp, string][] = [
  [/dent/i, 'DENTAL'],
  [/ayush|ayurved|homo?eopath|unani|siddha/i, 'AYUSH'],
  [/physio/i, 'PHYSIO'],
  [/psycholog/i, 'PSYCH'],
  [/diet|nutrition/i, 'NUTRITION'],
  [/occupational/i, 'OT'],
  [/\b(rmp|doctor|physician|allopath|mbbs|medical practitioner)\b/i, 'RMP'],
];
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Processes one mapped row at a time against the directory. Used by the CLI importer and by
 * the admin import wizard (preview runs it with `dryRun`, which writes nothing).
 */
export class ImportEngine {
  private pendingPairs = new Set<string>();
  private doctorsByReg = new Map<string, KnownDoctor>();
  private doctorsByPractice = new Map<string, KnownDoctor>();
  private doctorsByRef = new Map<string, KnownDoctor>();
  batchId: string | null = null;

  private constructor(
    private prisma: PrismaClient,
    private index: MatchIndex,
    private places: Places,
    private ref: Reference,
    public opts: EngineOptions,
  ) {}

  static async create(prisma: PrismaClient, opts: EngineOptions): Promise<ImportEngine> {
    const [index, places, ref] = await Promise.all([
      buildIndex(prisma),
      Places.load(prisma),
      loadReference(prisma),
    ]);
    const engine = new ImportEngine(prisma, index, places, ref, opts);
    await engine.loadDoctors();
    return engine;
  }

  private async loadDoctors() {
    const pros = await this.prisma.professional.findMany({
      where: { isSample: false, deletedAt: null, recordStatus: 'ACTIVE' },
      select: {
        id: true,
        fullName: true,
        isClaimed: true,
        verificationLabel: true,
        _count: { select: { accountUsers: true } },
        registrations: {
          where: { deletedAt: null },
          select: { authorityId: true, registrationNumberNormalized: true },
        },
        affiliations: { select: { institutionId: true } },
        recordSources: { select: { sourceReference: true } },
      },
    });
    for (const p of pros) {
      const k: KnownDoctor = {
        professionalId: p.id,
        name: p.fullName,
        isProtected:
          p.isClaimed || p.verificationLabel !== 'PROFILE_UNCLAIMED' || p._count.accountUsers > 0,
      };
      for (const r of p.registrations)
        this.doctorsByReg.set(`${r.authorityId}|${r.registrationNumberNormalized}`, k);
      for (const a of p.affiliations)
        this.doctorsByPractice.set(`${nameKey(p.fullName)}|${a.institutionId}`, k);
      for (const s of p.recordSources)
        if (s.sourceReference) this.doctorsByRef.set(s.sourceReference, k);
    }
  }

  private get batchTag() {
    return this.batchId ?? 'dry';
  }

  async process(mapped: MappedRecord): Promise<RowResult> {
    try {
      return mapped.kind === 'doctor' && mapped.doctor
        ? await this.processDoctor(mapped.listing, mapped.doctor)
        : await this.processInstitution(mapped.listing);
    } catch (err) {
      return {
        kind: mapped.kind,
        outcome: 'ERROR',
        skipReason: err instanceof Error ? err.message.slice(0, 500) : String(err),
        duplicateCandidates: 0,
      };
    }
  }

  async processInstitution(raw: RawListing): Promise<RowResult> {
    const result = normalizeListing(raw);
    if (!result.ok)
      return {
        kind: 'institution',
        outcome: 'SKIPPED',
        skipReason: result.reason,
        duplicateCandidates: 0,
      };
    const l = result.listing;
    const city = { key: `${l.stateCode}|${l.citySlug}`, name: l.cityName, stateName: l.stateName };
    const base = {
      kind: 'institution' as const,
      normalized: l as unknown as Record<string, unknown>,
      city,
      type: l.type,
      looksLikeIndividual: l.looksLikeIndividual,
    };
    if (this.opts.excludedCities?.has(city.key))
      return { ...base, outcome: 'SKIPPED', skipReason: 'EXCLUDED_CITY', duplicateCandidates: 0 };

    const match = this.index.find(l);
    if (match) {
      const k = match.known;
      const repeat = k.createdInBatch === this.batchTag;
      let outcome: Outcome = repeat ? 'DUPLICATE_IN_BATCH' : 'MATCHED_EXISTING';
      let previous: Record<string, unknown> | undefined;
      if (!this.opts.dryRun && this.opts.dataSourceId) {
        previous = await linkExisting(
          this.prisma,
          k.institutionId,
          k.isProtected,
          l,
          this.opts.dataSourceId,
          this.opts.collectedAt,
          this.opts.updateExisting && !repeat,
        );
      } else if (this.opts.updateExisting && !repeat && !k.isProtected) {
        previous = { preview: true };
      }
      if (previous) outcome = 'UPDATED_EXISTING';
      this.index.add(k, { ref: l.externalRef, phone: l.keys.phone, domain: l.keys.domain });
      return {
        ...base,
        outcome,
        skipReason: `matched by ${match.via}${k.isProtected ? ' (owner-managed, left as is)' : ''}`,
        institutionId: k.institutionId,
        previous: previous && !('preview' in previous) ? previous : undefined,
        match: { via: match.via, name: k.name, id: k.institutionId },
        duplicateCandidates: 0,
      };
    }

    const institutionId = this.opts.dryRun
      ? `dry:${randomUUID()}`
      : await createInstitution(
          this.prisma,
          this.places,
          l,
          this.opts.dataSourceId!,
          this.opts.collectedAt,
          this.opts.publish,
        );
    let duplicateCandidates = 0;
    for (const s of this.index.similar(l, institutionId)) {
      const [left, right] = [institutionId, s.known.institutionId].sort();
      const pair = `${left}|${right}`;
      if (this.pendingPairs.has(pair)) continue;
      this.pendingPairs.add(pair);
      duplicateCandidates++;
      if (!this.opts.dryRun) {
        await this.prisma.duplicateCandidate.upsert({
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
              source: this.opts.sourceLabel,
            },
          },
        });
      }
    }
    this.index.add(
      {
        institutionId,
        postalCode: l.postalCode,
        nameKey: l.keys.name,
        name: l.name,
        createdInBatch: this.batchTag,
        isProtected: false,
      },
      { ref: l.externalRef, phone: l.keys.phone, domain: l.keys.domain },
    );
    return { ...base, outcome: 'CREATED', institutionId, duplicateCandidates };
  }

  async processDoctor(practiceRaw: RawListing, raw: RawDoctor): Promise<RowResult> {
    const nd = normalizeDoctor(raw);
    if (!nd.ok)
      return { kind: 'doctor', outcome: 'SKIPPED', skipReason: nd.reason, duplicateCandidates: 0 };
    const d = nd.doctor;
    const notes: string[] = [];

    // Practice first: it places the doctor and is a listing in its own right.
    let practice: RowResult | null = null;
    if (practiceRaw.name.trim()) {
      practice = await this.processInstitution(practiceRaw);
      if (practice.outcome === 'SKIPPED' && practice.skipReason === 'EXCLUDED_CITY')
        return { ...practice, kind: 'doctor' };
      if (!practice.institutionId) {
        notes.push(`practice not imported (${practice.skipReason ?? practice.outcome})`);
        practice = null;
      }
    } else if (practiceRaw.address || practiceRaw.postalCode) {
      notes.push('address given without a practice name: not used');
    }

    const authority = d.registration ? this.findAuthority(d.registration.council) : null;
    if (d.registration && !authority)
      notes.push(`unknown registration council "${d.registration.council}"`);
    const regNo =
      d.registration && authority ? normalizeRegistrationNumber(d.registration.number) : null;
    if (!regNo && !practice)
      return {
        kind: 'doctor',
        outcome: 'SKIPPED',
        skipReason: 'NO_PRACTICE_OR_REGISTRATION',
        notes,
        duplicateCandidates: 0,
      };

    const specialties = d.specialties
      .map((s) => {
        const hit = this.findSpecialty(s);
        if (!hit) notes.push(`unknown specialty "${s}"`);
        return hit;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    const qualifications = d.qualifications
      .map((q) => {
        const hit = this.findQualification(q);
        if (!hit) notes.push(`unknown qualification "${q}"`);
        return hit;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const categoryId = this.resolveCategory(d.categoryHint, qualifications, authority, specialties);
    if (!categoryId)
      return {
        kind: 'doctor',
        outcome: 'SKIPPED',
        skipReason: 'UNKNOWN_CATEGORY',
        notes,
        duplicateCandidates: 0,
      };

    const practiceId = practice?.institutionId;
    const normalized = {
      fullName: d.fullName,
      category: this.ref.categories.find((c) => c.id === categoryId)?.code,
      specialties: specialties.map((s) => s.name),
      qualifications: qualifications.map((q) => q.abbreviation),
      registration:
        regNo && authority
          ? { council: authority.code, number: d.registration!.number, year: d.registration!.year }
          : null,
      practice: practice
        ? {
            name: practice.match?.name ?? (practice.normalized?.name as string),
            outcome: practice.outcome,
          }
        : null,
      sourceName: raw.fullName,
    };
    const city = practice?.city;
    const ref = practiceRaw.externalRef?.replace(/:practice$/, '');

    const regKey = regNo && authority ? `${authority.id}|${regNo}` : null;
    const found =
      (regKey &&
        this.doctorsByReg.get(regKey) && {
          k: this.doctorsByReg.get(regKey)!,
          via: 'registration',
        }) ||
      (practiceId &&
        this.doctorsByPractice.get(`${d.nameKey}|${practiceId}`) && {
          k: this.doctorsByPractice.get(`${d.nameKey}|${practiceId}`)!,
          via: 'name+practice',
        }) ||
      (ref &&
        this.doctorsByRef.get(ref) && { k: this.doctorsByRef.get(ref)!, via: 'listing-id' }) ||
      null;

    const base = {
      kind: 'doctor' as const,
      normalized,
      city,
      institutionId: practiceId?.startsWith('dry:') ? undefined : practiceId,
      notes: notes.length ? notes : undefined,
      type: 'DOCTOR',
    };

    if (found) {
      const k = found.k;
      const repeat = k.createdInBatch === this.batchTag;
      let previous: Record<string, unknown> | undefined;
      if (!this.opts.dryRun && this.opts.dataSourceId) {
        previous = await this.linkDoctor(k, {
          ref,
          practiceId,
          specialties: specialties.map((s) => s.id),
          qualifications: qualifications.map((q) => q.id),
          update: this.opts.updateExisting && !repeat && !k.isProtected,
        });
      } else if (this.opts.updateExisting && !repeat && !k.isProtected)
        previous = { preview: true };
      if (practiceId) this.doctorsByPractice.set(`${d.nameKey}|${practiceId}`, k);
      return {
        ...base,
        outcome: repeat ? 'DUPLICATE_IN_BATCH' : previous ? 'UPDATED_EXISTING' : 'MATCHED_EXISTING',
        skipReason: `matched by ${found.via}${k.isProtected ? ' (owner-managed, left as is)' : ''}`,
        professionalId: k.professionalId,
        previous: previous && !('preview' in previous) ? previous : undefined,
        match: { via: found.via, name: k.name, id: k.professionalId },
        duplicateCandidates: 0,
      };
    }

    const professionalId = this.opts.dryRun
      ? `dry:${randomUUID()}`
      : await this.createProfessional({
          fullName: d.fullName,
          categoryId,
          slugBase: `${d.fullName} ${specialties[0]?.name ?? ''} ${city?.name ?? ''}`,
          authorityId: authority?.id,
          registration:
            regNo && d.registration
              ? { number: d.registration.number, normalized: regNo, year: d.registration.year }
              : null,
          specialties: specialties.map((s) => s.id),
          qualifications: qualifications.map((q) => q.id),
          practiceId,
          ref,
        });
    const k: KnownDoctor = {
      professionalId,
      name: d.fullName,
      createdInBatch: this.batchTag,
      isProtected: false,
    };
    if (regKey) this.doctorsByReg.set(regKey, k);
    if (practiceId) this.doctorsByPractice.set(`${d.nameKey}|${practiceId}`, k);
    if (ref) this.doctorsByRef.set(ref, k);
    return { ...base, outcome: 'CREATED', professionalId, duplicateCandidates: 0 };
  }

  private findAuthority(text: string) {
    const k = key(text);
    return (
      this.ref.authorities.find(
        (a) => key(a.code) === k || key(a.shortName ?? '') === k || key(a.name) === k,
      ) ?? null
    );
  }

  private findSpecialty(text: string) {
    const k = key(text);
    return (
      this.ref.specialties.find(
        (s) =>
          key(s.name) === k ||
          key(s.code) === k ||
          key(s.slug) === k ||
          s.synonyms.some((x) => key(x) === k),
      ) ?? null
    );
  }

  private findQualification(text: string) {
    const k = key(text);
    return (
      this.ref.qualifications.find(
        (q) => key(q.abbreviation) === k || key(q.code) === k || key(q.name) === k,
      ) ?? null
    );
  }

  /** Category from the row's own text, else what its qualification, council or specialty implies. */
  private resolveCategory(
    hint: string | null,
    quals: Reference['qualifications'],
    authority: Reference['authorities'][number] | null,
    specs: Reference['specialties'],
  ): string | null {
    const byCode = (code: string) => this.ref.categories.find((c) => c.code === code)?.id ?? null;
    if (hint) {
      const k = key(hint);
      const direct = this.ref.categories.find(
        (c) => key(c.code) === k || key(c.name) === k || key(c.slug) === k,
      );
      if (direct) return direct.id;
      for (const [re, code] of CATEGORY_WORDS) if (re.test(hint)) return byCode(code);
    }
    const fromQual = quals.find((q) => q.categoryId)?.categoryId;
    if (fromQual) return fromQual;
    if (authority?.categoryIds.length === 1) return authority.categoryIds[0]!;
    return specs.find((s) => s.categoryId)?.categoryId ?? null;
  }

  private async createProfessional(p: {
    fullName: string;
    categoryId: string;
    slugBase: string;
    authorityId?: string;
    registration: { number: string; normalized: string; year: number | null } | null;
    specialties: string[];
    qualifications: string[];
    practiceId?: string;
    ref?: string;
  }): Promise<string> {
    const { dataSourceId, collectedAt, publish } = this.opts;
    return this.prisma.$transaction(async (tx) => {
      const slug = await uniqueSlug(tx, slugify(p.slugBase), 'PROFESSIONAL');
      const pro = await tx.professional.create({
        data: {
          slug,
          fullName: p.fullName,
          categoryId: p.categoryId,
          visibility: publish ? 'PUBLIC' : 'HIDDEN',
          recordSources: {
            create: { dataSourceId: dataSourceId!, sourceReference: p.ref ?? null, collectedAt },
          },
          // Imported registrations and degrees are unverified until a claim or staff check.
          registrations:
            p.registration && p.authorityId
              ? {
                  create: {
                    authorityId: p.authorityId,
                    registrationNumber: p.registration.number,
                    registrationNumberNormalized: p.registration.normalized,
                    registrationYear: p.registration.year,
                    status: 'UNKNOWN',
                  },
                }
              : undefined,
          qualifications: {
            create: p.qualifications.map((qualificationId) => ({ qualificationId })),
          },
          specialties: {
            create: p.specialties.map((specialtyId, i) => ({ specialtyId, isPrimary: i === 0 })),
          },
        },
      });
      if (p.practiceId)
        await tx.professionalInstitution.create({
          data: {
            professionalId: pro.id,
            institutionId: p.practiceId,
            branchId: await mainBranchId(tx, p.practiceId),
            status: 'FROM_SOURCE',
            isPrimary: true,
          },
        });
      return pro.id;
    });
  }

  /** Source link always; with `update`, adds missing specialties, degrees and the practice. */
  private async linkDoctor(
    k: KnownDoctor,
    p: {
      ref?: string;
      practiceId?: string;
      specialties: string[];
      qualifications: string[];
      update: boolean;
    },
  ): Promise<Record<string, unknown> | undefined> {
    const { dataSourceId, collectedAt } = this.opts;
    return this.prisma.$transaction(async (tx) => {
      const exists = await tx.recordSource.findFirst({
        where: {
          professionalId: k.professionalId,
          dataSourceId: dataSourceId!,
          sourceReference: p.ref ?? null,
        },
        select: { id: true },
      });
      if (!exists)
        await tx.recordSource.create({
          data: {
            professionalId: k.professionalId,
            dataSourceId: dataSourceId!,
            sourceReference: p.ref ?? null,
            collectedAt,
          },
        });
      if (!p.update) return undefined;
      const cur = await tx.professional.findUniqueOrThrow({
        where: { id: k.professionalId },
        select: {
          specialties: { select: { specialtyId: true } },
          qualifications: { select: { qualificationId: true } },
          affiliations: { select: { institutionId: true } },
        },
      });
      const added: Record<string, string[]> = {};
      const newSpecs = p.specialties.filter(
        (id) => !cur.specialties.some((s) => s.specialtyId === id),
      );
      const newQuals = p.qualifications.filter(
        (id) => !cur.qualifications.some((q) => q.qualificationId === id),
      );
      if (newSpecs.length) {
        await tx.professionalSpecialty.createMany({
          data: newSpecs.map((specialtyId) => ({ professionalId: k.professionalId, specialtyId })),
        });
        added.specialtyIds = newSpecs;
      }
      if (newQuals.length) {
        await tx.professionalQualification.createMany({
          data: newQuals.map((qualificationId) => ({
            professionalId: k.professionalId,
            qualificationId,
          })),
        });
        added.qualificationIds = newQuals;
      }
      if (p.practiceId && !cur.affiliations.some((a) => a.institutionId === p.practiceId)) {
        await tx.professionalInstitution.create({
          data: {
            professionalId: k.professionalId,
            institutionId: p.practiceId,
            branchId: await mainBranchId(tx, p.practiceId),
            status: 'FROM_SOURCE',
          },
        });
        added.institutionIds = [p.practiceId];
      }
      return Object.keys(added).length ? { added } : undefined;
    });
  }
}

async function mainBranchId(tx: Prisma.TransactionClient, institutionId: string) {
  const b = await tx.institutionBranch.findFirst({
    where: { institutionId, isMain: true, deletedAt: null },
    select: { id: true },
  });
  return b?.id ?? null;
}

async function loadReference(prisma: PrismaClient): Promise<Reference> {
  const [categories, specialties, qualifications, authorities] = await Promise.all([
    prisma.professionalCategory.findMany({
      select: { id: true, code: true, name: true, slug: true },
    }),
    prisma.specialty.findMany({
      select: { id: true, code: true, name: true, slug: true, synonyms: true, categoryId: true },
    }),
    prisma.qualification.findMany({
      select: { id: true, code: true, name: true, abbreviation: true, categoryId: true },
    }),
    prisma.registrationAuthority.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        shortName: true,
        categories: { select: { categoryId: true } },
      },
    }),
  ]);
  return {
    categories,
    specialties,
    qualifications,
    authorities: authorities.map((a) => ({
      ...a,
      categoryIds: a.categories.map((c) => c.categoryId),
    })),
  };
}

export async function runImport(prisma: PrismaClient, opts: ImportOptions): Promise<FileReport[]> {
  const log = opts.log ?? (() => {});
  const reports: FileReport[] = [];
  let engine: ImportEngine | null = null;

  for (const file of opts.files) {
    const format = detectFormat(file);
    const bytes = await readFile(file);
    const sha = createHash('sha256').update(bytes).digest('hex');
    const rows = await readSource(file, format);
    const report = emptyReport(path.basename(file), format, rows.length);
    reports.push(report);

    const src = DATA_SOURCES[format];
    const previous = await prisma.importBatch.findFirst({
      where: { fileSha256: sha, dryRun: false, finishedAt: { not: null }, status: 'COMPLETED' },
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
            status: 'RUNNING',
          },
        })
      : null;

    const engineOpts: EngineOptions = {
      dryRun: opts.dryRun,
      publish: opts.publish,
      updateExisting: false,
      collectedAt,
      dataSourceId: dataSource?.id ?? null,
      sourceLabel: report.file,
    };
    if (!engine) engine = await ImportEngine.create(prisma, engineOpts);
    engine.opts = engineOpts;
    engine.batchId = batch?.id ?? `dry:${report.file}`;

    for (const row of rows) {
      const r = await engine.process({ kind: 'institution', listing: row.listing });
      addToReport(report, r);
      if (r.outcome === 'ERROR') log(`${report.file} row ${row.rowNumber}: ${r.skipReason}`);
      if (batch)
        await saveImportRow(prisma, batch.id, row.rowNumber, row.raw, r, row.listing.externalRef);
    }

    if (batch) {
      await prisma.importBatch.update({
        where: { id: batch.id },
        data: {
          finishedAt: new Date(),
          status: 'COMPLETED',
          processedRows: rows.length,
          stats: report as unknown as Prisma.InputJsonValue,
        },
      });
    }
    log(
      `${report.file}: ${rows.length} rows → ${report.outcomes.CREATED} new, ${report.outcomes.MATCHED_EXISTING} matched, ` +
        `${report.outcomes.DUPLICATE_IN_BATCH} repeats, ${report.outcomes.SKIPPED} skipped, ${report.outcomes.ERROR} errors`,
    );
  }
  return reports;
}

export function addToReport(report: FileReport, r: RowResult) {
  report.outcomes[r.outcome]++;
  if (r.outcome === 'SKIPPED' && r.skipReason)
    report.skipReasons[r.skipReason] = (report.skipReasons[r.skipReason] ?? 0) + 1;
  report.duplicateCandidates += r.duplicateCandidates;
  if (r.outcome !== 'CREATED') return;
  if (r.kind === 'doctor') {
    report.created.doctors++;
    report.created.byType.DOCTOR = (report.created.byType.DOCTOR ?? 0) + 1;
    return;
  }
  const type = r.type ?? 'OTHER';
  report.created.byType[type] = (report.created.byType[type] ?? 0) + 1;
  if (type === 'HOSPITAL') report.created.hospitals++;
  else report.created.clinics++;
  if (r.looksLikeIndividual) report.looksLikeIndividual++;
}

export function saveImportRow(
  prisma: PrismaClient,
  batchId: string,
  rowNumber: number,
  raw: Record<string, unknown>,
  r: RowResult,
  sourceRef?: string,
) {
  const real = (id?: string) => (id && !id.startsWith('dry:') ? id : null);
  const normalized = r.normalized
    ? { ...r.normalized, ...(r.notes ? { notes: r.notes } : {}) }
    : undefined;
  return prisma.importRow.create({
    data: {
      batchId,
      rowNumber,
      raw: raw as Prisma.InputJsonValue,
      normalized: normalized as Prisma.InputJsonValue | undefined,
      externalRef: (r.normalized?.externalRef as string | null | undefined) ?? sourceRef ?? null,
      outcome: r.outcome,
      skipReason: r.skipReason,
      institutionId: real(r.institutionId),
      professionalId: real(r.professionalId),
      previous: r.previous as Prisma.InputJsonValue | undefined,
    },
  });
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

/**
 * Adds the source link. Without `update`, fills only empty fields. With `update`, the row's
 * non-empty values replace the record's (name, type, website, phone, street address,
 * coordinates) and the old values are returned so the change can be reversed.
 * Owner-managed records (claimed, being claimed, or with account users) are never edited.
 */
async function linkExisting(
  prisma: PrismaClient,
  institutionId: string,
  isProtected: boolean,
  l: NormalizedListing,
  dataSourceId: string,
  collectedAt: Date,
  update = false,
): Promise<Record<string, unknown> | undefined> {
  return prisma.$transaction(async (tx) => {
    const exists = await tx.recordSource.findFirst({
      where: { institutionId, dataSourceId, sourceReference: l.externalRef },
      select: { id: true },
    });
    if (!exists) {
      await tx.recordSource.create({
        data: { institutionId, dataSourceId, sourceReference: l.externalRef, collectedAt },
      });
    }
    if (isProtected) return undefined;
    const inst = await tx.institution.findUniqueOrThrow({
      where: { id: institutionId },
      select: {
        name: true,
        type: true,
        website: true,
        branches: {
          where: { isMain: true, deletedAt: null },
          select: { id: true, phone: true, website: true, address: true },
        },
      },
    });
    const main = inst.branches[0];
    const changed = (cur: unknown, next: unknown) =>
      next != null && next !== '' && (update ? cur !== next : cur == null || cur === '');
    const previous: Record<string, unknown> = {};

    const instPatch: Prisma.InstitutionUpdateInput = {};
    if (update && changed(inst.name, l.name)) {
      previous.name = inst.name;
      instPatch.name = l.name;
    }
    if (update && changed(inst.type, l.type)) {
      previous.type = inst.type;
      instPatch.type = l.type;
    }
    if (changed(inst.website, l.website)) {
      previous.website = inst.website;
      instPatch.website = l.website;
    }
    if (Object.keys(instPatch).length)
      await tx.institution.update({ where: { id: institutionId }, data: instPatch });
    if (!main) return update && Object.keys(previous).length ? previous : undefined;

    const branchPatch: Prisma.InstitutionBranchUpdateInput = {};
    if (changed(main.phone, l.phone)) {
      previous.phone = main.phone;
      branchPatch.phone = l.phone;
    }
    if (changed(main.website, l.website)) {
      previous.branchWebsite = main.website;
      branchPatch.website = l.website;
    }
    if (Object.keys(branchPatch).length)
      await tx.institutionBranch.update({ where: { id: main.id }, data: branchPatch });
    if (main.address) {
      const a = main.address;
      const addrPatch: Prisma.AddressUpdateInput = {};
      if (update && l.addressLine && changed(a.line1, l.addressLine)) {
        previous.addressLine = a.line1;
        addrPatch.line1 = l.addressLine;
      }
      if (
        l.latitude != null &&
        (update
          ? Number(a.latitude) !== l.latitude || Number(a.longitude) !== l.longitude
          : a.latitude == null)
      ) {
        previous.latitude = a.latitude == null ? null : Number(a.latitude);
        previous.longitude = a.longitude == null ? null : Number(a.longitude);
        addrPatch.latitude = l.latitude;
        addrPatch.longitude = l.longitude;
      }
      if (Object.keys(addrPatch).length)
        await tx.address.update({ where: { id: a.id }, data: addrPatch });
    }
    return update && Object.keys(previous).length ? previous : undefined;
  });
}

/**
 * Makes every hidden institution and professional that an import created public. Records hidden
 * for any other reason (not created by an import, merged, deleted or sample) are left alone.
 */
export async function publishImported(prisma: PrismaClient): Promise<number> {
  const pros = await prisma.professional.updateMany({
    where: {
      visibility: 'HIDDEN',
      isSample: false,
      deletedAt: null,
      recordStatus: 'ACTIVE',
      importRows: { some: { outcome: 'CREATED', batch: { dryRun: false } } },
    },
    data: { visibility: 'PUBLIC' },
  });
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
  return count + pros.count;
}
