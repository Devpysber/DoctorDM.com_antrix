import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createPrismaClient, type PrismaClient } from '@doctordm/database';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/common/config/env';
import { MailService } from '../src/mail/mail.service';

const PASSWORD = 'correct-horse-battery';
const PDF = Buffer.from('%PDF-1.4\n% sample test document\n');
const CLINIC = 'sample-wellness-clinic-pune';

describe('Clinic claiming and the clinic dashboard (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;
  let clinic: { id: string; name: string };
  let rep: string;
  let stranger: string;
  let doctorOwner: string;
  let doctorId: string;
  let reviewer: string;
  let operations: string;
  let reference: string;

  const http = () => request(app.getHttpServer());
  const lastCode = (to: string) => {
    const m = [...mail.outbox].reverse().find((x) => x.to === to);
    const code = m?.text.match(/ is (\d{6})\b/)?.[1];
    if (!code) throw new Error(`No code sent to ${to}`);
    return code;
  };
  const cookieOf = (res: request.Response) => {
    const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
    const c = raw?.find((x) => x.startsWith('ddm_session='));
    if (!c) throw new Error('No session cookie');
    return c.split(';')[0]!;
  };
  async function registerVerified(email: string) {
    const res = await http()
      .post('/api/v1/auth/register')
      .send({
        termsAccepted: true,
        privacyConsent: true,
        fullName: 'Test User',
        email,
        password: PASSWORD,
      })
      .expect(201);
    const cookie = cookieOf(res);
    await http()
      .post('/api/v1/auth/email/verify')
      .set('Cookie', cookie)
      .send({ code: lastCode(email) })
      .expect(200);
    return cookie;
  }
  async function staffCookie(email: string, role: string) {
    const r = await db.role.findUniqueOrThrow({ where: { code: role } });
    await db.user.create({
      data: {
        email,
        fullName: 'Staff User',
        emailVerifiedAt: new Date(),
        passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
        roles: { create: { roleId: r.id } },
      },
    });
    return cookieOf(
      await http().post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(200),
    );
  }
  const upload = (type: string) =>
    http()
      .post(`/api/v1/claims/${reference}/documents`)
      .set('Cookie', rep)
      .field('documentType', type)
      .attach('file', PDF, { filename: `${type}.pdf`, contentType: 'application/pdf' });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    mail = app.get(MailService);
    db = createPrismaClient(process.env.DATABASE_URL);
    clinic = await db.institution.findUniqueOrThrow({ where: { slug: CLINIC } });
    rep = await registerVerified('clinic.rep@example.test');
    stranger = await registerVerified('clinic.stranger@example.test');
    doctorOwner = await registerVerified('clinic.doctor@example.test');
    // A doctor not yet linked to the clinic, with an owner account (stands in for an approved claim).
    const doctor = await db.professional.findFirstOrThrow({
      where: {
        affiliations: { none: { institutionId: clinic.id } },
        accountUsers: { none: {} },
        // Doctors the other suites use.
        slug: {
          notIn: [
            'sample-dr-ravi-example-general-medicine-pune',
            'sample-dr-aarav-example-cardio-mumbai',
          ],
        },
      },
      orderBy: { slug: 'asc' },
    });
    doctorId = doctor.id;
    const doctorUser = await db.user.findUniqueOrThrow({
      where: { email: 'clinic.doctor@example.test' },
    });
    await db.professionalAccountUser.create({
      data: { userId: doctorUser.id, professionalId: doctorId, role: 'OWNER' },
    });
    reviewer = await staffCookie(
      'clinic.onboarding@doctordm.test',
      'INSTITUTION_ONBOARDING_EXECUTIVE',
    );
    operations = await staffCookie('clinic.ops@doctordm.test', 'OPERATIONS_MANAGER');
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  const base = () => `/api/v1/me/institutions/${clinic.id}`;

  describe('claiming a clinic', () => {
    it('validates the representative form', async () => {
      await http()
        .post('/api/v1/claims/institution')
        .set('Cookie', rep)
        .send({ institutionId: clinic.id, fullName: 'A' })
        .expect(400);
    });

    it('starts a claim and verifies the official email', async () => {
      const res = await http()
        .post('/api/v1/claims/institution')
        .set('Cookie', rep)
        .send({
          institutionId: clinic.id,
          fullName: 'Meera Example',
          designation: 'Clinic Administrator',
          officialEmail: 'admin@wellness.example.test',
          mobile: '98765 43210',
          registrationDetails: 'Maharashtra clinical establishment reg. no. MH-CE-12345',
          declarationOfAuthority: true,
          privacyNoticeAccepted: true,
        })
        .expect(201);
      reference = res.body.reference;
      expect(res.body).toMatchObject({
        type: 'INSTITUTION',
        status: 'PENDING_CONTACT_VERIFICATION',
        institution: { slug: CLINIC },
        requiredDocuments: ['AUTHORISATION_LETTER', 'INSTITUTION_REGISTRATION', 'GOVERNMENT_ID'],
      });
      await http()
        .post(`/api/v1/claims/${reference}/contact/verify`)
        .set('Cookie', rep)
        .send({ code: lastCode('admin@wellness.example.test') })
        .expect(200);
    });

    it('needs the authorisation letter and registration before review', async () => {
      await upload('GOVERNMENT_ID').expect(201);
      const early = await http()
        .post(`/api/v1/claims/${reference}/submit`)
        .set('Cookie', rep)
        .expect(400);
      expect(early.body.message).toMatch(/AUTHORISATION_LETTER/);
      await upload('AUTHORISATION_LETTER').expect(201);
      await upload('INSTITUTION_REGISTRATION').expect(201);
      await http().post(`/api/v1/claims/${reference}/submit`).set('Cookie', rep).expect(200);
      const c = await db.institution.findUniqueOrThrow({ where: { id: clinic.id } });
      expect(c.verificationLabel).toBe('CLAIM_UNDER_REVIEW');
    });

    it('gives no dashboard access before approval', async () => {
      await http().get(base()).set('Cookie', rep).expect(404);
    });

    it('shows the clinic claim in the staff queue', async () => {
      const q = await http().get('/api/v1/admin/claims').set('Cookie', reviewer).expect(200);
      expect(q.body).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            reference,
            type: 'INSTITUTION',
            institution: expect.objectContaining({ slug: CLINIC }),
          }),
        ]),
      );
      const one = await http()
        .get(`/api/v1/admin/claims/${reference}`)
        .set('Cookie', reviewer)
        .expect(200);
      expect(one.body.institution.branches.length).toBeGreaterThan(0);
      expect(one.body.designation).toBe('Clinic Administrator');
    });

    it('rejects doctor-only checks on a clinic claim', async () => {
      await http()
        .post(`/api/v1/admin/claims/${reference}/decision`)
        .set('Cookie', reviewer)
        .send({
          action: 'APPROVE',
          reason: 'Checked the registry.',
          verification: { sourceCode: 'ABDM_HFR', scope: ['registration_number'] },
        })
        .expect(400);
    });

    it('approves: records the check and makes the representative the owner', async () => {
      await http()
        .post(`/api/v1/admin/claims/${reference}/decision`)
        .set('Cookie', reviewer)
        .send({
          action: 'APPROVE',
          reason: 'Facility found in HFR; authorisation letter on letterhead.',
          verification: {
            sourceCode: 'ABDM_HFR',
            scope: ['establishment_registration', 'institution_name', 'representative_authority'],
          },
        })
        .expect(200);
      const c = await db.institution.findUniqueOrThrow({ where: { id: clinic.id } });
      expect(c).toMatchObject({ isClaimed: true, verificationLabel: 'REGISTRATION_VERIFIED' });
      const record = await db.verificationRecord.findFirstOrThrow({
        where: { institutionId: clinic.id },
      });
      expect(record.scope).toContain('representative_authority');
      const mine = await http().get('/api/v1/me/institutions').set('Cookie', rep).expect(200);
      expect(mine.body).toEqual([expect.objectContaining({ id: clinic.id, role: 'OWNER' })]);
    });
  });

  describe('dashboard', () => {
    let branchId: string;

    it('hides the dashboard from other people', async () => {
      await http().get(base()).set('Cookie', stranger).expect(404);
      await http()
        .patch(`${base()}/details`)
        .set('Cookie', stranger)
        .send({ about: 'x' })
        .expect(404);
      await http().get(base()).expect(401);
    });

    it('shows the overview with a completeness checklist', async () => {
      const res = await http().get(base()).set('Cookie', rep).expect(200);
      expect(res.body.role).toBe('OWNER');
      expect(res.body.claim.reference).toBe(reference);
      expect(res.body.checklist.length).toBeGreaterThan(5);
      expect(res.body.completeness).toBeGreaterThanOrEqual(0);
      branchId = res.body.branches[0].id;
    });

    it('applies the description and website at once and logs them', async () => {
      await http()
        .patch(`${base()}/details`)
        .set('Cookie', rep)
        .send({
          about: 'A family clinic for general medicine and physiotherapy.',
          website: 'https://wellness.example.test',
        })
        .expect(200);
      await http()
        .patch(`${base()}/details`)
        .set('Cookie', rep)
        .send({ website: 'javascript:alert(1)' })
        .expect(400);
      const c = await db.institution.findUniqueOrThrow({ where: { id: clinic.id } });
      expect(c.website).toBe('https://wellness.example.test');
      expect(
        await db.auditLog.count({
          where: { action: 'institution.details_updated', entityId: clinic.id },
        }),
      ).toBe(1);
    });

    it('updates opening hours and contact for a location', async () => {
      await http()
        .put(`${base()}/branches/${branchId}/hours`)
        .set('Cookie', rep)
        .send({
          hours: [
            { days: 'mon-sat', hours: '09:00-21:00' },
            { days: 'sun', hours: 'closed' },
          ],
        })
        .expect(200);
      await http()
        .put(`${base()}/branches/${branchId}/hours`)
        .set('Cookie', rep)
        .send({ hours: [{ days: 'mon', hours: '9 to 5' }] })
        .expect(400);
      await http()
        .put(`${base()}/branches/${branchId}/contact`)
        .set('Cookie', rep)
        .send({ phone: '020 2345 6789', email: 'Desk@Wellness.example.test' })
        .expect(200);
      const b = await db.institutionBranch.findUniqueOrThrow({ where: { id: branchId } });
      expect(b.operatingHours).toEqual({ 'mon-sat': '09:00-21:00', sun: 'closed' });
      expect(b).toMatchObject({ phone: '02023456789', email: 'desk@wellness.example.test' });
    });

    it('rejects a location from another listing', async () => {
      const other = await db.institutionBranch.findFirstOrThrow({
        where: { institutionId: { not: clinic.id } },
      });
      await http()
        .put(`${base()}/branches/${other.id}/hours`)
        .set('Cookie', rep)
        .send({ open24x7: true })
        .expect(404);
    });

    it('replaces departments and facilities from the reference lists', async () => {
      const opts = await http().get(`${base()}/options`).set('Cookie', rep).expect(200);
      const dept = opts.body.departments.slice(0, 2).map((d: { id: string }) => d.id);
      const fac = opts.body.facilities.slice(0, 3).map((f: { id: string }) => f.id);
      const res = await http()
        .put(`${base()}/services`)
        .set('Cookie', rep)
        .send({ departmentIds: dept, facilityIds: fac })
        .expect(200);
      expect(res.body.departments).toHaveLength(2);
      expect(res.body.facilities).toHaveLength(3);
      await http()
        .put(`${base()}/services`)
        .set('Cookie', rep)
        .send({ departmentIds: ['00000000-0000-4000-8000-000000000000'], facilityIds: [] })
        .expect(400);
      expect(
        await db.institutionDepartment.count({
          where: { institutionId: clinic.id, branchId: null },
        }),
      ).toBe(2);
    });

    it('lists a doctor only after the doctor confirms', async () => {
      const search = await http()
        .get(`${base()}/options?q=${encodeURIComponent('Example')}`)
        .set('Cookie', rep)
        .expect(200);
      expect(Array.isArray(search.body.professionals)).toBe(true);
      const proposed = await http()
        .post(`${base()}/doctors`)
        .set('Cookie', rep)
        .send({ professionalId: doctorId, role: 'Visiting consultant' })
        .expect(201);
      expect(proposed.body.status).toBe('PROPOSED_BY_INSTITUTION');
      await http()
        .post(`${base()}/doctors`)
        .set('Cookie', rep)
        .send({ professionalId: doctorId })
        .expect(409);
      // The clinic cannot confirm its own proposal.
      await http()
        .post(`${base()}/doctors/${proposed.body.id}/confirm`)
        .set('Cookie', rep)
        .expect(409);
      await http()
        .post(`/api/v1/me/professionals/${doctorId}/affiliations/${proposed.body.id}/confirm`)
        .set('Cookie', doctorOwner)
        .expect(200);
      const link = await db.professionalInstitution.findUniqueOrThrow({
        where: { id: proposed.body.id },
      });
      expect(link.status).toBe('CONFIRMED');
      await http().post(`${base()}/doctors/${proposed.body.id}/end`).set('Cookie', rep).expect(200);
      const ended = await db.professionalInstitution.findUniqueOrThrow({
        where: { id: proposed.body.id },
      });
      expect(ended.status).toBe('ENDED');
    });

    it('sends a doctor request for a claimed clinic to the clinic, not to staff', async () => {
      const res = await http()
        .post(`/api/v1/me/professionals/${doctorId}/change-requests`)
        .set('Cookie', doctorOwner)
        .send({ kind: 'AFFILIATION_ADD', institutionId: clinic.id, role: 'Consultant' })
        .expect(201);
      expect(res.body).toMatchObject({ sentTo: 'INSTITUTION', status: 'PROPOSED_BY_PROFESSIONAL' });
      await http().post(`${base()}/doctors/${res.body.id}/confirm`).set('Cookie', rep).expect(200);
      await http()
        .post(`${base()}/doctors/${res.body.id}/confirm`)
        .set('Cookie', stranger)
        .expect(404);
    });

    it('sends name and registration changes to staff and applies them on approval', async () => {
      const name = await http()
        .post(`${base()}/change-requests`)
        .set('Cookie', rep)
        .send({
          kind: 'NAME',
          name: '[SAMPLE] Wellness Family Clinic',
          reason: 'Renamed on our registration certificate.',
        })
        .expect(201);
      const reg = await http()
        .post(`${base()}/change-requests`)
        .set('Cookie', rep)
        .send({
          kind: 'IDENTIFIER_ADD',
          scheme: 'CLINICAL_ESTABLISHMENT_REGISTRATION',
          value: 'MH-CE-12345',
        })
        .expect(201);
      const addr = await http()
        .post(`${base()}/change-requests`)
        .set('Cookie', rep)
        .send({
          kind: 'ADDRESS',
          branchId,
          line1: '[SAMPLE] 12 Example Road',
          postalCode: '411001',
        })
        .expect(201);
      const queue = await http()
        .get('/api/v1/admin/profile-changes')
        .set('Cookie', operations)
        .expect(200);
      const ids = queue.body.map((r: { id: string }) => r.id);
      expect(ids).toEqual(expect.arrayContaining([name.body.id, reg.body.id, addr.body.id]));
      // The representative cannot review their own change, and has no staff permission anyway.
      await http()
        .post(`/api/v1/admin/profile-changes/${name.body.id}/decision`)
        .set('Cookie', rep)
        .send({ action: 'APPROVE' })
        .expect(403);
      for (const id of [name.body.id, reg.body.id, addr.body.id])
        await http()
          .post(`/api/v1/admin/profile-changes/${id}/decision`)
          .set('Cookie', operations)
          .send({ action: 'APPROVE' })
          .expect(200);
      const c = await db.institution.findUniqueOrThrow({
        where: { id: clinic.id },
        include: { identifiers: true },
      });
      expect(c.name).toBe('[SAMPLE] Wellness Family Clinic');
      expect(c.identifiers).toEqual([expect.objectContaining({ valueNormalized: 'MHCE12345' })]);
      const b = await db.institutionBranch.findUniqueOrThrow({
        where: { id: branchId },
        include: { address: true },
      });
      expect(b.address?.postalCode).toBe('411001');
    });

    it('keeps the full change history', async () => {
      const res = await http().get(base()).set('Cookie', rep).expect(200);
      const paths = res.body.changes.map((c: { fieldPath: string }) => c.fieldPath);
      expect(paths).toEqual(
        expect.arrayContaining([
          'about',
          'website',
          'operatingHours',
          'phone',
          'departments',
          'name',
          'address',
        ]),
      );
    });

    it('suspending the claim removes access', async () => {
      await http()
        .post(`/api/v1/admin/claims/${reference}/decision`)
        .set('Cookie', reviewer)
        .send({ action: 'SUSPEND', reason: 'Ownership dispute received.' })
        .expect(200);
      await http().get(base()).set('Cookie', rep).expect(404);
      const c = await db.institution.findUniqueOrThrow({ where: { id: clinic.id } });
      expect(c.isClaimed).toBe(false);
    });
  });
});
