/**
 * Database-level integrity rules (docs/database-schema.md, "Database-level rules").
 * Each test runs inside a transaction that is rolled back, so the seeded data stays unchanged.
 * Expected failures run inside a savepoint and assert the Postgres error code:
 *   23505 unique_violation, 23514 check_violation, 23503 foreign_key_violation,
 *   42501 insufficient_privilege (append-only triggers).
 */
import { Client } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { testDatabaseUrl } from './test-db';

const db = new Client({ connectionString: testDatabaseUrl() });

async function one<T>(sql: string, params: unknown[] = []): Promise<T> {
  const { rows } = await db.query(sql, params);
  if (rows.length === 0) throw new Error(`No row for: ${sql}`);
  return rows[0] as T;
}

async function expectPgError(sql: string, params: unknown[], code: string, constraint?: string) {
  await db.query('SAVEPOINT expect_error');
  let error: (Error & { code?: string; constraint?: string }) | undefined;
  try {
    await db.query(sql, params);
  } catch (e) {
    error = e as Error & { code?: string; constraint?: string };
  }
  await db.query('ROLLBACK TO SAVEPOINT expect_error');
  expect(error, `expected ${code} from: ${sql}`).toBeDefined();
  expect(error!.code).toBe(code);
  if (constraint) expect(error!.constraint).toBe(constraint);
}

let ids: {
  asha: string;
  ravi: string;
  hospital: string;
  clinic: string;
  hospitalMainBranch: string;
  clinicBranch: string;
  mmc: string;
  kmc: string;
  claimant: string;
  reviewer: string;
  sampleSource: string;
  cardiology: string;
  dermatology: string;
};

beforeAll(async () => {
  await db.connect();
  const id = async (sql: string, params: unknown[] = []) =>
    (await one<{ id: string }>(sql, params)).id;
  ids = {
    asha: await id(
      `SELECT id FROM professionals WHERE slug = 'sample-dr-asha-example-cardiology-mumbai'`,
    ),
    ravi: await id(
      `SELECT id FROM professionals WHERE slug = 'sample-dr-ravi-example-general-medicine-pune'`,
    ),
    hospital: await id(
      `SELECT id FROM institutions WHERE slug = 'sample-example-multispeciality-hospital'`,
    ),
    clinic: await id(`SELECT id FROM institutions WHERE slug = 'sample-example-dental-clinic'`),
    hospitalMainBranch: await id(
      `SELECT b.id FROM institution_branches b JOIN institutions i ON i.id = b.institution_id
       WHERE i.slug = 'sample-example-multispeciality-hospital' AND b.is_main`,
    ),
    clinicBranch: await id(
      `SELECT b.id FROM institution_branches b JOIN institutions i ON i.id = b.institution_id
       WHERE i.slug = 'sample-example-dental-clinic'`,
    ),
    mmc: await id(`SELECT id FROM registration_authorities WHERE code = 'MMC'`),
    kmc: await id(`SELECT id FROM registration_authorities WHERE code = 'KMC'`),
    claimant: await id(`SELECT id FROM users WHERE email = 'sample.claimant@example.test'`),
    reviewer: await id(`SELECT id FROM users WHERE email = 'sample.reviewer@example.test'`),
    sampleSource: await id(`SELECT id FROM verification_sources WHERE code = 'SAMPLE_SOURCE'`),
    cardiology: await id(`SELECT id FROM specialties WHERE code = 'CARDIO'`),
    dermatology: await id(`SELECT id FROM specialties WHERE code = 'DERM'`),
  };
});

beforeEach(async () => {
  await db.query('BEGIN');
});
afterEach(async () => {
  await db.query('ROLLBACK');
});
afterAll(async () => {
  await db.end();
});

describe('sample seed', () => {
  it('labels every seeded professional and institution as sample data', async () => {
    const r = await one<{ bad: string }>(
      `SELECT count(*) AS bad FROM (
         SELECT full_name AS name, is_sample FROM professionals
         UNION ALL SELECT name, is_sample FROM institutions) t
       WHERE NOT (is_sample AND name LIKE '[SAMPLE] %')`,
    );
    expect(Number(r.bad)).toBe(0);
    const regs = await one<{ bad: string }>(
      `SELECT count(*) AS bad FROM professional_registrations WHERE registration_number NOT LIKE 'SAMPLE-%'`,
    );
    expect(Number(regs.bad)).toBe(0);
  });

  it('links every sample record to the SAMPLE data source', async () => {
    const r = await one<{ missing: string }>(
      `SELECT count(*) AS missing FROM professionals p
       WHERE p.is_sample AND NOT EXISTS (
         SELECT 1 FROM record_sources rs JOIN data_sources ds ON ds.id = rs.data_source_id
         WHERE rs.professional_id = p.id AND ds.kind = 'SAMPLE')`,
    );
    expect(Number(r.missing)).toBe(0);
  });
});

describe('registrations', () => {
  const insert = `INSERT INTO professional_registrations
    (id, professional_id, authority_id, registration_number, registration_number_normalized, updated_at)
    VALUES (gen_random_uuid(), $1, $2, $3, $4, now())`;

  it('rejects the same normalised number twice in one authority', async () => {
    await expectPgError(
      insert,
      [ids.ravi, ids.mmc, 'sample mmc 0001', 'SAMPLEMMC0001'],
      '23505',
      'professional_registrations_authority_id_registration_number_key',
    );
  });

  it('allows the same number in a different authority', async () => {
    await db.query(insert, [ids.ravi, ids.kmc, 'SAMPLE-MMC-0001', 'SAMPLEMMC0001']);
  });
});

describe('claims', () => {
  const insert = `INSERT INTO claims (id, reference, type, professional_id, institution_id, claimant_user_id,
      submitted_full_name, submitted_email, updated_at)
    VALUES (gen_random_uuid(), $1, $2::"ClaimType", $3, $4, $5, '[SAMPLE] Test', 'sample.claimant@example.test', now())`;

  it('rejects a claim with two targets', async () => {
    await expectPgError(
      insert,
      ['DDM-CLM-2026-900001', 'PROFESSIONAL', ids.ravi, ids.hospital, ids.claimant],
      '23514',
      'claims_exactly_one_target_chk',
    );
  });

  it('rejects a claim whose target does not match its type', async () => {
    await expectPgError(
      insert,
      ['DDM-CLM-2026-900002', 'INSTITUTION', ids.ravi, null, ids.claimant],
      '23514',
      'claims_exactly_one_target_chk',
    );
  });

  it('rejects a malformed reference', async () => {
    await expectPgError(
      insert,
      ['CLM-1', 'PROFESSIONAL', ids.ravi, null, ids.claimant],
      '23514',
      'claims_reference_format_chk',
    );
  });

  it('rejects a second open claim by the same claimant for the same professional', async () => {
    await expectPgError(
      insert,
      ['DDM-CLM-2026-900003', 'PROFESSIONAL', ids.asha, null, ids.claimant],
      '23505',
      'claims_one_open_per_claimant_professional_idx',
    );
  });

  it('accepts a valid institution claim and issues sequential references', async () => {
    await db.query(insert, ['DDM-CLM-2026-900004', 'INSTITUTION', null, ids.clinic, ids.claimant]);
    const a = await one<{ n: string }>(`SELECT nextval('claim_reference_seq') AS n`);
    const b = await one<{ n: string }>(`SELECT nextval('claim_reference_seq') AS n`);
    expect(Number(b.n)).toBe(Number(a.n) + 1);
  });
});

describe('account access', () => {
  const grant = `INSERT INTO professional_account_users (id, user_id, professional_id, role, updated_at)
    VALUES (gen_random_uuid(), $1, $2, 'OWNER', now())`;

  it('allows only one active owner per professional', async () => {
    await db.query(grant, [ids.claimant, ids.ravi]);
    await expectPgError(
      grant,
      [ids.reviewer, ids.ravi],
      '23505',
      'professional_account_users_one_owner_idx',
    );
  });

  it('allows a new owner once the previous one is revoked', async () => {
    await db.query(grant, [ids.claimant, ids.ravi]);
    await db.query(
      `UPDATE professional_account_users SET revoked_at = now() WHERE professional_id = $1`,
      [ids.ravi],
    );
    await db.query(grant, [ids.reviewer, ids.ravi]);
  });

  it('rejects institution access to a branch of a different institution', async () => {
    await expectPgError(
      `INSERT INTO institution_account_users (id, user_id, institution_id, branch_id, role, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, 'EDITOR', now())`,
      [ids.claimant, ids.hospital, ids.clinicBranch],
      '23503',
      'institution_account_users_branch_fkey',
    );
  });
});

describe('institutions and branches', () => {
  it('allows only one main branch per institution', async () => {
    await expectPgError(
      `INSERT INTO institution_branches (id, institution_id, name, slug, is_main, updated_at)
       VALUES (gen_random_uuid(), $1, 'Second main', 'second-main', true, now())`,
      [ids.hospital],
      '23505',
      'institution_branches_one_main_idx',
    );
  });

  it('rejects an affiliation to a branch of a different institution', async () => {
    await expectPgError(
      `INSERT INTO professional_institutions (id, professional_id, institution_id, branch_id, updated_at)
       VALUES (gen_random_uuid(), $1, $2, $3, now())`,
      [ids.ravi, ids.hospital, ids.clinicBranch],
      '23503',
    );
  });
});

describe('specialties', () => {
  it('allows only one primary specialty per professional', async () => {
    await expectPgError(
      `INSERT INTO professional_specialties (professional_id, specialty_id, is_primary) VALUES ($1, $2, true)`,
      [ids.asha, ids.dermatology],
      '23505',
      'professional_specialties_one_primary_idx',
    );
  });
});

describe('verification records', () => {
  const insert = `INSERT INTO verification_records (id, registration_id, institution_id, source_id, scope, result, reviewer_id)
    VALUES (gen_random_uuid(), $1, $2, $3, $4, 'CONFIRMED', $5)`;

  it('rejects a record with no subject', async () => {
    await expectPgError(
      insert,
      [null, null, ids.sampleSource, ['name'], ids.reviewer],
      '23514',
      'verification_records_exactly_one_subject_chk',
    );
  });

  it('rejects a record with two subjects', async () => {
    const reg = await one<{ id: string }>(
      `SELECT id FROM professional_registrations WHERE professional_id = $1`,
      [ids.ravi],
    );
    await expectPgError(
      insert,
      [reg.id, ids.hospital, ids.sampleSource, ['name'], ids.reviewer],
      '23514',
      'verification_records_exactly_one_subject_chk',
    );
  });

  it('rejects a record that does not say what was checked', async () => {
    await expectPgError(
      insert,
      [null, ids.hospital, ids.sampleSource, [], ids.reviewer],
      '23514',
      'verification_records_scope_not_empty_chk',
    );
  });
});

describe('append-only logs', () => {
  it('blocks UPDATE and DELETE on audit_logs', async () => {
    const row = await one<{ id: string }>(
      `INSERT INTO audit_logs (id, action, entity_type) VALUES (gen_random_uuid(), 'test.action', 'test') RETURNING id`,
    );
    await expectPgError(
      `UPDATE audit_logs SET action = 'changed' WHERE id = $1`,
      [row.id],
      '42501',
    );
    await expectPgError(`DELETE FROM audit_logs WHERE id = $1`, [row.id], '42501');
  });

  it('blocks UPDATE and DELETE on verification_events', async () => {
    const claim = await one<{ id: string }>(`SELECT id FROM claims LIMIT 1`);
    const row = await one<{ id: string }>(
      `INSERT INTO verification_events (id, claim_id, to_status) VALUES (gen_random_uuid(), $1, 'UNDER_REVIEW') RETURNING id`,
      [claim.id],
    );
    await expectPgError(
      `UPDATE verification_events SET to_status = 'APPROVED' WHERE id = $1`,
      [row.id],
      '42501',
    );
    await expectPgError(`DELETE FROM verification_events WHERE id = $1`, [row.id], '42501');
  });
});

describe('claim documents', () => {
  it('rejects files over 10 MB and disallowed types', async () => {
    const claim = await one<{ id: string }>(`SELECT id FROM claims LIMIT 1`);
    const insert = `INSERT INTO claim_documents (id, claim_id, document_type, storage_key, original_filename, mime_type, size_bytes, sha256, uploaded_by_id)
      VALUES (gen_random_uuid(), $1, 'GOVERNMENT_ID', gen_random_uuid()::text, 'id.pdf', $2, $3, repeat('a', 64), $4)`;
    await expectPgError(insert, [claim.id, 'application/pdf', 10_485_761, ids.claimant], '23514');
    await expectPgError(insert, [claim.id, 'application/zip', 1000, ids.claimant], '23514');
    await db.query(insert, [claim.id, 'application/pdf', 1000, ids.claimant]);
  });
});

describe('merges', () => {
  it('rejects merging a record into itself and MERGED without a target', async () => {
    await expectPgError(
      `UPDATE professionals SET merged_into_id = id, record_status = 'MERGED' WHERE id = $1`,
      [ids.ravi],
      '23514',
    );
    await expectPgError(
      `UPDATE professionals SET record_status = 'MERGED' WHERE id = $1`,
      [ids.ravi],
      '23514',
    );
  });
});

describe('search and location', () => {
  it('generates a full-text search vector for professionals', async () => {
    const r = await one<{ slug: string }>(
      `SELECT slug FROM professionals WHERE search_vector @@ plainto_tsquery('simple', 'asha cardiologist')`,
    );
    expect(r.slug).toBe('sample-dr-asha-example-cardiology-mumbai');
  });

  it('finds a professional by a misspelt name with trigram similarity', async () => {
    const r = await one<{ slug: string }>(
      `SELECT slug FROM professionals ORDER BY similarity(full_name, 'Dr Meeraa Exampel') DESC LIMIT 1`,
    );
    expect(r.slug).toBe('sample-dr-meera-example-dentist-bengaluru');
  });

  it('generates a geography point and finds branches by distance', async () => {
    const r = await one<{ slug: string; km: number }>(
      `SELECT b.slug, ST_Distance(a.location, ST_SetSRID(ST_MakePoint(72.8777, 19.076), 4326)::geography) / 1000 AS km
       FROM institution_branches b JOIN addresses a ON a.id = b.address_id
       WHERE ST_DWithin(a.location, ST_SetSRID(ST_MakePoint(72.8777, 19.076), 4326)::geography, 10000)
       ORDER BY km LIMIT 1`,
    );
    expect(r.slug).toBe('mumbai');
    expect(r.km).toBeLessThan(10);
  });
});
