import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createPrismaClient, type PrismaClient } from '@doctordm/database';
import { DEFAULT_REFERRAL_SETTINGS } from '@doctordm/shared';
import * as argon2 from 'argon2';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { loadEnv } from '../src/common/config/env';
import { MailService } from '../src/mail/mail.service';
import { ReferralsService } from '../src/referrals/referrals.service';

const PASSWORD = 'correct-horse-battery';
const BROWSER =
  'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';

/** Refer-a-friend: attribution, verification-gated rewards, anti-abuse, staff and CRM. */
describe('Referrals (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;
  let referrals: ReferralsService;
  let staff: string;
  let n = 0;

  const http = () => request(app.getHttpServer());
  const cookies = (res: request.Response) =>
    (res.headers['set-cookie'] as unknown as string[] | undefined) ?? [];
  const cookieNamed = (res: request.Response, name: string) =>
    cookies(res)
      .find((c) => c.startsWith(`${name}=`))
      ?.split(';')[0];
  const lastCode = (to: string) => {
    const m = [...mail.outbox].reverse().find((x) => x.to === to);
    const code = m?.text.match(/ is (\d{6})\b/)?.[1];
    if (!code) throw new Error(`No code sent to ${to}`);
    return code;
  };
  const account = (email: string, fullName = 'Test Member') => ({
    fullName,
    email,
    password: PASSWORD,
    termsAccepted: true,
    privacyConsent: true,
  });

  /** Registers (optionally through an invite link) and verifies the email. */
  async function join(
    email: string,
    opts: { code?: string; verify?: boolean; name?: string } = {},
  ) {
    let ref: string | undefined;
    if (opts.code) {
      const click = await http()
        .post('/api/v1/referrals/click')
        .set('User-Agent', BROWSER)
        .send({ code: opts.code, channel: 'whatsapp' })
        .expect(200);
      ref = cookieNamed(click, 'ddm_ref');
    }
    const req = http().post('/api/v1/auth/register');
    if (ref) req.set('Cookie', ref);
    const res = await req.send(account(email, opts.name)).expect(201);
    const session = cookieNamed(res, 'ddm_session')!;
    if (opts.verify !== false) {
      await http()
        .post('/api/v1/auth/email/verify')
        .set('Cookie', session)
        .send({ code: lastCode(email) })
        .expect(200);
    }
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    return { session, user };
  }

  async function codeOf(session: string): Promise<string> {
    const res = await http().get('/api/v1/referrals/me').set('Cookie', session).expect(200);
    return res.body.code as string;
  }

  /** Gives the user an approved claim on a fresh [SAMPLE] professional record. */
  async function approvedProfessional(userId: string, mobile: string | null) {
    const category = await db.professionalCategory.findFirstOrThrow();
    n += 1;
    const pro = await db.professional.create({
      data: {
        slug: `sample-referral-doctor-${n}-${Date.now()}`,
        fullName: `[SAMPLE] Dr. Referral Test ${n}`,
        categoryId: category.id,
        isSample: true,
        isClaimed: true,
      },
    });
    const claim = await db.claim.create({
      data: {
        reference: `DDM-CLM-2099-${String((Date.now() % 10_000) * 100 + n).padStart(6, '0')}`,
        type: 'PROFESSIONAL',
        professionalId: pro.id,
        claimantUserId: userId,
        status: 'APPROVED',
        submittedFullName: 'Dr. Referral Test',
        submittedEmail: `claim${n}@example.test`,
        submittedMobile: mobile,
        decidedAt: new Date(),
      },
    });
    await db.professionalAccountUser.create({
      data: { userId, professionalId: pro.id, role: 'OWNER', grantedByClaimId: claim.id },
    });
    return { pro, claim };
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    mail = app.get(MailService);
    referrals = app.get(ReferralsService);
    db = createPrismaClient(process.env.DATABASE_URL);
    await db.systemSetting.deleteMany({ where: { key: 'referrals.settings' } });
    const role = await db.role.findUniqueOrThrow({ where: { code: 'SALES_MANAGER' } });
    await db.user.create({
      data: {
        email: 'referral-staff@example.test',
        fullName: 'Referral Staff',
        emailVerifiedAt: new Date(),
        passwordHash: await argon2.hash(PASSWORD, { type: argon2.argon2id }),
        roles: { create: { roleId: role.id } },
      },
    });
    staff = cookieNamed(
      await http()
        .post('/api/v1/auth/login')
        .send({ email: 'referral-staff@example.test', password: PASSWORD })
        .expect(200),
      'ddm_session',
    )!;
    // Every test request comes from one address; allow plenty of sign-ups per network.
    await http()
      .put('/api/v1/admin/referrals/settings')
      .set('Cookie', staff)
      .send({ ...DEFAULT_REFERRAL_SETTINGS, maxSignupsPerIpPerDay: 100 })
      .expect(200);
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  it('gives every member an invite code, links and prewritten messages', async () => {
    const { session } = await join('ref-owner1@example.test', { name: 'Asha Patel' });
    const res = await http().get('/api/v1/referrals/me').set('Cookie', session).expect(200);
    expect(res.body.code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
    expect(res.body.links.doctor).toContain(`/r/${res.body.code}/?to=doctor`);
    expect(res.body.messages.patient).toContain(res.body.links.patient);
    expect(res.body.audience).toBe('PATIENT');
    // Same code on every visit.
    expect(await codeOf(session)).toBe(res.body.code);
  });

  it('credits a patient referrer with points only once the friend verifies their email', async () => {
    const referrer = await join('ref-patient@example.test', { name: 'Ravi Kumar' });
    const code = await codeOf(referrer.session);
    const friend = await join('friend.one@gmail.com', { code, verify: false });
    let row = await db.referral.findUniqueOrThrow({ where: { referredUserId: friend.user.id } });
    expect(row.status).toBe('SIGNED_UP');
    expect(row.channel).toBe('whatsapp');
    expect(await db.referralReward.count({ where: { userId: referrer.user.id } })).toBe(0);

    await http()
      .post('/api/v1/auth/email/verify')
      .set('Cookie', friend.session)
      .send({ code: lastCode('friend.one@gmail.com') })
      .expect(200);
    row = await db.referral.findUniqueOrThrow({ where: { id: row.id } });
    expect(row.status).toBe('QUALIFIED');
    expect(row.audience).toBe('PATIENT');

    const me = await http().get('/api/v1/referrals/me').set('Cookie', referrer.session).expect(200);
    expect(me.body.stats).toMatchObject({ visits: 1, signedUp: 1, qualified: 1 });
    expect(me.body.points).toBe(DEFAULT_REFERRAL_SETTINGS.patientPointsPerReferral);
    expect(me.body.tier.current.name).toBe('Bronze');
    expect(me.body.badges.find((b: { key: string }) => b.key === 'first_verified').earned).toBe(
      true,
    );
    expect(me.body.recent[0].name).toBe('Test M.');
  });

  it('counts one mailbox once (Gmail dots and +tags) and ignores bad codes', async () => {
    const referrer = await join('ref-dupe@example.test');
    const code = await codeOf(referrer.session);
    await join('same.person@gmail.com', { code });
    // The same mailbox again under another spelling (a second account).
    await join('sameperson+again@gmail.com', { code });
    expect(await db.referral.count({ where: { referrerUserId: referrer.user.id } })).toBe(1);

    const bad = await http()
      .post('/api/v1/referrals/click')
      .set('User-Agent', BROWSER)
      .send({ code: 'ZZZZZZZZ', channel: 'copy' })
      .expect(200);
    expect(cookieNamed(bad, 'ddm_ref')).toBeUndefined();
    await http().post('/api/v1/referrals/click').send({ code: 'nope' }).expect(400);
  });

  it('never sets the invite cookie for someone already signed in', async () => {
    const referrer = await join('ref-signedin@example.test');
    const other = await join('already-member@example.test');
    const res = await http()
      .post('/api/v1/referrals/click')
      .set('User-Agent', BROWSER)
      .set('Cookie', other.session)
      .send({ code: await codeOf(referrer.session), channel: 'whatsapp' })
      .expect(200);
    expect(cookieNamed(res, 'ddm_ref')).toBeUndefined();
  });

  it('rewards professionals with Pro months only for verified peers, after staff approve', async () => {
    const doctor = await join('ref-doctor@example.test', { name: 'Dr. Neha Rao' });
    const { pro } = await approvedProfessional(doctor.user.id, '9876500001');
    const code = await codeOf(doctor.session);

    // A patient the doctor invites earns the doctor nothing (NMC: no inducements for patients).
    await join('doctors-patient@example.test', { code });
    expect(await db.referralReward.count({ where: { userId: doctor.user.id } })).toBe(0);

    // A colleague: counts once their claim is approved.
    const peer = await join('ref-peer@example.test', { code, name: 'Dr. Vikram Shah' });
    expect(
      (await db.referral.findUniqueOrThrow({ where: { referredUserId: peer.user.id } })).audience,
    ).toBe('PATIENT');
    const { claim, pro: peerPro } = await approvedProfessional(peer.user.id, '9876500002');
    await referrals.onClaimApproved(claim.id);
    const peerRef = await db.referral.findUniqueOrThrow({
      where: { referredUserId: peer.user.id },
    });
    expect(peerRef).toMatchObject({ status: 'QUALIFIED', audience: 'PROFESSIONAL' });
    expect(peerRef.phoneNormalized).toBe('+919876500002');

    const reward = await db.referralReward.findFirstOrThrow({ where: { userId: doctor.user.id } });
    expect(reward).toMatchObject({
      kind: 'PRO_MONTHS',
      amount: 1,
      status: 'PENDING',
      ruleKey: 'pro:1',
    });
    expect(mail.outbox.some((m) => m.to === doctor.user.email && /earned/.test(m.subject))).toBe(
      true,
    );

    // The CRM sees both sides.
    const activities = await db.salesActivity.findMany({
      where: { prospect: { professionalId: { in: [pro.id, peerPro.id] } } },
    });
    expect(activities.map((a) => (a.meta as { event: string }).event).sort()).toEqual([
      'referral_joined',
      'referral_made',
    ]);

    // Running the hook again pays nothing twice.
    await referrals.onClaimApproved(claim.id);
    expect(await db.referralReward.count({ where: { userId: doctor.user.id } })).toBe(1);

    const rewards = await http()
      .get('/api/v1/admin/referrals/rewards?status=PENDING')
      .set('Cookie', staff)
      .expect(200);
    expect(rewards.body.rows.some((r: { id: string }) => r.id === reward.id)).toBe(true);
    await http()
      .post(`/api/v1/admin/referrals/rewards/${reward.id}/decision`)
      .set('Cookie', staff)
      .send({ action: 'GRANT' })
      .expect(200);
    const sub = await db.subscription.findFirstOrThrow({
      where: { professionalId: pro.id, status: 'ACTIVE' },
    });
    const days = (sub.endsAt!.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(27);
    expect(days).toBeLessThan(32);
    await http()
      .post(`/api/v1/admin/referrals/rewards/${reward.id}/decision`)
      .set('Cookie', staff)
      .send({ action: 'GRANT' })
      .expect(409);

    await http()
      .post(`/api/v1/admin/referrals/rewards/${reward.id}/decision`)
      .set('Cookie', staff)
      .send({ action: 'REVOKE', note: 'Test revoke' })
      .expect(200);
    expect((await db.subscription.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe(
      'CANCELLED',
    );
    expect(await db.auditLog.count({ where: { entityId: reward.id } })).toBeGreaterThanOrEqual(3);
  });

  it('holds a referral whose phone already counted, until staff decide', async () => {
    const doctor = await join('ref-doctor2@example.test');
    await approvedProfessional(doctor.user.id, '9876500010');
    const code = await codeOf(doctor.session);
    const a = await join('ref-phone-a@example.test', { code });
    await referrals.onClaimApproved((await approvedProfessional(a.user.id, '9876500011')).claim.id);
    const b = await join('ref-phone-b@example.test', { code });
    await referrals.onClaimApproved(
      (await approvedProfessional(b.user.id, '98765 00011')).claim.id,
    );
    const held = await db.referral.findUniqueOrThrow({ where: { referredUserId: b.user.id } });
    expect(held).toMatchObject({ status: 'HELD', holdReason: 'duplicate_phone' });

    // The referrer's own number is a self-referral.
    const c = await join('ref-phone-c@example.test', { code });
    await referrals.onClaimApproved((await approvedProfessional(c.user.id, '9876500010')).claim.id);
    expect(
      (await db.referral.findUniqueOrThrow({ where: { referredUserId: c.user.id } })).holdReason,
    ).toBe('self_referral_phone');

    const list = await http()
      .get('/api/v1/admin/referrals?status=HELD')
      .set('Cookie', staff)
      .expect(200);
    expect(list.body.rows.map((r: { id: string }) => r.id)).toContain(held.id);
    await http()
      .post(`/api/v1/admin/referrals/${held.id}/decision`)
      .set('Cookie', staff)
      .send({ action: 'REJECT' })
      .expect(400);
    await http()
      .post(`/api/v1/admin/referrals/${held.id}/decision`)
      .set('Cookie', staff)
      .send({ action: 'REJECT', note: 'Same clinic phone as another invite' })
      .expect(200);
    expect((await db.referral.findUniqueOrThrow({ where: { id: held.id } })).status).toBe(
      'REJECTED',
    );
  });

  it('holds sign-ups from the referrer’s own network', async () => {
    const referrer = await join('ref-network@example.test');
    // A real login records the referrer's network.
    await http()
      .post('/api/v1/auth/login')
      .send({ email: 'ref-network@example.test', password: PASSWORD })
      .expect(200);
    const friend = await join('ref-network-friend@example.test', {
      code: await codeOf(referrer.session),
    });
    expect(
      await db.referral.findUniqueOrThrow({ where: { referredUserId: friend.user.id } }),
    ).toMatchObject({ status: 'HELD', holdReason: 'same_network_as_referrer' });
  });

  it('shows a leaderboard with short names, without members who opted out', async () => {
    const viewer = await join('ref-viewer@example.test');
    const res = await http()
      .get('/api/v1/referrals/leaderboard?group=members')
      .set('Cookie', viewer.session)
      .expect(200);
    expect(res.body.rows.map((r: { name: string }) => r.name)).toContain('Ravi K.');
    const ravi = await db.user.findUniqueOrThrow({ where: { email: 'ref-patient@example.test' } });
    await db.referralCode.update({
      where: { userId: ravi.id },
      data: { leaderboardOptOut: true },
    });
    const after = await http()
      .get('/api/v1/referrals/leaderboard?group=members')
      .set('Cookie', viewer.session)
      .expect(200);
    expect(after.body.rows.map((r: { name: string }) => r.name)).not.toContain('Ravi K.');
    await http().get('/api/v1/referrals/leaderboard').expect(401);
  });

  it('keeps the staff pages for staff', async () => {
    const member = await join('ref-nostaff@example.test');
    await http().get('/api/v1/admin/referrals').set('Cookie', member.session).expect(403);
    const stats = await http()
      .get('/api/v1/admin/referrals/stats')
      .set('Cookie', staff)
      .expect(200);
    expect(stats.body.qualified).toBeGreaterThan(0);
    await http()
      .put('/api/v1/admin/referrals/settings')
      .set('Cookie', staff)
      .send({
        ...DEFAULT_REFERRAL_SETTINGS,
        messages: {
          ...DEFAULT_REFERRAL_SETTINGS.messages,
          patient: 'Join DoctorDM today, it is free and useful',
        },
      })
      .expect(400);
  });
});
