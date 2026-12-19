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

describe('Professional dashboard and profile changes (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;
  let doctor: { id: string; fullName: string; categoryId: string };
  let owner: string;
  let stranger: string;
  let reviewer: string;
  let operations: string;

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

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    mail = app.get(MailService);
    db = createPrismaClient(process.env.DATABASE_URL);
    doctor = await db.professional.findUniqueOrThrow({
      where: { slug: 'sample-dr-aarav-example-cardio-mumbai' },
    });
    owner = await registerVerified('dash.owner@example.test');
    stranger = await registerVerified('dash.stranger@example.test');
    // Stands in for an approved claim (the claim flow itself is covered in claims.e2e-spec.ts).
    const ownerUser = await db.user.findUniqueOrThrow({
      where: { email: 'dash.owner@example.test' },
    });
    await db.professionalAccountUser.create({
      data: { userId: ownerUser.id, professionalId: doctor.id, role: 'OWNER' },
    });
    reviewer = await staffCookie('dash.verifier@doctordm.test', 'VERIFICATION_EXECUTIVE');
    operations = await staffCookie('dash.ops@doctordm.test', 'OPERATIONS_MANAGER');
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  const base = () => `/api/v1/me/professionals/${doctor.id}`;

  it('lists only the profiles the user manages', async () => {
    const mine = await http().get('/api/v1/me/professionals').set('Cookie', owner).expect(200);
    expect(mine.body).toEqual([expect.objectContaining({ id: doctor.id, role: 'OWNER' })]);
    const none = await http().get('/api/v1/me/professionals').set('Cookie', stranger).expect(200);
    expect(none.body).toEqual([]);
    await http().get('/api/v1/me/professionals').expect(401);
  });

  it('hides the dashboard from people without access', async () => {
    await http().get(base()).set('Cookie', stranger).expect(404);
    await http()
      .patch(`${base()}/details`)
      .set('Cookie', stranger)
      .send({ about: 'Not mine' })
      .expect(404);
  });

  it('shows the overview with missing information', async () => {
    const res = await http().get(base()).set('Cookie', owner).expect(200);
    expect(res.body.profile.id).toBe(doctor.id);
    expect(res.body.affiliations.length).toBeGreaterThan(0);
    expect(Array.isArray(res.body.missing)).toBe(true);
  });

  it('applies non-verified details at once and records the history', async () => {
    await http()
      .patch(`${base()}/details`)
      .set('Cookie', owner)
      .send({ professionalTitle: 'Consultant Cardiologist', about: 'Sample introduction text.' })
      .expect(200);
    const p = await db.professional.findUniqueOrThrow({ where: { id: doctor.id } });
    expect(p.professionalTitle).toBe('Consultant Cardiologist');
    const history = await db.profileChangeRequest.findMany({
      where: { professionalId: doctor.id, fieldPath: { in: ['about', 'professionalTitle'] } },
    });
    expect(history).toHaveLength(2);
    expect(history.every((h) => h.status === 'APPROVED')).toBe(true);
    expect(
      await db.auditLog.count({
        where: { entityId: doctor.id, action: 'professional.details_updated' },
      }),
    ).toBe(1);
  });

  it('blocks cross-site writes', async () => {
    await http()
      .patch(`${base()}/details`)
      .set('Cookie', owner)
      .set('Origin', 'https://evil.example')
      .send({ about: 'x' })
      .expect(403);
  });

  it('updates consultation hours and validates them', async () => {
    const { body } = await http().get(base()).set('Cookie', owner).expect(200);
    const aff = body.affiliations[0].id as string;
    await http()
      .put(`${base()}/affiliations/${aff}/hours`)
      .set('Cookie', owner)
      .send({ hours: [{ days: 'mon', hours: '25:00-26:00' }] })
      .expect(400);
    const ok = await http()
      .put(`${base()}/affiliations/${aff}/hours`)
      .set('Cookie', owner)
      .send({
        hours: [
          { days: 'mon-fri', hours: '10:00-14:00' },
          { days: 'sun', hours: 'closed' },
        ],
      })
      .expect(200);
    expect(ok.body.consultationHours).toEqual({ 'mon-fri': '10:00-14:00', sun: 'closed' });
  });

  it("records online consultation as a fact with the doctor's own https link", async () => {
    await http()
      .put(`${base()}/online-consultation`)
      .set('Cookie', stranger)
      .send({ modes: ['VIDEO'] })
      .expect(404);
    for (const bookingUrl of [
      'http://insecure.example',
      'javascript:alert(1)',
      'https://u:p@x.example',
    ]) {
      await http()
        .put(`${base()}/online-consultation`)
        .set('Cookie', owner)
        .send({ modes: ['VIDEO'], bookingUrl })
        .expect(400);
    }
    await http()
      .put(`${base()}/online-consultation`)
      .set('Cookie', owner)
      .send({ modes: ['TELEPATHY'] })
      .expect(400);
    const ok = await http()
      .put(`${base()}/online-consultation`)
      .set('Cookie', owner)
      .send({ modes: ['VIDEO', 'PHONE', 'VIDEO'], bookingUrl: 'https://booking.example/dr' })
      .expect(200);
    expect(ok.body).toEqual({
      modes: ['VIDEO', 'PHONE'],
      bookingUrl: 'https://booking.example/dr',
    });
    const { body } = await http().get(base()).set('Cookie', owner).expect(200);
    expect(body.profile).toMatchObject({
      onlineConsultModes: ['VIDEO', 'PHONE'],
      onlineConsultUrl: 'https://booking.example/dr',
    });
    // Turning it off clears the link too.
    const off = await http()
      .put(`${base()}/online-consultation`)
      .set('Cookie', owner)
      .send({ modes: [], bookingUrl: 'https://booking.example/dr' })
      .expect(200);
    expect(off.body).toEqual({ modes: [], bookingUrl: null });
    expect(
      await db.auditLog.count({
        where: { entityId: doctor.id, action: 'professional.online_consultation_updated' },
      }),
    ).toBe(2);
  });

  it('sends a name correction to review instead of applying it', async () => {
    const res = await http()
      .post(`${base()}/change-requests`)
      .set('Cookie', owner)
      .send({
        kind: 'NAME',
        fullName: '[SAMPLE] Dr. Aarav K. Example',
        reason: 'Middle initial missing.',
      })
      .expect(201);
    expect(res.body.status).toBe('PENDING');
    const p = await db.professional.findUniqueOrThrow({ where: { id: doctor.id } });
    expect(p.fullName).toBe(doctor.fullName);
    await http()
      .post(`${base()}/change-requests`)
      .set('Cookie', owner)
      .send({
        kind: 'NAME',
        fullName: '[SAMPLE] Dr. Aarav Kumar Example',
        reason: 'Another try at it.',
      })
      .expect(409);
  });

  it('lets only staff with profile_changes.review decide, and applies approval', async () => {
    await http().get('/api/v1/admin/profile-changes').set('Cookie', owner).expect(403);
    await http().get('/api/v1/admin/profile-changes').set('Cookie', reviewer).expect(403);
    const queue = await http()
      .get('/api/v1/admin/profile-changes')
      .set('Cookie', operations)
      .expect(200);
    const nameChange = (queue.body as { id: string; fieldPath: string }[]).find(
      (c) => c.fieldPath === 'fullName',
    )!;
    await http()
      .post(`/api/v1/admin/profile-changes/${nameChange.id}/decision`)
      .set('Cookie', operations)
      .send({ action: 'REJECT' })
      .expect(400);
    await http()
      .post(`/api/v1/admin/profile-changes/${nameChange.id}/decision`)
      .set('Cookie', operations)
      .send({ action: 'APPROVE', note: 'Matches the register.' })
      .expect(200);
    const p = await db.professional.findUniqueOrThrow({ where: { id: doctor.id } });
    expect(p.fullName).toBe('[SAMPLE] Dr. Aarav K. Example');
    expect(p.slug).toBe('sample-dr-aarav-example-cardio-mumbai');
    await http()
      .post(`/api/v1/admin/profile-changes/${nameChange.id}/decision`)
      .set('Cookie', operations)
      .send({ action: 'APPROVE' })
      .expect(409);
    expect(
      await db.auditLog.count({
        where: { entityId: nameChange.id, action: 'profile_change.approved' },
      }),
    ).toBe(1);
  });

  it('adds a qualification and an institution after approval', async () => {
    const existing = await db.professionalQualification.findMany({
      where: { professionalId: doctor.id },
    });
    const q = await db.qualification.findFirstOrThrow({
      where: {
        categoryId: doctor.categoryId,
        id: { notIn: existing.map((e) => e.qualificationId) },
      },
    });
    const linked = await db.professionalInstitution.findMany({
      where: { professionalId: doctor.id },
    });
    const inst = await db.institution.findFirstOrThrow({
      // An unclaimed listing: claimed clinics confirm their own doctors (institutions.e2e-spec.ts).
      where: { id: { notIn: linked.map((l) => l.institutionId) }, isClaimed: false },
    });
    const qReq = await http()
      .post(`${base()}/change-requests`)
      .set('Cookie', owner)
      .send({ kind: 'QUALIFICATION_ADD', qualificationId: q.id, completionYear: 2012 })
      .expect(201);
    const aReq = await http()
      .post(`${base()}/change-requests`)
      .set('Cookie', owner)
      .send({ kind: 'AFFILIATION_ADD', institutionId: inst.id, role: 'Visiting consultant' })
      .expect(201);
    for (const id of [qReq.body.id, aReq.body.id]) {
      await http()
        .post(`/api/v1/admin/profile-changes/${id}/decision`)
        .set('Cookie', operations)
        .send({ action: 'APPROVE' })
        .expect(200);
    }
    const added = await db.professionalQualification.findFirstOrThrow({
      where: { professionalId: doctor.id, qualificationId: q.id },
    });
    expect(added.verificationStatus).toBe('UNVERIFIED');
    const aff = await db.professionalInstitution.findFirstOrThrow({
      where: { professionalId: doctor.id, institutionId: inst.id },
    });
    expect(aff.status).toBe('CONFIRMED');
  });

  it('lets the owner withdraw a pending change', async () => {
    const req = await http()
      .post(`${base()}/change-requests`)
      .set('Cookie', owner)
      .send({
        kind: 'NAME',
        fullName: '[SAMPLE] Dr. A. Example',
        reason: 'Testing withdrawal here.',
      })
      .expect(201);
    await http()
      .post(`${base()}/change-requests/${req.body.id}/withdraw`)
      .set('Cookie', owner)
      .expect(200);
    await http()
      .post(`${base()}/change-requests/${req.body.id}/withdraw`)
      .set('Cookie', owner)
      .expect(409);
  });
});
