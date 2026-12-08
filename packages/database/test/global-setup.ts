import { execSync } from 'node:child_process';
import path from 'node:path';
import { Client } from 'pg';
import { createPrismaClient } from '../src/client';
import { seedReference, seedSamples } from '../prisma/seed';
import { testDatabaseUrl } from './test-db';

/** Apply migrations, empty every table and load reference + [SAMPLE] data into the test database. */
export async function resetTestDatabase() {
  const url = testDatabaseUrl();

  execSync('pnpm exec prisma migrate deploy', {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });

  // Empty every application table. TRUNCATE does not fire the append-only row triggers.
  const client = new Client({ connectionString: url });
  await client.connect();
  const { rows } = await client.query<{ tablename: string }>(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('_prisma_migrations', 'spatial_ref_sys')`,
  );
  await client.query(
    `TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );
  await client.query(`ALTER SEQUENCE claim_reference_seq RESTART WITH 1`);
  await client.end();

  const prisma = createPrismaClient(url);
  try {
    const ref = await seedReference(prisma);
    await seedSamples(prisma, ref);
  } finally {
    await prisma.$disconnect();
  }
}

export default resetTestDatabase;
