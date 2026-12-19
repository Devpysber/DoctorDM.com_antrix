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
const PASSWORD = 'correct-horse-battery';

/** Practo-style sign-up for doctors who are not listed yet (new-listing applications). */
describe('New listing applications (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;
  let rmp: { id: string };
  let nmc: { id: string };
  let dci: { id: string };
  let cardiology: { id: string };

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
        fullName: 'New Doctor',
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
  const upload = (cookie: string, reference: string, documentType: string) =>
    http()
      .post(`/api/v1/claims/${reference}/documents`)
      .set('Cookie', cookie)
      .field('documentType', documentType)
      .attach('file', PDF, { filename: `${documentType}.pdf`, contentType: 'application/pdf' })
      .expect(201);

  const application = () => ({
    fullName: 'Dr Asha Newlisted',
    professionalTitle: 'MBBS, MD (Cardiology)',
    categoryId: rmp.id,
    specialtyId: cardiology.id,
    email: 'asha.newlisted@example.test',
    mobile: '98765 43210',
    city: 'Pune',
    registrationAuthorityId: nmc.id,
    registrationNumber: 'NL-2026-0001',
    declarationAccepted: true,
    privacyNoticeAccepted: true,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    mail = app.get(MailService);
    db = createPrismaClient(process.env.DATABASE_URL);
    rmp = await db.professionalCategory.findUniqueOrThrow({ where: { code: 'RMP' } });
    nmc = await db.registrationAuthority.findUniqueOrThrow({ where: { code: 'NMC' } });
    dci = await db.registrationAuthority.findUniqueOrThrow({ where: { code: 'DCI' } });
    cardiology = await db.specialty.findFirstOrThrow({ where: { name: 'Cardiology' } });
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  let doctor: string;
  let reference: string;
  let professionalId: string;

  it('requires a session and a verified email', async () => {
    await http().post('/api/v1/claims/new-listing').send(application()).expect(401);
    const res = await http()
      .post('/api/v1/auth/register')
      .send({
        termsAccepted: true,
        privacyConsent: true,
        fullName: 'Unverified',
        email: 'unverified.nl@example.test',
        password: PASSWORD,
      })
      .expect(201);
    await http()
      .post('/api/v1/claims/new-listing')
      .set('Cookie', cookieOf(res))
      .send(application())
      .expect(403);
  });

  it('rejects a council that does not register this category', async () => {
    doctor = await registerVerified('asha.newlisted@example.test');
    await http()
      .post('/api/v1/claims/new-listing')
      .set('Cookie', doctor)
      .send({ ...application(), registrationAuthorityId: dci.id })
      .expect(400);
  });

  it('creates a hidden profile with provenance and a claim on it', async () => {
    const res = await http()
      .post('/api/v1/claims/new-listing')
      .set('Cookie', doctor)
      .send(application())
      .expect(201);
    expect(res.body).toMatchObject({
      status: 'PENDING_CONTACT_VERIFICATION',
      createsListing: true,
      requiredDocuments: ['REGISTRATION_CERTIFICATE', 'GOVERNMENT_ID', 'DEGREE_CERTIFICATE'],
    });
    reference = res.body.reference;
    const claim = await db.claim.findUniqueOrThrow({
      where: { reference },
      include: {
        professional: {
          include: { specialties: true, recordSources: { include: { dataSource: true } } },
        },
      },
    });
    professionalId = claim.professionalId!;
    expect(claim.professional).toMatchObject({
      fullName: 'Dr Asha Newlisted',
      visibility: 'HIDDEN',
      isClaimed: false,
      slug: 'dr-asha-newlisted-cardiology-pune',
    });
    expect(claim.professional!.specialties).toEqual([
      expect.objectContaining({ specialtyId: cardiology.id, isPrimary: true }),
    ]);
    expect(claim.professional!.recordSources[0]).toMatchObject({
      sourceReference: reference,
      dataSource: { code: 'OWNER_SUBMISSION' },
    });
  });

  it('allows only one open application per account', async () => {
    await http()
      .post('/api/v1/claims/new-listing')
      .set('Cookie', doctor)
      .send({ ...application(), registrationNumber: 'NL-2026-0002' })
      .expect(409);
  });

  it('keeps the pending profile out of the regular claim flow', async () => {
    const other = await registerVerified('someone.else@example.test');
    await http()
      .post('/api/v1/claims/professional')
      .set('Cookie', other)
      .send({
        professionalId,
        fullName: 'Someone Else',
        email: 'someone.else@example.test',
        mobile: '98765 43211',
        city: 'Pune',
        registrationAuthorityId: nmc.id,
        registrationNumber: 'X-1',
        declarationAccepted: true,
        privacyNoticeAccepted: true,
      })
      .expect(404);
  });

  it('needs the degree certificate as well as registration and ID', async () => {
    await http()
      .post(`/api/v1/claims/${reference}/contact/verify`)
      .set('Cookie', doctor)
      .send({ code: lastCode('asha.newlisted@example.test') })
      .expect(200);
    await upload(doctor, reference, 'REGISTRATION_CERTIFICATE');
    await upload(doctor, reference, 'GOVERNMENT_ID');
    const res = await http()
      .post(`/api/v1/claims/${reference}/submit`)
      .set('Cookie', doctor)
      .expect(400);
    expect(res.body.message).toContain('DEGREE_CERTIFICATE');
    await upload(doctor, reference, 'DEGREE_CERTIFICATE');
    await http().post(`/api/v1/claims/${reference}/submit`).set('Cookie', doctor).expect(200);
  });

  it('shows staff that the claim is a new listing', async () => {
    const staff = await staffCookie('nl.reviewer@example.test', 'VERIFICATION_EXECUTIVE');
    const queue = await http().get('/api/v1/admin/claims').set('Cookie', staff).expect(200);
    expect(queue.body).toEqual(
      expect.arrayContaining([expect.objectContaining({ reference, createsListing: true })]),
    );
  });

  it('publishes the profile and grants ownership only on approval', async () => {
    const staff = cookieOf(
      await http()
        .post('/api/v1/auth/login')
        .send({ email: 'nl.reviewer@example.test', password: PASSWORD })
        .expect(200),
    );
    expect(
      await db.professional.findUniqueOrThrow({ where: { id: professionalId } }),
    ).toMatchObject({ visibility: 'HIDDEN', verificationLabel: 'CLAIM_UNDER_REVIEW' });
    await http()
      .post(`/api/v1/admin/claims/${reference}/decision`)
      .set('Cookie', staff)
      .send({
        action: 'APPROVE',
        reason: 'Registration number and name match the NMC register',
        verification: {
          sourceCode: 'NMC_IMR',
          scope: ['registration_number', 'name', 'authority'],
        },
      })
      .expect(200);
    expect(
      await db.professional.findUniqueOrThrow({ where: { id: professionalId } }),
    ).toMatchObject({
      visibility: 'PUBLIC',
      isClaimed: true,
      verificationLabel: 'REGISTRATION_VERIFIED',
    });
    const user = await db.user.findUniqueOrThrow({
      where: { email: 'asha.newlisted@example.test' },
    });
    expect(
      await db.professionalAccountUser.findMany({ where: { professionalId, revokedAt: null } }),
    ).toEqual([expect.objectContaining({ userId: user.id, role: 'OWNER' })]);
    expect(mail.outbox.at(-1)?.text).toContain('now live');
  });

  it('sends an already-listed registration to the claim flow', async () => {
    const again = await registerVerified('duplicate.nl@example.test');
    const res = await http()
      .post('/api/v1/claims/new-listing')
      .set('Cookie', again)
      .send({ ...application(), email: 'duplicate.nl@example.test' })
      .expect(409);
    expect(res.body.message).toContain('/claim-profile/dr-asha-newlisted-cardiology-pune/');
  });

  it('takes the listing down again if the claim is suspended', async () => {
    const staff = cookieOf(
      await http()
        .post('/api/v1/auth/login')
        .send({ email: 'nl.reviewer@example.test', password: PASSWORD })
        .expect(200),
    );
    await http()
      .post(`/api/v1/admin/claims/${reference}/decision`)
      .set('Cookie', staff)
      .send({ action: 'SUSPEND', reason: 'Documents reported as forged' })
      .expect(200);
    expect(
      await db.professional.findUniqueOrThrow({ where: { id: professionalId } }),
    ).toMatchObject({ visibility: 'HIDDEN', isClaimed: false });
  });
});
