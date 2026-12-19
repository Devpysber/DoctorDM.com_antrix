import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createPrismaClient, type PrismaClient } from '@doctordm/database';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/common/config/env';

describe('Listing phone numbers need a login (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let slug: string;
  let phone: string;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    db = createPrismaClient(process.env.DATABASE_URL);
    const branch = await db.institutionBranch.findFirstOrThrow({
      where: { deletedAt: null, institution: { visibility: 'PUBLIC', recordStatus: 'ACTIVE' } },
      orderBy: { id: 'asc' },
      include: { institution: { select: { slug: true } } },
    });
    phone = branch.phone ?? '+919800000001';
    if (!branch.phone) {
      await db.institutionBranch.update({ where: { id: branch.id }, data: { phone } });
    }
    slug = branch.institution.slug;
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  it('refuses anonymous visitors and shows the number once signed in', async () => {
    await http().get(`/api/v1/contact/institution/${slug}`).expect(401);
    const res = await http()
      .post('/api/v1/auth/register')
      .send({
        termsAccepted: true,
        privacyConsent: true,
        fullName: 'Patient',
        email: 'contact.viewer@example.test',
        password: 'long-enough-pw',
      })
      .expect(201);
    const cookie = (res.headers['set-cookie'] as unknown as string[])
      .find((c) => c.startsWith('ddm_session='))!
      .split(';')[0]!;
    const ok = await http()
      .get(`/api/v1/contact/institution/${slug}`)
      .set('Cookie', cookie)
      .expect(200);
    expect(ok.body.phones.map((p: { phone: string }) => p.phone)).toContain(phone);
    await http()
      .get('/api/v1/contact/institution/no-such-listing')
      .set('Cookie', cookie)
      .expect(404);
  });
});
