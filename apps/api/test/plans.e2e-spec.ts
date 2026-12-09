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

describe('Pro plan, upgrade requests and enquiries (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;
  let doctor: { id: string; slug: string };
  let hospital: { id: string; slug: string };
  let owner: string;
  let manager: string;
  let stranger: string;
  let hospitalOwner: string;
  let hospitalEditor: string;
  let finance: string;
  let support: string;
  let verifier: string;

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
  const enquiry = (over: Record<string, unknown> = {}) => ({
    subjectType: 'professional',
    slug: doctor.slug,
    name: 'Sample Visitor',
    email: 'visitor@example.test',
    message: 'Do you see patients on Saturday mornings?',
    consent: true,
    ...over,
  });
  const me = (path: string) => `/api/v1/me/professionals/${doctor.id}/${path}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    mail = app.get(MailService);
    db = createPrismaClient(process.env.DATABASE_URL);

    // Records no other suite touches (others pick from the start of the alphabet).
    doctor = await db.professional.findFirstOrThrow({
      where: { accountUsers: { none: {} }, visibility: 'PUBLIC', recordStatus: 'ACTIVE' },
      orderBy: { slug: 'desc' },
      select: { id: true, slug: true },
    });
    hospital = await db.institution.findFirstOrThrow({
      where: { type: 'HOSPITAL', accountUsers: { none: {} }, visibility: 'PUBLIC' },
      orderBy: { slug: 'desc' },
      select: { id: true, slug: true },
    });

    const o = await login('plans.owner@example.test');
    const m = await login('plans.manager@example.test');
    await db.professionalAccountUser.createMany({
      data: [
        { userId: o.userId, professionalId: doctor.id, role: 'OWNER' },
        { userId: m.userId, professionalId: doctor.id, role: 'MANAGER' },
      ],
    });
    owner = o.cookie;
    manager = m.cookie;
    stranger = (await login('plans.stranger@example.test')).cookie;

    const ho = await login('plans.hospital.owner@example.test');
    const he = await login('plans.hospital.editor@example.test');
    await db.institutionAccountUser.createMany({
      data: [
        { userId: ho.userId, institutionId: hospital.id, role: 'OWNER' },
        { userId: he.userId, institutionId: hospital.id, role: 'EDITOR' },
      ],
    });
    hospitalOwner = ho.cookie;
    hospitalEditor = he.cookie;

    finance = (await login('plans.finance@example.test', 'FINANCE_ADMINISTRATOR')).cookie;
    support = (await login('plans.support@example.test', 'CUSTOMER_SUPPORT_EXECUTIVE')).cookie;
    verifier = (await login('plans.verifier@example.test', 'VERIFICATION_EXECUTIVE')).cookie;
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  it('starts every account on Free with the enquiry inbox locked', async () => {
    const plan = await http().get(me('plan')).set('Cookie', owner).expect(200);
    expect(plan.body).toMatchObject({ plan: 'FREE', subscription: null, canRequestUpgrade: true });
    const inbox = await http().get(me('enquiries')).set('Cookie', owner).expect(200);
    expect(inbox.body).toEqual({ locked: true, enquiries: [] });
  });

  it('hides plan and enquiries from people who do not manage the profile', async () => {
    await http().get(me('plan')).set('Cookie', stranger).expect(404);
    await http().get(me('enquiries')).set('Cookie', stranger).expect(404);
    await http().get(me('plan')).expect(401);
  });

  it('refuses public enquiries to a Free profile', async () => {
    await http().post('/api/v1/enquiries').send(enquiry()).expect(404);
  });

  it('lets only the owner request an upgrade, once', async () => {
    const managerPlan = await http().get(me('plan')).set('Cookie', manager).expect(200);
    expect(managerPlan.body.canRequestUpgrade).toBe(false);
    await http().post(me('upgrade-requests')).set('Cookie', manager).send({}).expect(403);

    const res = await http()
      .post(me('upgrade-requests'))
      .set('Cookie', owner)
      .send({ contactPhone: '98765 43210', message: 'Please call after 5 pm.' })
      .expect(201);
    expect(res.body.status).toBe('PENDING');
    await http().post(me('upgrade-requests')).set('Cookie', owner).send({}).expect(409);

    const plan = await http().get(me('plan')).set('Cookie', owner).expect(200);
    expect(plan.body.plan).toBe('FREE');
    expect(plan.body.pendingRequest.id).toBe(res.body.id);
    const log = await db.auditLog.findFirst({
      where: { action: 'upgrade_request.created', entityId: res.body.id },
    });
    expect(log).not.toBeNull();
  });

  it('lets only finance staff approve, which activates Pro', async () => {
    await http().get('/api/v1/admin/upgrade-requests').set('Cookie', verifier).expect(403);
    await http().get('/api/v1/admin/upgrade-requests').set('Cookie', owner).expect(403);

    const queue = await http()
      .get('/api/v1/admin/upgrade-requests')
      .set('Cookie', finance)
      .expect(200);
    const item = queue.body.find(
      (r: { subject: { slug: string } }) => r.subject.slug === doctor.slug,
    );
    expect(item).toMatchObject({ status: 'PENDING', contactPhone: '+919876543210' });

    await http()
      .post(`/api/v1/admin/upgrade-requests/${item.id}/decision`)
      .set('Cookie', finance)
      .send({ action: 'REJECT' })
      .expect(400);
    const approved = await http()
      .post(`/api/v1/admin/upgrade-requests/${item.id}/decision`)
      .set('Cookie', finance)
      .send({ action: 'APPROVE', endsAt: '2099-12-31', note: 'Annual, invoiced offline.' })
      .expect(200);
    expect(approved.body.status).toBe('APPROVED');
    await http()
      .post(`/api/v1/admin/upgrade-requests/${item.id}/decision`)
      .set('Cookie', finance)
      .send({ action: 'APPROVE' })
      .expect(409);

    const plan = await http().get(me('plan')).set('Cookie', owner).expect(200);
    expect(plan.body).toMatchObject({ plan: 'PRO', pendingRequest: null });
    expect(plan.body.features).toContain('enquiries');
    expect(mail.outbox.at(-1)).toMatchObject({
      to: 'plans.owner@example.test',
      subject: 'Your DoctorDM Pro plan is active',
    });
    expect(
      await db.auditLog.count({
        where: { action: 'subscription.activated', entityId: approved.body.subscriptionId },
      }),
    ).toBe(1);
  });

  it('accepts enquiries to a Pro profile and holds them for staff review', async () => {
    await http()
      .post('/api/v1/enquiries')
      .send(enquiry({ consent: false }))
      .expect(400);
    await http()
      .post('/api/v1/enquiries')
      .send(enquiry({ message: 'short' }))
      .expect(400);
    await http().post('/api/v1/enquiries').send(enquiry()).expect(202);

    // Honeypot: looks accepted, stores nothing.
    const before = await db.enquiry.count();
    await http()
      .post('/api/v1/enquiries')
      .send(enquiry({ website: 'http://spam.example' }))
      .expect(202);
    expect(await db.enquiry.count()).toBe(before);

    const inbox = await http().get(me('enquiries')).set('Cookie', owner).expect(200);
    expect(inbox.body).toEqual({ locked: false, enquiries: [] });
  });

  it('delivers an enquiry only after staff screen it', async () => {
    await http().get('/api/v1/admin/enquiries').set('Cookie', finance).expect(403);
    const queue = await http().get('/api/v1/admin/enquiries').set('Cookie', support).expect(200);
    const item = queue.body.find(
      (e: { subject: { slug: string } }) => e.subject.slug === doctor.slug,
    );
    expect(item).toMatchObject({ status: 'PENDING_REVIEW', senderName: 'Sample Visitor' });

    await http()
      .post(`/api/v1/admin/enquiries/${item.id}/decision`)
      .set('Cookie', support)
      .send({ action: 'DELIVER' })
      .expect(200);
    await http()
      .post(`/api/v1/admin/enquiries/${item.id}/decision`)
      .set('Cookie', support)
      .send({ action: 'DECLINE', reason: 'Spam' })
      .expect(409);

    const inbox = await http().get(me('enquiries')).set('Cookie', manager).expect(200);
    expect(inbox.body.enquiries).toHaveLength(1);
    expect(inbox.body.enquiries[0]).toMatchObject({
      senderEmail: 'visitor@example.test',
      message: 'Do you see patients on Saturday mornings?',
    });

    // Both people who manage the profile are told; the email does not carry the message.
    const notices = mail.outbox.filter((x) => x.subject === 'New enquiry on DoctorDM');
    expect(notices.map((x) => x.to).sort()).toEqual([
      'plans.manager@example.test',
      'plans.owner@example.test',
    ]);
    expect(notices.every((x) => !x.text.includes('Saturday'))).toBe(true);
    expect(
      await db.auditLog.count({ where: { action: 'enquiry.delivered', entityId: item.id } }),
    ).toBe(1);
  });

  it('declines with a reason and never shows declined enquiries to the account', async () => {
    await http()
      .post('/api/v1/enquiries')
      .send(enquiry({ message: 'Buy cheap backlinks for your clinic website today!' }))
      .expect(202);
    const queue = await http().get('/api/v1/admin/enquiries').set('Cookie', support).expect(200);
    const item = queue.body.find((e: { message: string }) => e.message.startsWith('Buy cheap'));
    await http()
      .post(`/api/v1/admin/enquiries/${item.id}/decision`)
      .set('Cookie', support)
      .send({ action: 'DECLINE' })
      .expect(400);
    await http()
      .post(`/api/v1/admin/enquiries/${item.id}/decision`)
      .set('Cookie', support)
      .send({ action: 'DECLINE', reason: 'Spam' })
      .expect(200);
    const inbox = await http().get(me('enquiries')).set('Cookie', owner).expect(200);
    expect(inbox.body.enquiries).toHaveLength(1);
  });

  it('locks the form again when staff cancel Pro, but keeps delivered enquiries readable', async () => {
    const sub = await db.subscription.findFirstOrThrow({
      where: { professionalId: doctor.id, status: 'ACTIVE' },
    });
    await http()
      .post(`/api/v1/admin/subscriptions/${sub.id}/cancel`)
      .set('Cookie', support)
      .send({})
      .expect(403);
    await http()
      .post(`/api/v1/admin/subscriptions/${sub.id}/cancel`)
      .set('Cookie', finance)
      .send({ note: 'Requested by owner.' })
      .expect(200);
    const plan = await http().get(me('plan')).set('Cookie', owner).expect(200);
    expect(plan.body.plan).toBe('FREE');
    await http().post('/api/v1/enquiries').send(enquiry()).expect(404);
    const inbox = await http().get(me('enquiries')).set('Cookie', owner).expect(200);
    expect(inbox.body.locked).toBe(true);
    expect(inbox.body.enquiries).toHaveLength(1);
  });

  it('applies the same rules to clinics and hospitals', async () => {
    const base = `/api/v1/me/institutions/${hospital.id}`;
    const plan = await http().get(`${base}/plan`).set('Cookie', hospitalEditor).expect(200);
    expect(plan.body).toMatchObject({ plan: 'FREE', canRequestUpgrade: false });
    await http().get(`${base}/enquiries`).set('Cookie', hospitalEditor).expect(403);
    await http()
      .post(`${base}/upgrade-requests`)
      .set('Cookie', hospitalEditor)
      .send({})
      .expect(403);

    await http()
      .post('/api/v1/enquiries')
      .send(enquiry({ subjectType: 'institution', slug: hospital.slug }))
      .expect(404);
    await http().post(`${base}/upgrade-requests`).set('Cookie', hospitalOwner).send({}).expect(201);
    const queue = await http()
      .get('/api/v1/admin/upgrade-requests')
      .set('Cookie', finance)
      .expect(200);
    const item = queue.body.find(
      (r: { subject: { slug: string } }) => r.subject.slug === hospital.slug,
    );
    await http()
      .post(`/api/v1/admin/upgrade-requests/${item.id}/decision`)
      .set('Cookie', finance)
      .send({ action: 'APPROVE' })
      .expect(200);
    await http()
      .post('/api/v1/enquiries')
      .send(enquiry({ subjectType: 'institution', slug: hospital.slug }))
      .expect(202);
    const inbox = await http().get(`${base}/enquiries`).set('Cookie', hospitalOwner).expect(200);
    expect(inbox.body.locked).toBe(false);
  });

  it('enforces one subject per enquiry and one active subscription per account in the database', async () => {
    const plan = await db.plan.findUniqueOrThrow({ where: { code: 'PRO' } });
    await expect(
      db.subscription.create({
        data: { planId: plan.id, institutionId: hospital.id, status: 'ACTIVE' },
      }),
    ).rejects.toThrow();
    await expect(
      db.enquiry.create({
        data: {
          professionalId: doctor.id,
          institutionId: hospital.id,
          senderName: 'X',
          senderEmail: 'x@example.test',
          message: 'Exactly one subject please',
          consentAt: new Date(),
        },
      }),
    ).rejects.toThrow();
  });
});
