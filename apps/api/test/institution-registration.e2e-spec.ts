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

/** Sign-up consent, and registration of a clinic or hospital that is not listed yet (PRD 8.4). */
describe('Institution registration (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let mail: MailService;
  let state: { id: string; name: string };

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
  const account = (email: string) => ({
    fullName: 'Clinic Owner',
    email,
    password: PASSWORD,
    termsAccepted: true,
    privacyConsent: true,
  });
  async function registerVerified(email: string) {
    const res = await http().post('/api/v1/auth/register').send(account(email)).expect(201);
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
    name: '[SAMPLE] Riverside Family Clinic',
    type: 'CLINIC',
    addressLine: '[SAMPLE] 12 Example Road, Kothrud',
    stateId: state.id,
    city: 'Sampletown',
    postalCode: '411038',
    publicPhone: '020 2543 1234',
    website: 'https://riverside.example.test',
    registrationScheme: 'CLINICAL_ESTABLISHMENT_REGISTRATION',
    registrationNumber: 'CE/PUNE/2026/0042',
    registrationAuthority: 'District Registering Authority, Pune',
    fullName: 'Meera Owner',
    designation: 'Owner',
    officialEmail: 'owner@riverside.example.test',
    mobile: '98765 43219',
    declarationOfAuthority: true,
    privacyNoticeAccepted: true,
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app, loadEnv());
    await app.init();
    mail = app.get(MailService);
    db = createPrismaClient(process.env.DATABASE_URL);
    state = await db.state.findFirstOrThrow({ where: { cities: { some: {} } } });
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  describe('sign-up consent', () => {
    it('refuses an account without the Terms and privacy consent', async () => {
      const { termsAccepted: _t, ...noTerms } = account('noterms@example.test');
      const res = await http().post('/api/v1/auth/register').send(noTerms).expect(400);
      expect(JSON.stringify(res.body.details)).toContain('termsAccepted');
      const { privacyConsent: _p, ...noPrivacy } = account('noprivacy@example.test');
      await http().post('/api/v1/auth/register').send(noPrivacy).expect(400);
      expect(await db.user.count({ where: { email: 'noterms@example.test' } })).toBe(0);
    });

    it('records which notice was accepted, for which purpose', async () => {
      await http().post('/api/v1/auth/register').send(account('consent@example.test')).expect(201);
      const user = await db.user.findUniqueOrThrow({
        where: { email: 'consent@example.test' },
        include: { consents: true },
      });
      expect(user.consents.map((c) => c.purpose).sort()).toEqual([
        'account_privacy_notice',
        'age_18_or_over',
        'terms_of_use',
      ]);
      expect(user.consents.every((c) => c.noticeVersion && !c.withdrawnAt)).toBe(true);
    });
  });

  describe('new clinic or hospital', () => {
    let owner: string;
    let reference: string;
    let institutionId: string;

    it('requires a login with a verified email', async () => {
      await http().post('/api/v1/claims/new-institution-listing').send(application()).expect(401);
      const res = await http()
        .post('/api/v1/auth/register')
        .send(account('unverified.clinic@example.test'))
        .expect(201);
      await http()
        .post('/api/v1/claims/new-institution-listing')
        .set('Cookie', cookieOf(res))
        .send(application())
        .expect(403);
    });

    it('needs the legal registration and both declarations', async () => {
      owner = await registerVerified('owner.clinic@example.test');
      const { registrationNumber: _r, ...noReg } = application();
      await http()
        .post('/api/v1/claims/new-institution-listing')
        .set('Cookie', owner)
        .send(noReg)
        .expect(400);
      await http()
        .post('/api/v1/claims/new-institution-listing')
        .set('Cookie', owner)
        .send({ ...application(), declarationOfAuthority: false })
        .expect(400);
    });

    it('creates a hidden listing with its address, provenance and a claim on it', async () => {
      const res = await http()
        .post('/api/v1/claims/new-institution-listing')
        .set('Cookie', owner)
        .send(application())
        .expect(201);
      expect(res.body).toMatchObject({
        type: 'INSTITUTION',
        status: 'PENDING_CONTACT_VERIFICATION',
        createsListing: true,
        submittedIdentifierScheme: 'CLINICAL_ESTABLISHMENT_REGISTRATION',
        requiredDocuments: ['AUTHORISATION_LETTER', 'INSTITUTION_REGISTRATION', 'GOVERNMENT_ID'],
      });
      reference = res.body.reference;
      const claim = await db.claim.findUniqueOrThrow({
        where: { reference },
        include: {
          institution: {
            include: {
              branches: { include: { address: { include: { city: true } } } },
              identifiers: true,
              recordSources: { include: { dataSource: true } },
            },
          },
        },
      });
      institutionId = claim.institutionId!;
      const inst = claim.institution!;
      expect(inst).toMatchObject({ visibility: 'HIDDEN', isClaimed: false, type: 'CLINIC' });
      expect(inst.branches).toHaveLength(1);
      expect(inst.branches[0]).toMatchObject({ isMain: true, phone: '02025431234' });
      expect(inst.branches[0]!.address).toMatchObject({
        postalCode: '411038',
        stateId: state.id,
        city: { name: 'Sampletown', stateId: state.id, isUserSubmitted: true },
      });
      // The registration becomes an identifier only after staff have checked it.
      expect(inst.identifiers).toEqual([]);
      expect(inst.recordSources[0]).toMatchObject({
        sourceReference: reference,
        dataSource: { code: 'OWNER_SUBMISSION' },
      });
    });

    it('refuses a second application for the same registration number', async () => {
      const other = await registerVerified('other.clinic@example.test');
      const res = await http()
        .post('/api/v1/claims/new-institution-listing')
        .set('Cookie', other)
        .send({ ...application(), registrationNumber: 'ce pune 2026 0042', name: 'Other' })
        .expect(409);
      expect(res.body.message).toContain('already being reviewed');
    });

    it('steers a clinic that is already listed in the city to the claim flow', async () => {
      const listed = await db.institution.findFirstOrThrow({
        where: {
          visibility: 'PUBLIC',
          isClaimed: false,
          branches: { some: { address: { isNot: null } } },
        },
        include: { branches: { include: { address: { include: { city: true } } } } },
      });
      const address = listed.branches.find((b) => b.address)!.address!;
      const body = {
        ...application(),
        name: listed.name.toUpperCase(),
        stateId: address.stateId,
        city: address.city.name.toLowerCase(),
        registrationNumber: 'CE-DUP-1',
        officialEmail: 'branch@riverside.example.test',
      };
      const res = await http()
        .post('/api/v1/claims/new-institution-listing')
        .set('Cookie', owner)
        .send(body)
        .expect(409);
      expect(res.body.details.matches).toEqual([
        expect.objectContaining({ slug: listed.slug, isClaimed: false }),
      ]);
      // A genuinely different establishment with the same name can still go ahead.
      const ok = await http()
        .post('/api/v1/claims/new-institution-listing')
        .set('Cookie', owner)
        .send({ ...body, confirmNotListed: true })
        .expect(201);
      await http()
        .post(`/api/v1/claims/${ok.body.reference}/withdraw`)
        .set('Cookie', owner)
        .expect(200);
    });

    it('goes live with the owner on the clinic dashboard only after staff approval', async () => {
      await http()
        .post(`/api/v1/claims/${reference}/contact/verify`)
        .set('Cookie', owner)
        .send({ code: lastCode('owner@riverside.example.test') })
        .expect(200);
      await upload(owner, reference, 'INSTITUTION_REGISTRATION');
      await upload(owner, reference, 'GOVERNMENT_ID');
      const missing = await http()
        .post(`/api/v1/claims/${reference}/submit`)
        .set('Cookie', owner)
        .expect(400);
      expect(missing.body.message).toContain('AUTHORISATION_LETTER');
      await upload(owner, reference, 'AUTHORISATION_LETTER');
      await http().post(`/api/v1/claims/${reference}/submit`).set('Cookie', owner).expect(200);

      const before = await http().get('/api/v1/me/institutions').set('Cookie', owner).expect(200);
      expect(before.body).toEqual([]);

      const staff = await staffCookie('inst.reviewer@example.test', 'VERIFICATION_EXECUTIVE');
      await http()
        .post(`/api/v1/admin/claims/${reference}/decision`)
        .set('Cookie', staff)
        .send({
          action: 'APPROVE',
          reason: 'Certificate matches the district clinical establishments register',
          verification: {
            sourceCode: 'ABDM_HFR',
            scope: ['establishment_registration', 'institution_name', 'address'],
          },
        })
        .expect(200);
      const inst = await db.institution.findUniqueOrThrow({
        where: { id: institutionId },
        include: { identifiers: true, accountUsers: true },
      });
      expect(inst).toMatchObject({ visibility: 'PUBLIC', isClaimed: true });
      expect(inst.identifiers).toEqual([
        expect.objectContaining({
          scheme: 'CLINICAL_ESTABLISHMENT_REGISTRATION',
          valueNormalized: 'CEPUNE20260042',
          issuedBy: 'District Registering Authority, Pune',
        }),
      ]);
      expect(inst.accountUsers).toEqual([expect.objectContaining({ role: 'OWNER' })]);
      expect(mail.outbox.at(-1)?.text).toContain('now live');
      const after = await http().get('/api/v1/me/institutions').set('Cookie', owner).expect(200);
      expect(after.body).toEqual([expect.objectContaining({ id: institutionId, role: 'OWNER' })]);
    });

    it('sends a later registration with the same number to the claim flow', async () => {
      const late = await registerVerified('late.clinic@example.test');
      const res = await http()
        .post('/api/v1/claims/new-institution-listing')
        .set('Cookie', late)
        .send({ ...application(), name: 'Something Else' })
        .expect(409);
      expect(res.body.message).toContain('/claim-profile/clinic/');
    });

    it('takes the listing down again if the claim is suspended', async () => {
      const staff = cookieOf(
        await http()
          .post('/api/v1/auth/login')
          .send({ email: 'inst.reviewer@example.test', password: PASSWORD })
          .expect(200),
      );
      await http()
        .post(`/api/v1/admin/claims/${reference}/decision`)
        .set('Cookie', staff)
        .send({ action: 'SUSPEND', reason: 'Licence reported as cancelled' })
        .expect(200);
      expect(
        await db.institution.findUniqueOrThrow({ where: { id: institutionId } }),
      ).toMatchObject({ visibility: 'HIDDEN', isClaimed: false });
    });
  });
});
