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
const HOUR = 3_600_000;

describe('Report and privacy requests (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;
  let slug: string;
  let reviewer: string;
  let support: string;

  const http = () => request(app.getHttpServer());
  async function login(email: string, role?: string) {
    const r = role ? await db.role.findUniqueOrThrow({ where: { code: role } }) : null;
    await db.user.create({
      data: {
        email,
        fullName: 'Test User',
        emailVerifiedAt: new Date(),
        passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
        ...(r ? { roles: { create: { roleId: r.id } } } : {}),
      },
    });
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    const raw = res.headers['set-cookie'] as unknown as string[];
    return raw.find((c) => c.startsWith('ddm_session='))!.split(';')[0]!;
  }
  const body = (over: Record<string, unknown> = {}) => ({
    type: 'LISTING_REMOVAL',
    subjectType: 'institution',
    slug,
    name: 'Sample Requester',
    email: 'requester@example.test',
    details: 'This is my clinic and I would like it taken down.',
    ...over,
  });
  const send = (over?: Record<string, unknown>) => http().post('/api/v1/requests').send(body(over));
  const find = (reference: string) => db.privacyRequest.findUniqueOrThrow({ where: { reference } });

  beforeAll(async () => {
    process.env.MAIL_REPLY_TO = 'desk@example.test';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    mail = app.get(MailService);
    db = createPrismaClient(process.env.DATABASE_URL);
    slug = (
      await db.institution.findFirstOrThrow({
        where: { visibility: 'PUBLIC', recordStatus: 'ACTIVE', deletedAt: null },
        select: { slug: true },
      })
    ).slug;
    reviewer = await login('requests.reviewer@example.test', 'COMPLIANCE_REVIEWER');
    support = await login('requests.support@example.test', 'CUSTOMER_SUPPORT_EXECUTIVE');
  });

  afterAll(async () => {
    delete process.env.MAIL_REPLY_TO;
    await db.$disconnect();
    await app.close();
  });

  it('stores a request with a reference and due date, and emails both sides', async () => {
    const { reference } = (await send().expect(202)).body;
    expect(reference).toMatch(/^DDM-REQ-[2-9A-HJ-NP-Z]{8}$/);
    const row = await find(reference);
    expect(row).toMatchObject({ type: 'LISTING_REMOVAL', status: 'PENDING', userId: null });
    expect(row.institutionId).not.toBeNull();
    expect(row.dueAt.getTime() - row.createdAt.getTime()).toBeCloseTo(7 * 24 * HOUR, -5);
    const mails = mail.outbox.filter((m) => m.subject.includes(reference));
    expect(mails.map((m) => m.to).sort()).toEqual(['desk@example.test', 'requester@example.test']);
    // Staff email carries no personal data.
    expect(mails.find((m) => m.to === 'desk@example.test')!.text).not.toContain('requester@');
  });

  it('gives complaints about unlawful content 36 hours', async () => {
    const { reference } = (await send({ type: 'CONTENT_COMPLAINT' }).expect(202)).body;
    const row = await find(reference);
    expect(row.dueAt.getTime() - row.createdAt.getTime()).toBeCloseTo(36 * HOUR, -5);
  });

  it('links a request to an account only for that account’s own email', async () => {
    const cookie = await login('requests.member@example.test');
    const own = await http()
      .post('/api/v1/requests')
      .set('Cookie', cookie)
      .send(body({ type: 'ERASURE', email: 'requests.member@example.test' }))
      .expect(202);
    expect((await find(own.body.reference)).userId).not.toBeNull();
    const other = await http().post('/api/v1/requests').set('Cookie', cookie).send(body());
    expect((await find(other.body.reference)).userId).toBeNull();
  });

  it('rejects unknown listings and cross-site posts, and drops bot submissions', async () => {
    await send({ slug: 'no-such-listing' }).expect(404);
    await send({ details: 'short' }).expect(400);
    await http()
      .post('/api/v1/requests')
      .set('Origin', 'https://evil.example')
      .send(body())
      .expect(403);
    const before = await db.privacyRequest.count();
    await send({ website: 'http://spam.example' }).expect(202);
    expect(await db.privacyRequest.count()).toBe(before);
  });

  it('lets only compliance staff see and answer requests, once, with an audit entry', async () => {
    const { reference } = (await send().expect(202)).body;
    const { id } = await find(reference);
    await http().get('/api/v1/admin/requests').expect(401);
    await http().get('/api/v1/admin/requests').set('Cookie', support).expect(403);
    const list = await http().get('/api/v1/admin/requests').set('Cookie', reviewer).expect(200);
    expect(list.body.find((r: { id: string }) => r.id === id)).toMatchObject({
      reference,
      subject: { kind: 'institution', slug },
    });
    const decide = (cookie: string, json: object) =>
      http().post(`/api/v1/admin/requests/${id}/decision`).set('Cookie', cookie).send(json);
    await decide(support, { action: 'DONE', note: 'Removed.' }).expect(403);
    await decide(reviewer, { action: 'DONE' }).expect(400);
    await decide(reviewer, { action: 'DONE', note: 'Your listing is hidden.' }).expect(200);
    await decide(reviewer, { action: 'DECLINE', note: 'Changed my mind' }).expect(409);
    const answer = [...mail.outbox].reverse().find((m) => m.to === 'requester@example.test')!;
    expect(answer.text).toContain('Your listing is hidden.');
    const log = await db.auditLog.findFirstOrThrow({ where: { entityId: id } });
    expect(log.action).toBe('request.done');
    expect(JSON.stringify(log)).not.toContain('requester@');
  });

  it('hides and restores the listing a request is about, with audit entries', async () => {
    const { reference } = (await send().expect(202)).body;
    const { id, institutionId } = await find(reference);
    const hide = (cookie: string, hidden: boolean, on = id) =>
      http()
        .post(`/api/v1/admin/requests/${on}/listing-visibility`)
        .set('Cookie', cookie)
        .send({ hidden });
    const visibility = async () =>
      (await db.institution.findUniqueOrThrow({ where: { id: institutionId! } })).visibility;
    await hide(support, true).expect(403);
    await hide(reviewer, true).expect(200);
    expect(await visibility()).toBe('HIDDEN');
    await send().expect(404);
    await hide(reviewer, false).expect(200);
    expect(await visibility()).toBe('PUBLIC');
    const actions = await db.auditLog.findMany({
      where: { entityId: institutionId!, action: { in: ['listing.hidden', 'listing.shown'] } },
    });
    expect(actions).toHaveLength(2);
    const general = await send({ subjectType: undefined, slug: undefined, type: 'ACCESS' });
    await hide(reviewer, true, (await find(general.body.reference)).id).expect(409);
  });
});
