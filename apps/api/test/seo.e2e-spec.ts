import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createPrismaClient, type PrismaClient } from '@doctordm/database';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/common/config/env';

const PASSWORD = 'correct-horse-battery';

describe('Search integrations (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  const http = () => request(app.getHttpServer());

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
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    const raw = res.headers['set-cookie'] as unknown as string[];
    return raw.find((x) => x.startsWith('ddm_session='))!.split(';')[0]!;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    db = createPrismaClient(process.env.DATABASE_URL);
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  it('is closed to anonymous users and to staff without settings.manage', async () => {
    await http().get('/api/v1/admin/seo/settings').expect(401);
    const editor = await staffCookie('seo-editor@example.test', 'CONTENT_EDITOR');
    await http().get('/api/v1/admin/seo/settings').set('Cookie', editor).expect(403);
  });

  it('saves normalised settings, audits the change and creates the IndexNow key', async () => {
    const admin = await staffCookie('seo-admin@example.test', 'SUPER_ADMINISTRATOR');
    const empty = await http().get('/api/v1/admin/seo/settings').set('Cookie', admin).expect(200);
    expect(empty.body.settings.aiCrawlersAllowed).toBe(true);

    const saved = await http()
      .put('/api/v1/admin/seo/settings')
      .set('Cookie', admin)
      .send({
        googleSiteVerification: '<meta name="google-site-verification" content="abcDEF_123" />',
        bingSiteVerification: '0A1B2C3D',
        yandexVerification: '',
        ga4MeasurementId: 'g-test12345',
        clarityProjectId: 'abc123xyz',
        indexNowEnabled: true,
        aiCrawlersAllowed: false,
      })
      .expect(200);
    expect(saved.body.settings).toMatchObject({
      googleSiteVerification: 'abcDEF_123',
      ga4MeasurementId: 'G-TEST12345',
      aiCrawlersAllowed: false,
    });

    const audit = await db.auditLog.findFirst({ where: { action: 'settings.seo_updated' } });
    expect(audit).not.toBeNull();
    const state = await db.systemSetting.findUnique({ where: { key: 'seo.indexnow' } });
    expect((state?.value as { key: string }).key).toMatch(/^[a-f0-9]{32}$/);
  });

  it('rejects markup in verification fields', async () => {
    const admin = await staffCookie('seo-admin2@example.test', 'SUPER_ADMINISTRATOR');
    await http()
      .put('/api/v1/admin/seo/settings')
      .set('Cookie', admin)
      .send({ googleSiteVerification: '"><script>alert(1)</script>' })
      .expect(400);
    // Field-level messages reach the form.
    const bad = await http()
      .put('/api/v1/admin/seo/settings')
      .set('Cookie', admin)
      .send({ ga4MeasurementId: 'UA-1234-1' })
      .expect(400);
    expect(bad.body.details.issues).toEqual([
      { path: ['ga4MeasurementId'], message: 'A GA4 Measurement ID looks like G-ABC123XYZ' },
    ]);
  });

  it('does not submit anything without SITE_URL', async () => {
    const admin = await staffCookie('seo-admin3@example.test', 'SUPER_ADMINISTRATOR');
    const res = await http()
      .post('/api/v1/admin/seo/indexnow')
      .set('Cookie', admin)
      .send({})
      .expect(200);
    expect(res.body).toEqual({ siteUrl: null, result: null });
  });
});
