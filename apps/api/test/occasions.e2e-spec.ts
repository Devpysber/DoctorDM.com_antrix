import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createPrismaClient, OCCASION_SETTINGS_KEY, type PrismaClient } from '@doctordm/database';
import { addDays, indiaToday } from '@doctordm/shared';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/common/config/env';

const PASSWORD = 'correct-horse-battery';
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36';

describe('Occasion theme (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let admin: string;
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
    admin = await staffCookie('occasion-admin@example.test', 'SUPER_ADMINISTRATOR');
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  it('is closed to anonymous users and to staff without settings.manage', async () => {
    await http().get('/api/v1/admin/occasions').expect(401);
    await http().get('/api/v1/admin/occasions/preview/diwali').expect(401);
    const editor = await staffCookie('occasion-editor@example.test', 'CONTENT_EDITOR');
    await http().get('/api/v1/admin/occasions').set('Cookie', editor).expect(403);
    await http().post('/api/v1/admin/occasions/diwali/apply').set('Cookie', editor).expect(403);
  });

  it('fills the schedule for the coming year by itself', async () => {
    const r = await http().get('/api/v1/admin/occasions').set('Cookie', admin).expect(200);
    expect(r.body.settings.autoSchedule).toBe(true);
    expect(r.body.today).toBe(indiaToday());
    const keys = new Set(r.body.schedule.map((x: { key: string }) => x.key));
    for (const k of ['christmas', 'diwali', 'holi', 'eid', 'independence-day'])
      expect(keys).toContain(k);
    expect(r.body.missingDates).toEqual([]);
    expect(r.body.occasions).toHaveLength(14);
  });

  it('applies a theme now, counts it, and goes back to the normal look', async () => {
    const on = await http()
      .post('/api/v1/admin/occasions/diwali/apply')
      .set('Cookie', admin)
      .expect(200);
    expect(on.body.active).toMatchObject({ key: 'diwali', source: 'apply' });

    // Only the live occasion is counted; bots and other occasions are ignored.
    const track = (body: object, ua = BROWSER) =>
      http().post('/api/v1/occasions/track').set('User-Agent', ua).send(body).expect(204);
    await track({ key: 'diwali', event: 'view' });
    await track({ key: 'diwali', event: 'view' });
    await track({ key: 'diwali', event: 'tap', part: 'greeting' });
    await track({ key: 'diwali', event: 'view' }, 'Googlebot/2.1');
    await track({ key: 'holi', event: 'view' });
    await http().post('/api/v1/occasions/track').send({ key: 'nope', event: 'view' }).expect(400);

    const r = await http().get('/api/v1/admin/occasions').set('Cookie', admin).expect(200);
    expect(r.body.stats).toMatchObject({ key: 'diwali', views: 2, tapsTotal: 1 });

    const off = await http()
      .post('/api/v1/admin/occasions/normal')
      .set('Cookie', admin)
      .expect(200);
    expect(off.body.active).toBeNull();

    const audit = await db.auditLog.findMany({
      where: { action: { startsWith: 'settings.occasion_' } },
    });
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining(['settings.occasion_applied', 'settings.occasion_turned_off']),
    );
  });

  it('adds, changes and removes schedule rows, and validates dates', async () => {
    const today = indiaToday();
    const from = addDays(today, 40);
    const to = addDays(today, 42);
    const added = await http()
      .post('/api/v1/admin/occasions/long-weekend/schedule')
      .set('Cookie', admin)
      .send({ from, to })
      .expect(200);
    const row = added.body.schedule.find((x: { key: string }) => x.key === 'long-weekend');
    expect(row).toMatchObject({ from, to, source: 'manual' });

    await http()
      .post('/api/v1/admin/occasions/long-weekend/schedule')
      .set('Cookie', admin)
      .send({ from: to, to: from })
      .expect(400);

    const changed = await http()
      .put(`/api/v1/admin/occasions/schedule/${row.id}`)
      .set('Cookie', admin)
      .send({ from, to: addDays(today, 43) })
      .expect(200);
    expect(changed.body.schedule.find((x: { id: string }) => x.id === row.id).to).toBe(
      addDays(today, 43),
    );

    const year = Number(today.slice(0, 4)) + 1;
    const gone = await http()
      .delete(`/api/v1/admin/occasions/schedule/holi:${year}`)
      .set('Cookie', admin)
      .expect(200);
    expect(gone.body.schedule.some((x: { id: string }) => x.id === `holi:${year}`)).toBe(false);
    await http()
      .delete('/api/v1/admin/occasions/schedule/long-weekend:2027')
      .set('Cookie', admin)
      .expect(404);
  });

  it('saves greeting text and the "what changes" switches; preview uses them', async () => {
    await http()
      .put('/api/v1/admin/occasions/diwali/text')
      .set('Cookie', admin)
      .send({ greeting: '  Shubh   Deepavali  ', banner: '' })
      .expect(200);
    await http()
      .put('/api/v1/admin/occasions/options')
      .set('Cookie', admin)
      .send({
        autoSchedule: true,
        parts: {
          colours: true,
          greeting: true,
          decorations: false,
          logoBadge: true,
          banners: true,
          dashboards: false,
        },
      })
      .expect(200);
    const p = await http()
      .get('/api/v1/admin/occasions/preview/diwali')
      .set('Cookie', admin)
      .expect(200);
    expect(p.body).toMatchObject({ key: 'diwali', greeting: 'Shubh Deepavali', preview: true });
    expect(p.body.parts.decorations).toBe(false);
    const row = await db.systemSetting.findUniqueOrThrow({ where: { key: OCCASION_SETTINGS_KEY } });
    expect((row.value as { texts: Record<string, unknown> }).texts.diwali).toBeTruthy();
  });
});
