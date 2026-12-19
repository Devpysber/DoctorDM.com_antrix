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

const PDF = Buffer.from('%PDF-1.4\n% sample test document\n');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const PASSWORD = 'correct-horse-battery';

describe('Accounts and professional claims (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;
  let ravi: { id: string };
  let nmc: { id: string };
  let dci: { id: string };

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
    ravi = await db.professional.findUniqueOrThrow({
      where: { slug: 'sample-dr-ravi-example-general-medicine-pune' },
    });
    nmc = await db.registrationAuthority.findUniqueOrThrow({ where: { code: 'NMC' } });
    dci = await db.registrationAuthority.findUniqueOrThrow({ where: { code: 'DCI' } });
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  describe('accounts', () => {
    it('registers, sets an http-only session cookie, and starts unverified', async () => {
      const res = await http()
        .post('/api/v1/auth/register')
        .send({
          termsAccepted: true,
          privacyConsent: true,
          fullName: 'New User',
          email: 'New.User@Example.test',
          password: PASSWORD,
        })
        .expect(201);
      const raw = (res.headers['set-cookie'] as unknown as string[]).join(';');
      expect(raw).toMatch(/HttpOnly/);
      expect(raw).toMatch(/SameSite=Lax/);
      const me = await http().get('/api/v1/auth/me').set('Cookie', cookieOf(res)).expect(200);
      expect(me.body).toMatchObject({ email: 'new.user@example.test', emailVerified: false });
      const user = await db.user.findUniqueOrThrow({ where: { email: 'new.user@example.test' } });
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    });

    it('rejects a duplicate email and a short password', async () => {
      await http()
        .post('/api/v1/auth/register')
        .send({
          termsAccepted: true,
          privacyConsent: true,
          fullName: 'X Y',
          email: 'new.user@example.test',
          password: PASSWORD,
        })
        .expect(409);
      await http()
        .post('/api/v1/auth/register')
        .send({
          termsAccepted: true,
          privacyConsent: true,
          fullName: 'X Y',
          email: 'short@example.test',
          password: 'short',
        })
        .expect(400);
    });

    it('gives the same error for a wrong password and an unknown email, and logs both', async () => {
      const a = await http()
        .post('/api/v1/auth/login')
        .send({ email: 'new.user@example.test', password: 'wrong-password!' })
        .expect(401);
      const b = await http()
        .post('/api/v1/auth/login')
        .send({ email: 'nobody@example.test', password: 'wrong-password!' })
        .expect(401);
      expect(a.body.message).toBe(b.body.message);
      expect(await db.loginEvent.count({ where: { success: false } })).toBeGreaterThanOrEqual(2);
    });

    it('sample accounts cannot log in', async () => {
      await http()
        .post('/api/v1/auth/login')
        .send({ email: 'sample.claimant@example.test', password: '!sample-account-no-login' })
        .expect(401);
    });

    it('logout revokes the session', async () => {
      const cookie = cookieOf(
        await http()
          .post('/api/v1/auth/login')
          .send({ email: 'new.user@example.test', password: PASSWORD })
          .expect(200),
      );
      await http().post('/api/v1/auth/logout').set('Cookie', cookie).expect(200);
      await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(401);
    });

    it('blocks cross-site writes', async () => {
      await http()
        .post('/api/v1/auth/login')
        .set('Origin', 'https://evil.example')
        .send({ email: 'a@b.test', password: 'x' })
        .expect(403);
    });
  });

  describe('professional claim, end to end', () => {
    let claimant: string;
    let reference: string;

    it('requires a verified account email', async () => {
      const res = await http().post('/api/v1/auth/register').send({
        termsAccepted: true,
        privacyConsent: true,
        fullName: 'Unverified',
        email: 'unverified@example.test',
        password: PASSWORD,
      });
      await http()
        .post('/api/v1/claims/professional')
        .set('Cookie', cookieOf(res))
        .send(claimBody())
        .expect(403);
    });

    it('rejects a council that does not register this category', async () => {
      claimant = await registerVerified('claimant@example.test');
      await http()
        .post('/api/v1/claims/professional')
        .set('Cookie', claimant)
        .send(claimBody({ registrationAuthorityId: dci.id }))
        .expect(400);
    });

    it('creates a claim with a server-generated reference and emails a contact code', async () => {
      const res = await http()
        .post('/api/v1/claims/professional')
        .set('Cookie', claimant)
        .send(claimBody())
        .expect(201);
      reference = res.body.reference;
      expect(reference).toMatch(/^DDM-CLM-\d{4}-\d{6}$/);
      expect(res.body.status).toBe('PENDING_CONTACT_VERIFICATION');
      expect(res.body.history.map((h: { status: string }) => h.status)).toEqual([
        'SUBMITTED',
        'PENDING_CONTACT_VERIFICATION',
      ]);
    });

    it('allows only one open claim per claimant and profile', async () => {
      await http()
        .post('/api/v1/claims/professional')
        .set('Cookie', claimant)
        .send(claimBody())
        .expect(409);
    });

    it('verifies the contact email with the code', async () => {
      await http()
        .post(`/api/v1/claims/${reference}/contact/verify`)
        .set('Cookie', claimant)
        .send({ code: '000000' })
        .expect(400);
      const res = await http()
        .post(`/api/v1/claims/${reference}/contact/verify`)
        .set('Cookie', claimant)
        .send({ code: lastCode('claimant.contact@example.test') })
        .expect(200);
      expect(res.body.status).toBe('AWAITING_DOCUMENTS');
    });

    it('accepts only real PDF, JPEG or PNG files, whatever the declared type', async () => {
      await http()
        .post(`/api/v1/claims/${reference}/documents`)
        .set('Cookie', claimant)
        .field('documentType', 'GOVERNMENT_ID')
        .attach('file', Buffer.from('MZ fake executable'), {
          filename: 'id.pdf',
          contentType: 'application/pdf',
        })
        .expect(400);
      await http()
        .post(`/api/v1/claims/${reference}/documents`)
        .set('Cookie', claimant)
        .field('documentType', 'REGISTRATION_CERTIFICATE')
        .attach('file', PDF, { filename: 'registration.pdf', contentType: 'application/pdf' })
        .expect(201);
    });

    it('will not submit until the required documents are uploaded', async () => {
      await http().post(`/api/v1/claims/${reference}/submit`).set('Cookie', claimant).expect(400);
      await http()
        .post(`/api/v1/claims/${reference}/documents`)
        .set('Cookie', claimant)
        .field('documentType', 'GOVERNMENT_ID')
        .attach('file', PNG, { filename: 'id.png', contentType: 'image/png' })
        .expect(201);
      const res = await http()
        .post(`/api/v1/claims/${reference}/submit`)
        .set('Cookie', claimant)
        .expect(200);
      expect(res.body.status).toBe('UNDER_REVIEW');
    });

    it('keeps claims private to their claimant and staff', async () => {
      const other = await registerVerified('other@example.test');
      await http().get(`/api/v1/claims/${reference}`).set('Cookie', other).expect(404);
      await http().get('/api/v1/admin/claims').set('Cookie', claimant).expect(403);
    });

    it('lets a verification executive review documents, with an audit entry', async () => {
      const staff = await staffCookie('reviewer@example.test', 'VERIFICATION_EXECUTIVE');
      const queue = await http().get('/api/v1/admin/claims').set('Cookie', staff).expect(200);
      expect(queue.body.map((c: { reference: string }) => c.reference)).toContain(reference);
      const claim = await http()
        .get(`/api/v1/admin/claims/${reference}`)
        .set('Cookie', staff)
        .expect(200);
      expect(JSON.stringify(claim.body)).not.toContain('storageKey');
      const doc = claim.body.documents[0];
      const file = await http()
        .get(`/api/v1/admin/claims/${reference}/documents/${doc.id}`)
        .set('Cookie', staff)
        .expect(200);
      expect(file.headers['cache-control']).toBe('private, no-store');
      expect(file.headers['x-robots-tag']).toMatch(/noindex/);
      expect(await db.auditLog.count({ where: { action: 'claim.document_viewed' } })).toBe(1);
    });

    it('denies documents to staff without the document permission', async () => {
      const editor = await staffCookie('editor@example.test', 'CONTENT_EDITOR');
      const claim = await db.claim.findUniqueOrThrow({
        where: { reference },
        include: { documents: true },
      });
      await http()
        .get(`/api/v1/admin/claims/${reference}/documents/${claim.documents[0]!.id}`)
        .set('Cookie', editor)
        .expect(403);
    });

    it('requires a recorded register check to approve, then links the account as owner', async () => {
      const staff = cookieOf(
        await http()
          .post('/api/v1/auth/login')
          .send({ email: 'reviewer@example.test', password: PASSWORD })
          .expect(200),
      );
      await http()
        .post(`/api/v1/admin/claims/${reference}/decision`)
        .set('Cookie', staff)
        .send({ action: 'APPROVE', reason: 'Matches the register' })
        .expect(400);
      const res = await http()
        .post(`/api/v1/admin/claims/${reference}/decision`)
        .set('Cookie', staff)
        .send({
          action: 'APPROVE',
          reason: 'Registration number and name match the register',
          verification: {
            sourceCode: 'SAMPLE_SOURCE',
            scope: ['registration_number', 'name', 'authority'],
          },
        })
        .expect(200);
      expect(res.body.status).toBe('APPROVED');

      const user = await db.user.findUniqueOrThrow({ where: { email: 'claimant@example.test' } });
      const access = await db.professionalAccountUser.findMany({
        where: { professionalId: ravi.id, revokedAt: null },
      });
      expect(access).toEqual([expect.objectContaining({ userId: user.id, role: 'OWNER' })]);
      const profile = await db.professional.findUniqueOrThrow({ where: { id: ravi.id } });
      expect(profile).toMatchObject({
        isClaimed: true,
        verificationLabel: 'REGISTRATION_VERIFIED',
      });

      const claim = await db.claim.findUniqueOrThrow({
        where: { reference },
        include: { events: true },
      });
      expect(claim.events.map((e) => e.toStatus)).toEqual([
        'SUBMITTED',
        'PENDING_CONTACT_VERIFICATION',
        'AWAITING_DOCUMENTS',
        'UNDER_REVIEW',
        'APPROVED',
      ]);
      expect(
        await db.auditLog.count({ where: { action: 'claim.approve', entityId: claim.id } }),
      ).toBe(1);
    });

    it('refuses a second claim on a claimed profile', async () => {
      const other = cookieOf(
        await http()
          .post('/api/v1/auth/login')
          .send({ email: 'other@example.test', password: PASSWORD })
          .expect(200),
      );
      await http()
        .post('/api/v1/claims/professional')
        .set('Cookie', other)
        .send(claimBody())
        .expect(409);
    });
  });

  function claimBody(overrides: Record<string, unknown> = {}) {
    return {
      professionalId: ravi.id,
      fullName: 'Ravi Example',
      email: 'claimant.contact@example.test',
      mobile: '98765 43210',
      city: 'Pune',
      registrationAuthorityId: nmc.id,
      registrationNumber: 'SAMPLE-NMC-0002',
      declarationAccepted: true,
      privacyNoticeAccepted: true,
      ...overrides,
    };
  }
});
