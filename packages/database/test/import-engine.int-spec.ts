/**
 * The import engine behind the admin wizard: column mapping, doctors, "update existing" and the
 * rule that owner-managed records are never edited. Uses clearly labelled [SAMPLE] rows.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ImportEngine, type EngineOptions } from '../import/load';
import { applyMapping, suggestMapping, TEMPLATE_CSV, validateMapping } from '../import/mapping';
import { readTable } from '../import/readers';
import { createPrismaClient } from '../src/client';
import { testDatabaseUrl } from './test-db';

const prisma = createPrismaClient(testDatabaseUrl());
const NAME = { startsWith: '[SAMPLE]', contains: 'Engine' };
let dataSourceId: string;

const HEADER =
  'type,name,practice_name,address,city,state,pincode,phone,website,rating,email,professional_category,specialties,qualifications,registration_council,registration_number';
const csv = (...rows: string[]) => Buffer.from([HEADER, ...rows].join('\n'));

async function run(bytes: Buffer, opts: Partial<EngineOptions> = {}) {
  const table = await readTable(bytes, 'engine.csv');
  const mapping = suggestMapping(table.headers);
  const engine = await ImportEngine.create(prisma, {
    dryRun: false,
    publish: true,
    updateExisting: false,
    collectedAt: new Date('2026-12-08'),
    dataSourceId,
    sourceLabel: 'engine.csv',
    ...opts,
  });
  engine.batchId = `test-${Math.random()}`;
  const out = [];
  for (const row of table.rows) out.push(await engine.process(applyMapping(row.record, mapping)));
  return { out, mapping };
}

beforeAll(async () => {
  const ds = await prisma.dataSource.upsert({
    where: { code: 'ADMIN_LISTING_UPLOAD' },
    update: {},
    create: { code: 'ADMIN_LISTING_UPLOAD', name: 'test', kind: 'ADMIN_ENTRY' },
  });
  dataSourceId = ds.id;
});

afterAll(async () => {
  await prisma.professional.deleteMany({ where: { fullName: NAME } });
  await prisma.institution.deleteMany({ where: { name: NAME } });
  await prisma.$disconnect();
});

describe('column mapping', () => {
  it('recognises the template and never maps rating or email columns', async () => {
    const table = await readTable(Buffer.from(TEMPLATE_CSV), 't.csv');
    const mapping = suggestMapping([...table.headers, 'rating', 'google_review_count', 'email']);
    expect(mapping.name).toBe('name');
    expect(mapping.registration_number).toBe('registrationNumber');
    expect(mapping.rating).toBeUndefined();
    expect(mapping.email).toBeUndefined();
    expect(
      validateMapping(['rating', 'name', 'address'], { rating: 'name', address: 'address' }),
    ).toEqual(expect.arrayContaining([expect.stringMatching(/cannot be imported/)]));
  });
});

describe('import engine', () => {
  it('creates institutions and a doctor linked to the practice, without the rating', async () => {
    const { out } = await run(
      csv(
        'hospital,[SAMPLE] Engine Hospital,,"1 Engine Road, Fort",Mumbai,Maharashtra,400001,022 1111 0001,,4.8,x@example.test,,,,,',
        'doctor,[SAMPLE] Dr. Engine Person,[SAMPLE] Engine Hospital,"1 Engine Road, Fort",Mumbai,Maharashtra,400001,,,,,,Cardiology,MBBS; MD,MMC,ENG-0001',
        'doctor,[SAMPLE] Dr. Engine Nowhere,,,,,,,,,,,,,,',
      ),
    );
    expect(out.map((r) => r.outcome)).toEqual(['CREATED', 'CREATED', 'SKIPPED']);
    expect(out[2]!.skipReason).toBe('NO_PRACTICE_OR_REGISTRATION');
    const doc = await prisma.professional.findFirstOrThrow({
      where: { fullName: '[SAMPLE] Dr. Engine Person' },
      include: {
        category: true,
        registrations: true,
        specialties: { include: { specialty: true } },
        affiliations: { include: { institution: true } },
      },
    });
    expect(doc.category.code).toBe('RMP');
    expect(doc.registrations[0]).toMatchObject({
      registrationNumberNormalized: 'ENG0001',
      status: 'UNKNOWN',
    });
    expect(doc.specialties[0]!.specialty.code).toBe('CARDIO');
    expect(doc.affiliations[0]).toMatchObject({ status: 'FROM_SOURCE' });
    expect(doc.affiliations[0]!.institution.name).toBe('[SAMPLE] Engine Hospital');
    const hosp = await prisma.institution.findFirstOrThrow({
      where: { name: '[SAMPLE] Engine Hospital' },
      include: { branches: true },
    });
    expect(hosp.branches[0]!.email).toBeNull();
    // Timestamps can contain "4.8" (e.g. 12:07:14.8xxZ): drop them before looking for the rating.
    const stored = JSON.stringify(hosp).replace(/"\d{4}-\d\d-\d\dT[^"]*"/g, '""');
    expect(stored).not.toMatch(/4\.8|x@example/);
  });

  it('matches a doctor again by registration number', async () => {
    const { out } = await run(csv('doctor,[SAMPLE] Dr. Engine Person,,,,,,,,,,,,,MMC,ENG-0001'));
    expect(out[0]).toMatchObject({ outcome: 'MATCHED_EXISTING', match: { via: 'registration' } });
  });

  it('updates an unclaimed record only when asked, and keeps the old values', async () => {
    const row =
      'hospital,[SAMPLE] Engine Hospital,,"1 Engine Road, Fort",Mumbai,Maharashtra,400001,022 1111 0001,https://engine.example.in,,,,,,,';
    const renamed = row.replace('Engine Hospital,', 'Engine Hospital and Research Centre,');
    const { out: noUpdate } = await run(csv(renamed));
    expect(noUpdate[0]!.outcome).toBe('MATCHED_EXISTING'); // website was empty: filled, not "updated"
    const { out } = await run(csv(renamed), { updateExisting: true });
    expect(out[0]!.outcome).toBe('UPDATED_EXISTING');
    expect(out[0]!.previous).toMatchObject({ name: '[SAMPLE] Engine Hospital' });
    expect(
      await prisma.institution.count({
        where: { name: '[SAMPLE] Engine Hospital and Research Centre' },
      }),
    ).toBe(1);
  });

  it('never edits a claimed record, even with update existing on', async () => {
    await prisma.institution.updateMany({ where: { name: NAME }, data: { isClaimed: true } });
    const { out } = await run(
      csv(
        'hospital,[SAMPLE] Engine Hospital Renamed Again,,"1 Engine Road, Fort",Mumbai,Maharashtra,400001,022 1111 0001,,,,,,,,',
      ),
      { updateExisting: true },
    );
    expect(out[0]!.outcome).toBe('MATCHED_EXISTING');
    expect(out[0]!.skipReason).toMatch(/owner-managed/);
    expect(
      await prisma.institution.count({
        where: { name: '[SAMPLE] Engine Hospital and Research Centre' },
      }),
    ).toBe(1);
  });

  it('leaves out excluded cities', async () => {
    const { out } = await run(
      csv(
        'clinic,[SAMPLE] Engine Pune Clinic,,"2 Test Lane, Kothrud",Pune,Maharashtra,411038,,,,,,,,,',
      ),
      { excludedCities: new Set(['MH|pune']) },
    );
    expect(out[0]).toMatchObject({ outcome: 'SKIPPED', skipReason: 'EXCLUDED_CITY' });
  });
});
