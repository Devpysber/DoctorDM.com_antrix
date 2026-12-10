import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createPrismaClient, type PrismaClient } from '@doctordm/database';
import * as argon2 from 'argon2';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/common/config/env';
import { MailService } from '../src/mail/mail.service';
import { AutomationsService } from '../src/sales/automations.service';

const PASSWORD = 'correct-horse-battery';
const BROWSER =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36';

describe('WhatsApp leads, traffic and the sales CRM (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;
  let automations: AutomationsService;
  let admin: string;
  let adminId: string;
  let kinjal: string;
  let kinjalId: string;
  let ruti: string;
  let rutiId: string;
  let outsider: string;
  // Two listings made for this suite: one in Kinjal's and Ruti's city, one elsewhere.
  let hospital: { id: string; slug: string; prospectId?: string };
  let elsewhere: { id: string; slug: string };
  let cityId: string;
  let otherCityId: string;
  let n = 0;
  const phone = () => `97${String(12345600 + ++n).padStart(8, '0')}`;

  const http = () => request(app.getHttpServer());
  const cookieOf = (res: request.Response) => {
    const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
    const c = raw?.find((x) => x.startsWith('ddm_session='));
    if (!c) throw new Error('No session cookie');
    return c.split(';')[0]!;
  };
  const signIn = async (email: string, password = PASSWORD) =>
    cookieOf(await http().post('/api/v1/auth/login').send({ email, password }).expect(200));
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
    return { cookie: await signIn(email), userId: user.id };
  }
  async function makeHospital(slug: string, city: string, email: string | null) {
    const template = await db.address.findFirstOrThrow({ where: { cityId: city } });
    return db.institution.create({
      data: {
        slug,
        name: `[SAMPLE] ${slug}`,
        type: 'HOSPITAL',
        isSample: true,
        branches: {
          create: {
            name: 'Main',
            slug: 'main',
            isMain: true,
            phone: '+91 98200 11111',
            email,
            address: {
              create: {
                line1: '[SAMPLE] 1 Test Road',
                cityId: template.cityId,
                stateId: template.stateId,
                countryId: template.countryId,
                postalCode: template.postalCode,
              },
            },
          },
        },
      },
      select: { id: true, slug: true },
    });
  }
  const waLead = (over: Record<string, unknown> = {}) => ({
    subjectType: 'institution',
    slug: hospital.slug,
    name: 'Sample Patient',
    phone: phone(),
    need: 'Knee consultation next week',
    pagePath: `/hospital/${hospital.slug}/`,
    consent: true,
    ...over,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app, loadEnv());
    await app.init();
    mail = app.get(MailService);
    automations = app.get(AutomationsService);
    db = createPrismaClient(process.env.DATABASE_URL);
    const cities = await db.address.findMany({
      distinct: ['cityId'],
      take: 2,
      select: { cityId: true },
    });
    cityId = cities[0]!.cityId;
    otherCityId = cities[1]!.cityId;
    hospital = await makeHospital('sales-e2e-hospital', cityId, 'frontdesk@sales-e2e.example.test');
    elsewhere = await makeHospital('sales-e2e-elsewhere', otherCityId, null);
    const a = await login('sales.admin@example.test', 'SUPER_ADMINISTRATOR');
    admin = a.cookie;
    adminId = a.userId;
    outsider = (await login('sales.outsider@example.test', 'VERIFICATION_EXECUTIVE')).cookie;
  });

  afterAll(async () => {
    delete process.env.WHATSAPP_APP_SECRET;
    delete process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
    await db.$disconnect();
    await app.close();
  });

  // ── Team and logins ─────────────────────────────────────────────────────────────

  it('creates logins for the sales team with a one-time password they can change', async () => {
    const k = await http()
      .post('/api/v1/sales/team')
      .set('Cookie', admin)
      .send({ email: 'Kinjal@Example.test', fullName: 'Kinjal' })
      .expect(201);
    expect(k.body).toMatchObject({ created: true, email: 'kinjal@example.test' });
    expect(k.body.oneTimePassword).toMatch(/^[\w-]{12}$/);
    kinjalId = k.body.id;
    const first = await signIn('kinjal@example.test', k.body.oneTimePassword);
    await http()
      .post('/api/v1/auth/password')
      .set('Cookie', first)
      .send({ currentPassword: 'wrong-password', newPassword: PASSWORD })
      .expect(400);
    await http()
      .post('/api/v1/auth/password')
      .set('Cookie', first)
      .send({ currentPassword: k.body.oneTimePassword, newPassword: PASSWORD })
      .expect(200);
    kinjal = await signIn('kinjal@example.test');

    // Ruti already has a DoctorDM login: the role is granted, no password is made.
    const existing = await login('ruti@example.test');
    rutiId = existing.userId;
    const r = await http()
      .post('/api/v1/sales/team')
      .set('Cookie', admin)
      .send({ email: 'ruti@example.test', fullName: 'Ruti' })
      .expect(201);
    expect(r.body).toMatchObject({ created: false, oneTimePassword: null });
    ruti = await signIn('ruti@example.test');

    // Nobody changes their own roles; non-managers cannot add people.
    await http()
      .post('/api/v1/sales/team')
      .set('Cookie', admin)
      .send({ email: 'sales.admin@example.test', fullName: 'Me' })
      .expect(403);
    await http()
      .post('/api/v1/sales/team')
      .set('Cookie', kinjal)
      .send({ email: 'x@example.test', fullName: 'X' })
      .expect(403);
    const audit = await db.auditLog.count({
      where: { entityId: kinjalId, action: 'user.created_with_role' },
    });
    expect(audit).toBe(1);
  });

  it('assigns cities, overlapping allowed', async () => {
    await http()
      .put(`/api/v1/sales/team/${kinjalId}/cities`)
      .set('Cookie', admin)
      .send({ cityIds: [cityId] })
      .expect(200);
    const team = await http()
      .put(`/api/v1/sales/team/${rutiId}/cities`)
      .set('Cookie', admin)
      .send({ cityIds: [cityId, otherCityId] })
      .expect(200);
    const k = team.body.find((m: { id: string }) => m.id === kinjalId);
    expect(k.cities.map((c: { id: string }) => c.id)).toEqual([cityId]);
    await http()
      .put(`/api/v1/sales/team/${kinjalId}/cities`)
      .set('Cookie', admin)
      .send({ cityIds: ['00000000-0000-4000-8000-000000000000'] })
      .expect(400);
    await http()
      .put(`/api/v1/sales/team/${adminId}/cities`)
      .set('Cookie', admin)
      .send({ cityIds: [cityId] })
      .expect(404);
  });

  // ── WhatsApp button ─────────────────────────────────────────────────────────────

  it('hides WhatsApp until a number is saved, then validates and saves it', async () => {
    await http().post('/api/v1/whatsapp/leads').send(waLead()).expect(503);
    await http()
      .put('/api/v1/sales/settings')
      .set('Cookie', admin)
      .send({ whatsappNumber: 'not a number' })
      .expect(400);
    const s = await http()
      .put('/api/v1/sales/settings')
      .set('Cookie', admin)
      .send({ whatsappNumber: '+91 99999 00000' })
      .expect(200);
    expect(s.body.settings.whatsappNumber).toBe('919999900000');
    expect(s.body.ai).toMatchObject({ configured: false });
    expect(s.body.emailSending).toBe(false); // no SMTP in tests
    await http().put('/api/v1/sales/settings').set('Cookie', kinjal).send({}).expect(403);
  });

  it('turns a WhatsApp click into a patient contact and a lead for the listing', async () => {
    const body = waLead();
    const res = await http().post('/api/v1/whatsapp/leads').send(body).expect(202);
    expect(res.body.ref).toMatch(/^DDM-[2-9A-HJ-NP-Z]{6}$/);
    expect(res.body.url).toMatch(/^https:\/\/wa\.me\/919999900000\?text=/);
    const text = decodeURIComponent(res.body.url.split('text=')[1]);
    expect(text).toContain(hospital.slug);
    expect(text).toContain(res.body.ref);
    expect(text).not.toContain('[SAMPLE]');

    const lead = await db.lead.findUniqueOrThrow({
      where: { refCode: res.body.ref },
      include: { contact: true },
    });
    expect(lead).toMatchObject({
      source: 'WHATSAPP',
      institutionId: hospital.id,
      patientPhone: `+91${body.phone}`,
      pagePath: `/hospital/${hospital.slug}/`,
      status: 'NEW',
    });
    expect(lead.contact).toMatchObject({
      phone: `+91${body.phone}`,
      leadCount: 1,
      firstSource: 'WHATSAPP',
    });

    // Same person again: same contact, two leads.
    await http()
      .post('/api/v1/whatsapp/leads')
      .send({ ...body, need: '' })
      .expect(202);
    const contact = await db.patientContact.findUniqueOrThrow({
      where: { phone: `+91${body.phone}` },
    });
    expect(contact.leadCount).toBe(2);

    // The listing's prospect logs it.
    const prospect = await db.salesProspect.findUniqueOrThrow({
      where: { institutionId: hospital.id },
      include: { activities: true },
    });
    hospital.prospectId = prospect.id;
    expect(prospect.cityId).toBe(cityId);
    expect(prospect.activities.filter((a) => a.type === 'SYSTEM')).toHaveLength(2);
    expect(prospect.score).toBeGreaterThan(30);
  });

  it('takes general WhatsApp enquiries without a listing, and shows them to staff', async () => {
    const res = await http()
      .post('/api/v1/whatsapp/leads')
      .send(waLead({ subjectType: undefined, slug: undefined, pagePath: '/' }))
      .expect(202);
    const lead = await db.lead.findUniqueOrThrow({ where: { refCode: res.body.ref } });
    expect(lead.institutionId).toBeNull();
    expect(lead.professionalId).toBeNull();
    const queue = await http()
      .get('/api/v1/admin/leads?status=general')
      .set('Cookie', admin)
      .expect(200);
    const row = queue.body.find((r: { refCode: string }) => r.refCode === res.body.ref);
    expect(row).toMatchObject({ source: 'WHATSAPP', subject: null });
    // The other filters still work with listing-less leads around.
    await http().get('/api/v1/admin/leads?status=all').set('Cookie', admin).expect(200);
  });

  it('rejects bad WhatsApp requests and limits one number per day', async () => {
    await http()
      .post('/api/v1/whatsapp/leads')
      .send(waLead({ slug: 'no-such-listing' }))
      .expect(404);
    await http()
      .post('/api/v1/whatsapp/leads')
      .send(waLead({ consent: false }))
      .expect(400);
    await http()
      .post('/api/v1/whatsapp/leads')
      .send(waLead({ phone: '12345' }))
      .expect(400);
    await http()
      .post('/api/v1/whatsapp/leads')
      .set('Origin', 'https://evil.example')
      .send(waLead())
      .expect(403);
    // Honeypot: looks fine, stores nothing.
    const p = phone();
    await http()
      .post('/api/v1/whatsapp/leads')
      .send(waLead({ phone: p, website: 'x' }))
      .expect(202);
    expect(await db.lead.count({ where: { patientPhone: `+91${p}` } })).toBe(0);
    const q = phone();
    for (let i = 0; i < 5; i++)
      await http()
        .post('/api/v1/whatsapp/leads')
        .send(waLead({ phone: q }))
        .expect(202);
    await http()
      .post('/api/v1/whatsapp/leads')
      .send(waLead({ phone: q }))
      .expect(429);
  });

  it('links callback requests to the same patient contact', async () => {
    const p = phone();
    await http()
      .post('/api/v1/leads')
      .send({
        subjectType: 'institution',
        slug: hospital.slug,
        name: 'Sample Caller',
        phone: p,
        consent: true,
      })
      .expect(202);
    const lead = await db.lead.findFirstOrThrow({ where: { patientPhone: `+91${p}` } });
    expect(lead.source).toBe('CALLBACK');
    expect(lead.contactId).not.toBeNull();
  });

  // ── Traffic ─────────────────────────────────────────────────────────────────────

  it('counts real page views per listing, not bots or private pages', async () => {
    const day = async () =>
      (await db.listingStatsDaily.findMany({ where: { subjectId: hospital.id } })).reduce(
        (s, r) => ({ v: s.v + r.views, w: s.w + r.whatsappOpens }),
        { v: 0, w: 0 },
      );
    const path = `/hospital/${hospital.slug}/`;
    await http().post('/api/v1/track').set('User-Agent', BROWSER).send({ path }).expect(204);
    await http().post('/api/v1/track').set('User-Agent', BROWSER).send({ path }).expect(204);
    await http()
      .post('/api/v1/track')
      .set('User-Agent', BROWSER)
      .send({ path, event: 'whatsapp_open' })
      .expect(204);
    await http()
      .post('/api/v1/track')
      .set('User-Agent', 'Googlebot/2.1')
      .send({ path })
      .expect(204);
    await http()
      .post('/api/v1/track')
      .set('User-Agent', BROWSER)
      .send({ path: '/admin/crm/' })
      .expect(204);
    await http()
      .post('/api/v1/track')
      .set('User-Agent', BROWSER)
      .send({ path: 'https://x' })
      .expect(400);
    expect(await day()).toEqual({ v: 2, w: 1 });
    const home = await db.siteTrafficDaily.findMany({ where: { pageType: 'listing' } });
    expect(home.reduce((s, r) => s + r.views, 0)).toBeGreaterThanOrEqual(2);
    expect(await db.siteTrafficDaily.count({ where: { pageType: 'other' } })).toBe(0);
  });

  // ── CRM ─────────────────────────────────────────────────────────────────────────

  it('tells each salesperson the next calls in their cities, and why', async () => {
    await automations.runOnce(new Date(), { force: true });
    const next = await http().get('/api/v1/sales/next-calls').set('Cookie', kinjal).expect(200);
    expect(next.body.source).toBe('rules');
    expect(next.body.picks.length).toBeGreaterThan(0);
    expect(next.body.picks.length).toBeLessThanOrEqual(5);
    const top = next.body.picks[0];
    expect(top.id).toBe(hospital.prospectId);
    expect(top.why).toContain('patient enquir');
    expect(top.phone).toBe('+91 98200 11111');
    expect(top.leads30).toBeGreaterThanOrEqual(3);
    expect(top.views30).toBe(2);
    // Kinjal's cities only.
    const list = await http()
      .get('/api/v1/sales/prospects?view=all')
      .set('Cookie', kinjal)
      .expect(200);
    const ids = list.body.rows.map((r: { id: string }) => r.id);
    expect(ids).toContain(hospital.prospectId);
    const away = await db.salesProspect.findUniqueOrThrow({
      where: { institutionId: elsewhere.id },
    });
    const all = await http()
      .get(`/api/v1/sales/prospects?cityId=${otherCityId}`)
      .set('Cookie', kinjal)
      .expect(200);
    expect(all.body.total).toBe(0);
    await http().get(`/api/v1/sales/prospects/${away.id}`).set('Cookie', kinjal).expect(404);
    await http().get(`/api/v1/sales/prospects/${away.id}`).set('Cookie', ruti).expect(200);
    // Not on the sales team: no CRM at all.
    await http().get('/api/v1/sales/next-calls').set('Cookie', outsider).expect(403);
    await http().get('/api/v1/sales/next-calls').expect(401);
  });

  it('shows listing results without patient names or numbers', async () => {
    const d = await http()
      .get(`/api/v1/sales/prospects/${hospital.prospectId}`)
      .set('Cookie', kinjal)
      .expect(200);
    expect(d.body.results).toMatchObject({
      views30: 2,
      whatsappClicks30: 1,
      whatsappLeadsAll: 7,
      callbackLeadsAll: 1,
    });
    expect(d.body.listing.contacts[0]).toMatchObject({ phone: '+91 98200 11111' });
    const json = JSON.stringify(d.body);
    expect(json).not.toContain('Sample Patient');
    expect(json).not.toMatch(/\+9197\d{8}/);
  });

  it('logs calls, follow-ups and stage changes, and gives ownership to whoever calls first', async () => {
    const id = hospital.prospectId!;
    await http()
      .post(`/api/v1/sales/prospects/${id}/activities`)
      .set('Cookie', kinjal)
      .send({ type: 'CALL' })
      .expect(400);
    await http()
      .post(`/api/v1/sales/prospects/${id}/activities`)
      .set('Cookie', kinjal)
      .send({ type: 'CALL', outcome: 'NO_ANSWER', nextFollowUpAt: '2020-01-01T00:00:00Z' })
      .expect(400);
    const tomorrow = new Date(Date.now() + 24 * 3_600_000).toISOString();
    const r = await http()
      .post(`/api/v1/sales/prospects/${id}/activities`)
      .set('Cookie', kinjal)
      .send({
        type: 'CALL',
        outcome: 'INTERESTED',
        note: 'Wants a demo with the admin',
        nextFollowUpAt: tomorrow,
      })
      .expect(200);
    expect(r.body).toMatchObject({
      stage: 'INTERESTED',
      contactAttempts: 1,
      lastOutcome: 'INTERESTED',
    });
    expect(r.body.owner).toMatchObject({ id: kinjalId, name: 'Kinjal' });
    expect(new Date(r.body.nextFollowUpAt).toISOString()).toBe(tomorrow);
    expect(r.body.activities.map((a: { type: string }) => a.type).slice(0, 2)).toEqual([
      'STAGE_CHANGE',
      'CALL',
    ]);
    expect(
      await db.auditLog.count({
        where: { entityId: id, action: { in: ['sales.stage_changed', 'sales.prospect_owned'] } },
      }),
    ).toBe(2);

    // Ruti shares the city but Kinjal owns this one: it is not in Ruti's next calls.
    const next = await http().get('/api/v1/sales/next-calls').set('Cookie', ruti).expect(200);
    expect(next.body.picks.map((p: { id: string }) => p.id)).not.toContain(id);
    // A booked follow-up keeps it out of Kinjal's picks until it is due.
    const mine = await http().get('/api/v1/sales/next-calls').set('Cookie', kinjal).expect(200);
    expect(mine.body.picks.map((p: { id: string }) => p.id)).not.toContain(id);
    const me = await http().get('/api/v1/sales/me').set('Cookie', kinjal).expect(200);
    expect(me.body).toMatchObject({ callsToday: 1, connectedToday: 1, ownedOpen: 1 });
    const due = await http()
      .get('/api/v1/sales/prospects?view=mine')
      .set('Cookie', kinjal)
      .expect(200);
    expect(due.body.rows[0].id).toBe(id);
  });

  it('lets managers reassign, and only to sales staff', async () => {
    const id = hospital.prospectId!;
    await http()
      .post(`/api/v1/sales/prospects/${id}/assign`)
      .set('Cookie', kinjal)
      .send({ ownerId: rutiId })
      .expect(403);
    await http()
      .post(`/api/v1/sales/prospects/${id}/assign`)
      .set('Cookie', admin)
      .send({ ownerId: adminId })
      .expect(200);
    const outsiderId = (
      await db.user.findUniqueOrThrow({ where: { email: 'sales.outsider@example.test' } })
    ).id;
    await http()
      .post(`/api/v1/sales/prospects/${id}/assign`)
      .set('Cookie', admin)
      .send({ ownerId: outsiderId })
      .expect(400);
    const r = await http()
      .post(`/api/v1/sales/prospects/${id}/assign`)
      .set('Cookie', admin)
      .send({ ownerId: kinjalId })
      .expect(200);
    expect(r.body.owner.id).toBe(kinjalId);
  });

  it('drafts a WhatsApp pitch that quotes the listing results', async () => {
    const r = await http()
      .get(`/api/v1/sales/prospects/${hospital.prospectId}/pitch`)
      .set('Cookie', kinjal)
      .expect(200);
    expect(r.body.ai).toBe(false);
    expect(r.body.text).toContain('patients asked to be contacted by you');
    expect(r.body.text).toContain(`/claim-profile/clinic/${hospital.slug}/`);
    expect(r.body.whatsappUrl).toMatch(/^https:\/\/wa\.me\/919820011111\?text=/);
  });

  it('gives managers a dashboard of traffic, results per listing, pipeline and team', async () => {
    await http().get('/api/v1/sales/dashboard').set('Cookie', kinjal).expect(403);
    await http().get('/api/v1/sales/dashboard?days=12').set('Cookie', admin).expect(400);
    const d = await http().get('/api/v1/sales/dashboard?days=30').set('Cookie', admin).expect(200);
    expect(d.body.totals.whatsappLeads).toBeGreaterThanOrEqual(8);
    expect(d.body.totals.profileViews).toBeGreaterThanOrEqual(2);
    expect(d.body.traffic).toHaveLength(30);
    expect(d.body.leadsDaily.at(-1).whatsapp).toBeGreaterThanOrEqual(8);
    const row = d.body.topListings.find((r: { slug: string }) => r.slug === hospital.slug);
    expect(row).toMatchObject({
      views: 2,
      whatsappClicks: 1,
      stage: 'INTERESTED',
      owner: 'Kinjal',
    });
    expect(
      d.body.pipeline.find((p: { stage: string }) => p.stage === 'INTERESTED').count,
    ).toBeGreaterThanOrEqual(1);
    const k = d.body.team.find((m: { id: string }) => m.id === kinjalId);
    expect(k).toMatchObject({ calls7: 1, connected7: 1, openProspects: 1 });
  });

  // ── Automations ─────────────────────────────────────────────────────────────────

  it('runs email sequences only when switched on, within the cap, with a working unsubscribe', async () => {
    const before = mail.outbox.length;
    await automations.runSequences(new Date());
    expect(mail.outbox.length).toBe(before);
    await http()
      .put('/api/v1/sales/settings')
      .set('Cookie', admin)
      .send({ whatsappNumber: '919999900000', claimInviteSequence: true, dailyEmailCap: 1000 })
      .expect(200);
    await automations.runSequences(new Date());
    const sent = mail.outbox.filter((m) => m.to === 'frontdesk@sales-e2e.example.test');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.subject).toMatch(/patients asked about sales-e2e-hospital on DoctorDM$/);
    // Next step waits three days.
    await automations.runSequences(new Date());
    expect(mail.outbox.filter((m) => m.to === 'frontdesk@sales-e2e.example.test')).toHaveLength(1);
    const enrol = await db.salesSequenceEnrollment.findFirstOrThrow({
      where: { prospectId: hospital.prospectId },
    });
    expect(enrol).toMatchObject({ sequence: 'CLAIM_INVITE', step: 1, status: 'ACTIVE' });

    const token = /t=([^\s]+)/.exec(sent[0]!.text)![1]!;
    await http()
      .post('/api/v1/sales/unsubscribe')
      .send({ token: `${token.slice(0, -2)}xx` })
      .expect(400);
    await http().post('/api/v1/sales/unsubscribe').send({ token }).expect(200);
    await http().post('/api/v1/sales/unsubscribe').send({ token }).expect(200);
    const after = await db.salesSequenceEnrollment.findFirstOrThrow({
      where: { prospectId: hospital.prospectId },
    });
    expect(after).toMatchObject({ status: 'STOPPED', stopReason: 'unsubscribed' });
    await db.salesSequenceEnrollment.update({
      where: { id: after.id },
      data: { nextRunAt: new Date(0) },
    });
    await automations.runSequences(new Date(Date.now() + 4 * 86_400_000));
    expect(mail.outbox.filter((m) => m.to === 'frontdesk@sales-e2e.example.test')).toHaveLength(1);
  });

  it('records a conversion when the listing claims its profile, credited to the owner', async () => {
    await db.institution.update({ where: { id: hospital.id }, data: { isClaimed: true } });
    const r = await automations.runOnce(new Date(), { force: true });
    expect(r).toMatchObject({ skipped: false });
    const p = await db.salesProspect.findUniqueOrThrow({ where: { id: hospital.prospectId } });
    expect(p).toMatchObject({
      stage: 'CONVERTED',
      conversionType: 'CLAIMED',
      ownerId: kinjalId,
      score: 0,
    });
    // Recorded once.
    await automations.runOnce(new Date(), { force: true });
    expect(
      await db.salesActivity.count({
        where: { prospectId: p.id, type: 'SYSTEM', note: { startsWith: 'Converted' } },
      }),
    ).toBe(1);
    const me = await http().get('/api/v1/sales/me').set('Cookie', kinjal).expect(200);
    expect(me.body.conversions30).toBe(1);
  });

  it('lets only one process run the automations at a time', async () => {
    await db.systemSetting.update({
      where: { key: 'sales.automations.lease' },
      data: {
        value: { until: new Date(Date.now() + 600_000).toISOString(), holder: 'another-process' },
      },
    });
    expect(await automations.runOnce()).toEqual({ skipped: true });
    await db.systemSetting.update({
      where: { key: 'sales.automations.lease' },
      data: { value: { until: new Date(0).toISOString(), holder: '' } },
    });
    expect((await automations.runOnce()).skipped).toBe(false);
  });

  // ── Official WhatsApp API webhook (off until configured) ────────────────────────

  it('keeps the webhook closed until configured, then accepts only signed messages', async () => {
    await http()
      .get('/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1')
      .expect(404);
    await http().post('/api/v1/whatsapp/webhook').send({}).expect(404);
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = 'verify-token-123456';
    process.env.WHATSAPP_APP_SECRET = 'app-secret-1234567890';
    const v = await http()
      .get(
        '/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=verify-token-123456&hub.challenge=42',
      )
      .expect(200);
    expect(v.text).toBe('42');
    const p = phone();
    const body = JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                contacts: [{ wa_id: `91${p}`, profile: { name: 'Sample Sender' } }],
                messages: [
                  { from: `91${p}`, type: 'text', text: { body: 'Need a dentist in Andheri' } },
                ],
              },
            },
          ],
        },
      ],
    });
    await http()
      .post('/api/v1/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', 'sha256=deadbeef')
      .send(body)
      .expect(401);
    const sig = `sha256=${createHmac('sha256', 'app-secret-1234567890').update(body).digest('hex')}`;
    const ok = await http()
      .post('/api/v1/whatsapp/webhook')
      .set('Content-Type', 'application/json')
      .set('X-Hub-Signature-256', sig)
      .send(body)
      .expect(200);
    expect(ok.body).toEqual({ received: 1 });
    const lead = await db.lead.findFirstOrThrow({ where: { patientPhone: `+91${p}` } });
    expect(lead).toMatchObject({
      source: 'WHATSAPP',
      patientName: 'Sample Sender',
      need: 'Need a dentist in Andheri',
    });
  });

  it('removes someone from the team and returns their open prospects to the pool', async () => {
    const id = (
      await db.salesProspect.findUniqueOrThrow({ where: { institutionId: elsewhere.id } })
    ).id;
    await http()
      .post(`/api/v1/sales/prospects/${id}/activities`)
      .set('Cookie', ruti)
      .send({ type: 'NOTE', note: 'Reception closed today' })
      .expect(200);
    await http().delete(`/api/v1/sales/team/${rutiId}`).set('Cookie', admin).expect(200);
    expect((await db.salesProspect.findUniqueOrThrow({ where: { id } })).ownerId).toBeNull();
    await http().get('/api/v1/sales/me').set('Cookie', ruti).expect(403);
    await http().delete(`/api/v1/sales/team/${rutiId}`).set('Cookie', admin).expect(404);
  });
});
