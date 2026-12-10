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

describe('Patient callback leads (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;
  let clinic: { id: string; slug: string };
  let owner: string;
  let editor: string;
  let stranger: string;
  let support: string;
  let verifier: string;
  // A different number per test so the per-number code limit never interferes.
  let n = 0;
  const phone = () => `98765${String(43210 + ++n).padStart(5, '0')}`;
  const e164 = (p: string) => `+91${p}`;

  const http = () => request(app.getHttpServer());
  const cookieOf = (res: request.Response) => {
    const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
    const c = raw?.find((x) => x.startsWith('ddm_session='));
    if (!c) throw new Error('No session cookie');
    return c.split(';')[0]!;
  };
  async function login(email: string, role?: string) {
    const r = role ? await db.role.findUniqueOrThrow({ where: { code: role } }) : null;
    const user = await db.user.create({
      data: {
        email,
        fullName: 'Test User',
        emailVerifiedAt: new Date(),
        passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
        ...(r ? { roles: { create: { roleId: r.id } } } : {}),
      },
    });
    const cookie = cookieOf(
      await http().post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(200),
    );
    return { cookie, userId: user.id };
  }
  /** Ask for a code and read it from the outbox, as a staging tester would. */
  async function codeFor(p: string) {
    await http().post('/api/v1/leads/otp').send({ phone: p }).expect(202);
    const sms = [...mail.outbox].reverse().find((m) => m.to === e164(p));
    return /\b(\d{6})\b/.exec(sms!.text)![1]!;
  }
  const lead = (p: string, code: string, over: Record<string, unknown> = {}) => ({
    subjectType: 'institution',
    slug: clinic.slug,
    name: 'Sample Patient',
    phone: p,
    need: 'Appointment on Saturday morning',
    code,
    consent: true,
    ...over,
  });
  const mine = `/api/v1/me/institutions/`;

  beforeAll(async () => {
    process.env.LEAD_PHONE_VERIFICATION = 'sms';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    mail = app.get(MailService);
    db = createPrismaClient(process.env.DATABASE_URL);
    // An unclaimed clinic no other suite touches.
    clinic = await db.institution.findFirstOrThrow({
      where: { type: 'CLINIC', accountUsers: { none: {} }, visibility: 'PUBLIC', isClaimed: false },
      orderBy: { slug: 'asc' },
      skip: 1,
      select: { id: true, slug: true },
    });
    stranger = (await login('leads.stranger@example.test')).cookie;
    support = (await login('leads.support@example.test', 'CUSTOMER_SUPPORT_EXECUTIVE')).cookie;
    verifier = (await login('leads.verifier@example.test', 'VERIFICATION_EXECUTIVE')).cookie;
  });

  afterAll(async () => {
    delete process.env.LEAD_PHONE_VERIFICATION;
    await db.$disconnect();
    await app.close();
  });

  it('creates a lead only with the right code, and stores just a hash of the code', async () => {
    const p = phone();
    const code = await codeFor(p);
    const stored = await db.phoneOtp.findFirstOrThrow({ where: { phone: e164(p) } });
    expect(stored.codeHash).not.toContain(code);
    const wrong = code === '000000' ? '111111' : '000000';
    await http().post('/api/v1/leads').send(lead(p, wrong)).expect(400);
    const ok = await http().post('/api/v1/leads').send(lead(p, code)).expect(202);
    const row = await db.lead.findUniqueOrThrow({ where: { id: ok.body.id } });
    expect(row).toMatchObject({ institutionId: clinic.id, patientPhone: e164(p), status: 'NEW' });
    expect(row.phoneVerifiedAt).toBeInstanceOf(Date);
    // A code works once.
    await http().post('/api/v1/leads').send(lead(p, code)).expect(400);
  });

  it('locks a code after five wrong guesses', async () => {
    const p = phone();
    const code = await codeFor(p);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await http().post('/api/v1/leads').send(lead(p, wrong)).expect(400);
    await http().post('/api/v1/leads').send(lead(p, code)).expect(400);
  });

  it('limits how many codes one number can receive', async () => {
    const p = phone();
    for (let i = 0; i < 3; i++)
      await http().post('/api/v1/leads/otp').send({ phone: p }).expect(202);
    await http().post('/api/v1/leads/otp').send({ phone: p }).expect(429);
  });

  it('rejects invalid numbers, unknown listings and missing consent', async () => {
    await http().post('/api/v1/leads/otp').send({ phone: '12345' }).expect(400);
    const p = phone();
    const code = await codeFor(p);
    await http()
      .post('/api/v1/leads')
      .send(lead(p, code, { slug: 'no-such-listing' }))
      .expect(404);
    await http()
      .post('/api/v1/leads')
      .send(lead(p, code, { consent: false }))
      .expect(400);
    await http()
      .post('/api/v1/leads')
      .send(lead(p, code, { need: 'x'.repeat(301) }))
      .expect(400);
  });

  it('keeps leads on unclaimed listings with staff, with a count for claim outreach', async () => {
    const res = await http()
      .get('/api/v1/admin/leads?status=unclaimed')
      .set('Cookie', support)
      .expect(200);
    const row = res.body.find((r: { subject: { slug: string } }) => r.subject.slug === clinic.slug);
    expect(row).toMatchObject({ isClaimed: false, listingLeadCount: 1 });
    await http().get('/api/v1/admin/leads').set('Cookie', verifier).expect(403);
    await http().get('/api/v1/admin/leads').set('Cookie', stranger).expect(403);
  });

  it('shows leads to the listing managers once they have access, and emails them', async () => {
    const o = await login('leads.owner@example.test');
    const e = await login('leads.editor@example.test');
    // Access rows are what an APPROVED claim creates.
    await db.institutionAccountUser.createMany({
      data: [
        { userId: o.userId, institutionId: clinic.id, role: 'OWNER' },
        { userId: e.userId, institutionId: clinic.id, role: 'EDITOR' },
      ],
    });
    await db.institution.update({ where: { id: clinic.id }, data: { isClaimed: true } });
    owner = o.cookie;
    editor = e.cookie;

    const before = await http().get(`${mine}${clinic.id}/leads`).set('Cookie', owner).expect(200);
    expect(before.body.leads).toHaveLength(1);
    expect(before.body.leads[0]).toMatchObject({ patientName: 'Sample Patient' });
    await http().get(`${mine}${clinic.id}/leads`).set('Cookie', editor).expect(403);
    await http().get(`${mine}${clinic.id}/leads`).set('Cookie', stranger).expect(404);

    const p = phone();
    await http()
      .post('/api/v1/leads')
      .send(lead(p, await codeFor(p)))
      .expect(202);
    const email = mail.outbox.at(-1)!;
    expect(email).toMatchObject({ to: 'leads.owner@example.test' });
    expect(email.text).not.toContain(p);
  });

  it('lets staff mark spam, which hides the lead from the account and is audited', async () => {
    const res = await http().get(`${mine}${clinic.id}/leads`).set('Cookie', owner).expect(200);
    const id = res.body.leads[0].id as string;
    await http().post(`/api/v1/admin/leads/${id}/spam`).set('Cookie', support).expect(200);
    await http().post(`/api/v1/admin/leads/${id}/spam`).set('Cookie', support).expect(409);
    const after = await http().get(`${mine}${clinic.id}/leads`).set('Cookie', owner).expect(200);
    expect(after.body.leads.map((l: { id: string }) => l.id)).not.toContain(id);
    expect(
      await db.auditLog.count({ where: { entityType: 'lead', entityId: id, action: 'lead.spam' } }),
    ).toBe(1);
  });

  it('enforces one listing per lead and a short request in the database', async () => {
    const base = {
      patientName: 'Sample Patient',
      patientPhone: '+919876500000',
      phoneVerifiedAt: new Date(),
      consentAt: new Date(),
    };
    const pro = await db.professional.findFirstOrThrow({ select: { id: true } });
    await expect(
      db.lead.create({ data: { ...base, institutionId: clinic.id, professionalId: pro.id } }),
    ).rejects.toThrow();
    await expect(
      db.lead.create({ data: { ...base, institutionId: clinic.id, need: 'x'.repeat(301) } }),
    ).rejects.toThrow();
    await expect(
      db.lead.create({ data: { ...base, institutionId: clinic.id, patientPhone: '12345' } }),
    ).rejects.toThrow();
  });
  describe('without an SMS provider (LEAD_PHONE_VERIFICATION=off)', () => {
    beforeAll(() => {
      process.env.LEAD_PHONE_VERIFICATION = 'off';
    });
    afterAll(() => {
      process.env.LEAD_PHONE_VERIFICATION = 'sms';
    });

    it('skips the code, saves the lead unverified and flags it for staff', async () => {
      const p = phone();
      const otp = await http().post('/api/v1/leads/otp').send({ phone: p }).expect(202);
      expect(otp.body).toEqual({ status: 'skipped' });
      expect(await db.phoneOtp.count({ where: { phone: e164(p) } })).toBe(0);
      const ok = await http()
        .post('/api/v1/leads')
        .send(lead(p, '', { code: undefined }))
        .expect(202);
      const row = await db.lead.findUniqueOrThrow({ where: { id: ok.body.id } });
      expect(row.phoneVerifiedAt).toBeNull();
      const queue = await http().get('/api/v1/admin/leads?status=all').set('Cookie', support);
      expect(queue.body.find((r: { id: string }) => r.id === row.id)).toMatchObject({
        phoneVerified: false,
      });
    });

    it('limits unverified requests from one number to three a day', async () => {
      const p = phone();
      for (let i = 0; i < 3; i++) await http().post('/api/v1/leads').send(lead(p, '')).expect(202);
      await http().post('/api/v1/leads').send(lead(p, '')).expect(429);
    });
  });
});
