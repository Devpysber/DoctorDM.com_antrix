import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createPrismaClient, type PrismaClient } from '@doctordm/database';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/common/config/env';
import { MailService } from '../src/mail/mail.service';

const PASSWORD = 'correct-horse-battery';

describe('Changing the account email (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;

  const http = () => request(app.getHttpServer());
  const lastMail = (to: string) => [...mail.outbox].reverse().find((x) => x.to === to);
  const lastCode = (to: string) => {
    const code = lastMail(to)?.text.match(/ is (\d{6})\b/)?.[1];
    if (!code) throw new Error(`No code sent to ${to}`);
    return code;
  };
  const cookieOf = (res: request.Response) => {
    const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
    const c = raw?.find((x) => x.startsWith('ddm_session='));
    if (!c) throw new Error('No session cookie');
    return c.split(';')[0]!;
  };
  async function register(email: string) {
    return cookieOf(
      await http()
        .post('/api/v1/auth/register')
        .send({
          termsAccepted: true,
          privacyConsent: true,
          fullName: 'Email Changer',
          email,
          password: PASSWORD,
        })
        .expect(201),
    );
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    mail = app.get(MailService);
    db = createPrismaClient(process.env.DATABASE_URL);
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  it('changes the email only after the code sent to the new address', async () => {
    const cookie = await register('old.address@example.test');
    const other = cookieOf(
      await http()
        .post('/api/v1/auth/login')
        .send({ email: 'old.address@example.test', password: PASSWORD })
        .expect(200),
    );
    await http()
      .post('/api/v1/auth/email/change')
      .set('Cookie', cookie)
      .send({ newEmail: 'New.Address@Example.test', password: PASSWORD })
      .expect(202);
    // Nothing changes until the code comes back.
    const before = await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(200);
    expect(before.body.email).toBe('old.address@example.test');

    const code = lastCode('new.address@example.test');
    const res = await http()
      .post('/api/v1/auth/email/change/confirm')
      .set('Cookie', cookie)
      .send({ code })
      .expect(200);
    expect(res.body.email).toBe('new.address@example.test');

    const me = await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(200);
    expect(me.body).toMatchObject({ email: 'new.address@example.test', emailVerified: true });
    // Other sessions are signed out; the old address is told.
    await http().get('/api/v1/auth/me').set('Cookie', other).expect(401);
    expect(lastMail('old.address@example.test')?.subject).toMatch(/was changed/);
    await http()
      .post('/api/v1/auth/login')
      .send({ email: 'new.address@example.test', password: PASSWORD })
      .expect(200);
    await http()
      .post('/api/v1/auth/login')
      .send({ email: 'old.address@example.test', password: PASSWORD })
      .expect(401);

    const user = await db.user.findUniqueOrThrow({ where: { email: 'new.address@example.test' } });
    const log = await db.auditLog.findFirst({
      where: { entityId: user.id, action: 'user.email_changed' },
    });
    expect(log?.before).toEqual({ email: 'old.address@example.test' });
    expect(log?.after).toEqual({ email: 'new.address@example.test' });
  });

  it('needs the current password and a free address', async () => {
    const cookie = await register('second.user@example.test');
    await register('taken.address@example.test');
    await http()
      .post('/api/v1/auth/email/change')
      .set('Cookie', cookie)
      .send({ newEmail: 'fresh@example.test', password: 'wrong-password-123' })
      .expect(401);
    await http()
      .post('/api/v1/auth/email/change')
      .set('Cookie', cookie)
      .send({ newEmail: 'taken.address@example.test', password: PASSWORD })
      .expect(409);
    await http()
      .post('/api/v1/auth/email/change')
      .set('Cookie', cookie)
      .send({ newEmail: 'second.user@example.test', password: PASSWORD })
      .expect(400);
    await http()
      .post('/api/v1/auth/email/change')
      .send({ newEmail: 'fresh@example.test', password: PASSWORD })
      .expect(401);
  });

  it('rejects a wrong code, and the email-verification code cannot be reused for it', async () => {
    const cookie = await register('third.user@example.test');
    await http()
      .post('/api/v1/auth/email/change')
      .set('Cookie', cookie)
      .send({ newEmail: 'third.new@example.test', password: PASSWORD })
      .expect(202);
    const signupCode = lastCode('third.user@example.test');
    const right = lastCode('third.new@example.test');
    const wrong = right === '000000' ? '111111' : '000000';
    await http()
      .post('/api/v1/auth/email/change/confirm')
      .set('Cookie', cookie)
      .send({ code: wrong })
      .expect(400);
    if (signupCode !== right) {
      await http()
        .post('/api/v1/auth/email/change/confirm')
        .set('Cookie', cookie)
        .send({ code: signupCode })
        .expect(400);
    }
    const row = await db.verificationCode.findFirstOrThrow({
      where: { purpose: 'EMAIL_CHANGE', target: 'third.new@example.test' },
    });
    expect(row.attempts).toBeGreaterThanOrEqual(1);
    const me = await http().get('/api/v1/auth/me').set('Cookie', cookie).expect(200);
    expect(me.body.email).toBe('third.user@example.test');
  });
});
