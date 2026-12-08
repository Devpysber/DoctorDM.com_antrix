/**
 * Bulk listing import (import/load.ts) against the test database, using a fixture of
 * clearly labelled [SAMPLE] rows. Covers provenance, dedupe, skip rules and idempotence.
 */
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { publishImported, runImport } from '../import/load';
import { createPrismaClient } from '../src/client';
import { testDatabaseUrl } from './test-db';

const prisma = createPrismaClient(testDatabaseUrl());
const fixture = path.resolve(__dirname, 'fixtures/sample-google-maps-export.csv');
const SAMPLE = { name: { startsWith: '[SAMPLE] Import Test' } };

beforeAll(async () => {
  await runImport(prisma, {
    files: [fixture],
    dryRun: false,
    publish: false,
    force: false,
    collectedAt: new Date('2026-12-01'),
  });
});

afterAll(async () => {
  // Leave the shared test database as the seed made it.
  const ids = (await prisma.institution.findMany({ where: SAMPLE, select: { id: true } })).map(
    (i) => i.id,
  );
  await prisma.importBatch.deleteMany({ where: { fileName: path.basename(fixture) } });
  await prisma.institution.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('listing import', () => {
  it('creates hidden institutions with a cleaned name, main branch and source link', async () => {
    const dental = await prisma.institution.findFirstOrThrow({
      where: { name: '[SAMPLE] Import Test Dental Clinic' },
      include: {
        branches: { include: { address: { include: { city: true } } } },
        recordSources: { include: { dataSource: true } },
      },
    });
    expect(dental.visibility).toBe('HIDDEN');
    expect(dental.type).toBe('DENTAL_CLINIC');
    expect(dental.website).toBe('https://import-test-dental.example.in');
    expect(dental.branches[0]).toMatchObject({ isMain: true, phone: '+912200000001' });
    expect(dental.branches[0]!.address).toMatchObject({
      postalCode: '400001',
      line1: '1 Test Lane, Fort',
    });
    expect(dental.branches[0]!.address!.city.slug).toBe('mumbai');
    expect(dental.recordSources.map((s) => s.sourceReference)).toContain(
      'google-cid:1000000000000000001',
    );
    expect(dental.recordSources[0]!.dataSource.kind).toBe('PUBLIC_WEB');
    expect(dental.recordSources[0]!.collectedAt.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('dedupes a repeated listing by phone and PIN code', async () => {
    expect(
      await prisma.institution.count({ where: { name: '[SAMPLE] Import Test Dental Clinic' } }),
    ).toBe(1);
    const row = await prisma.importRow.findFirstOrThrow({
      where: { rowNumber: 3, batch: { fileName: path.basename(fixture) } },
    });
    expect(row.outcome).toBe('DUPLICATE_IN_BATCH');
  });

  it('skips non-healthcare and non-Indian rows and records why', async () => {
    const rows = await prisma.importRow.findMany({
      where: { outcome: 'SKIPPED', batch: { fileName: path.basename(fixture) } },
    });
    expect(rows.map((r) => r.skipReason).sort()).toEqual(['NOT_HEALTHCARE', 'OUTSIDE_INDIA']);
    expect(await prisma.institution.count({ where: { name: { contains: 'Insurance' } } })).toBe(0);
  });

  it('never stores ratings or scraped emails on public records', async () => {
    const all = await prisma.institution.findMany({ where: SAMPLE, include: { branches: true } });
    for (const i of all) for (const b of i.branches) expect(b.email).toBeNull();
    expect(JSON.stringify(all)).not.toMatch(/Rated|bootstrap@/);
  });

  it('queues near-identical names in the same PIN code for staff review', async () => {
    const pending = await prisma.duplicateCandidate.findMany({
      where: { entityType: 'INSTITUTION', leftInstitution: SAMPLE, rightInstitution: SAMPLE },
    });
    expect(pending).toHaveLength(1);
    expect(pending[0]!.decision).toBe('PENDING');
  });

  it('publishes hidden imported records on request, and nothing else', async () => {
    const samplesBefore = await prisma.institution.count({
      where: { isSample: true, visibility: 'PUBLIC' },
    });
    await publishImported(prisma);
    expect(await prisma.institution.count({ where: { ...SAMPLE, visibility: 'HIDDEN' } })).toBe(0);
    expect(
      await prisma.institution.count({ where: { isSample: true, visibility: 'PUBLIC' } }),
    ).toBe(samplesBefore);
  });

  it('refuses to re-import the same file and matches everything when forced', async () => {
    const before = await prisma.institution.count({ where: SAMPLE });
    const [again] = await runImport(prisma, {
      files: [fixture],
      dryRun: false,
      publish: false,
      force: false,
    });
    expect(again!.alreadyImported).toBe(true);
    const [forced] = await runImport(prisma, {
      files: [fixture],
      dryRun: false,
      publish: false,
      force: true,
    });
    expect(forced!.outcomes.CREATED).toBe(0);
    expect(await prisma.institution.count({ where: SAMPLE })).toBe(before);
  });
});
