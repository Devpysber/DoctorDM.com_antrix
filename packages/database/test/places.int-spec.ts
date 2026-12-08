/**
 * Google place ID resolution (import/places.ts) against the test database, with the Places API
 * replaced by a stub. Uses the [SAMPLE] import fixture.
 */
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { publishImported, runImport } from '../import/load';
import { resolvePlaceIds } from '../import/places';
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
    force: true,
    collectedAt: new Date('2026-12-01'),
  });
  await publishImported(prisma);
});

afterAll(async () => {
  const ids = (await prisma.institution.findMany({ where: SAMPLE, select: { id: true } })).map(
    (i) => i.id,
  );
  await prisma.importBatch.deleteMany({ where: { fileName: path.basename(fixture) } });
  await prisma.institution.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('resolvePlaceIds', () => {
  it('stores only the place ID, matched by the imported CID, and marks others checked', async () => {
    // Stub: answers the dental clinic with its CID, everything else with nothing.
    const fetchFn = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const q = JSON.parse(String(init?.body)).textQuery as string;
      const places = q.startsWith('[SAMPLE] Import Test Dental Clinic')
        ? [
            {
              id: 'ChIJsampleDentalPlaceId01',
              displayName: { text: 'Some other name' },
              formattedAddress: 'Fort, Mumbai 400001',
              googleMapsUri: 'https://maps.google.com/?cid=1000000000000000001',
            },
          ]
        : [];
      return new Response(JSON.stringify({ places }));
    }) as unknown as typeof fetch;

    const report = await resolvePlaceIds(prisma, { apiKey: 'test', fetchFn });
    expect(report.matchedByCid).toBe(1);
    expect(report.errors).toBe(0);

    const dental = await prisma.institutionBranch.findFirstOrThrow({
      where: { institution: { name: '[SAMPLE] Import Test Dental Clinic' } },
    });
    expect(dental.googlePlaceId).toBe('ChIJsampleDentalPlaceId01');
    expect(dental.googlePlaceCheckedAt).not.toBeNull();

    const unmatched = await prisma.institutionBranch.count({
      where: { institution: SAMPLE, googlePlaceId: null, googlePlaceCheckedAt: { not: null } },
    });
    expect(unmatched).toBeGreaterThan(0);

    // A second run has nothing left to look up.
    const again = await resolvePlaceIds(prisma, { apiKey: 'test', fetchFn });
    expect(again.considered).toBe(0);
  });
});
