import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type ClaimDocumentType, type ClaimStatus } from '@doctordm/database';
import {
  canTransitionClaim,
  deriveInstitutionLabel,
  deriveProfessionalLabel,
  formatClaimReference,
} from '@doctordm/shared';
import {
  CLAIM_DOCUMENT_MAX_BYTES,
  CLAIM_REQUIRED_DOCUMENTS,
  NEW_LISTING_REQUIRED_DOCUMENTS,
  type ClaimDecisionInput,
  INSTITUTION_CLAIM_SCOPES,
  PROFESSIONAL_CLAIM_SCOPES,
  type StartInstitutionClaimInput,
  type NewInstitutionListingInput,
  type NewListingApplicationInput,
  type StartProfessionalClaimInput,
  normalizeRegistrationNumber,
  slugify,
} from '@doctordm/validation';
import { createHash, randomBytes } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { CodesService } from '../auth/codes.service';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { ReferralsService } from '../referrals/referrals.service';
import { SeoService } from '../seo/seo.service';
import { PrivateStorageService } from '../storage/private-storage.service';

type Tx = Prisma.TransactionClient;

/** Statuses in which the claimant may still add documents. */
const DOCUMENT_STATUSES: ClaimStatus[] = ['AWAITING_DOCUMENTS', 'ADDITIONAL_INFORMATION_REQUIRED'];
const MAX_DOCUMENTS = 8;
/** Documents each claim needs before review (PRD 7.8 and 8.4); a doctor's new listing also needs the degree. */
export const REQUIRED_DOCUMENTS: Record<'PROFESSIONAL' | 'INSTITUTION', ClaimDocumentType[]> = {
  PROFESSIONAL: [...CLAIM_REQUIRED_DOCUMENTS],
  INSTITUTION: ['AUTHORISATION_LETTER', 'INSTITUTION_REGISTRATION', 'GOVERNMENT_ID'],
};
export const requiredDocuments = (claim: {
  type: 'PROFESSIONAL' | 'INSTITUTION';
  createsListing: boolean;
}): readonly ClaimDocumentType[] =>
  claim.type === 'INSTITUTION'
    ? REQUIRED_DOCUMENTS.INSTITUTION
    : claim.createsListing
      ? NEW_LISTING_REQUIRED_DOCUMENTS
      : REQUIRED_DOCUMENTS.PROFESSIONAL;
/** Provenance for records created from a professional's own application. */
const OWNER_SUBMISSION_SOURCE = {
  code: 'OWNER_SUBMISSION',
  name: 'Submitted by the professional',
  kind: 'OWNER_SUBMISSION',
  licenceNotes:
    'Details supplied by the professional in a new-listing application and checked by DoctorDM staff before publication.',
} as const;
/** At most this many clinic or hospital applications may be open per account at once. */
const MAX_OPEN_INSTITUTION_APPLICATIONS = 3;
/** Collapse a name for duplicate checks: lower case, letters and digits only. */
const nameKey = (v: string) =>
  v
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Statuses in which a claim is still open (matches the partial unique indexes). */
const OPEN_STATUSES: ClaimStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'PENDING_CONTACT_VERIFICATION',
  'AWAITING_DOCUMENTS',
  'UNDER_REVIEW',
  'ADDITIONAL_INFORMATION_REQUIRED',
];
/** Registration checks are repeated yearly (PRD 6.4 "Verification Expired"). */
const REVERIFY_AFTER_MS = 365 * 24 * 3_600_000;

/** Detect the real file type from its first bytes; the browser-supplied MIME type is not trusted. */
export function sniffMime(buf: Buffer): 'application/pdf' | 'image/jpeg' | 'image/png' | null {
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return 'image/png';
  return null;
}

const isUniqueViolation = (e: unknown) =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

@Injectable()
export class ClaimsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly codes: CodesService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly storage: PrivateStorageService,
    private readonly seo: SeoService,
    private readonly referrals: ReferralsService,
  ) {}

  // ── Claimant ──────────────────────────────────────────────────────────────────

  async startProfessionalClaim(auth: AuthContext, input: StartProfessionalClaimInput) {
    if (!auth.emailVerified)
      throw new ForbiddenException('Verify your account email before claiming a profile.');
    const db = this.prisma.db;
    const professional = await db.professional.findFirst({
      where: {
        id: input.professionalId,
        recordStatus: 'ACTIVE',
        visibility: 'PUBLIC',
        deletedAt: null,
      },
    });
    if (!professional) throw new NotFoundException('Profile not found.');
    if (professional.isClaimed) {
      throw new ConflictException(
        'This profile has already been claimed. Contact support if you believe this is wrong.',
      );
    }
    const authority = await db.registrationAuthorityCategory.findUnique({
      where: {
        authorityId_categoryId: {
          authorityId: input.registrationAuthorityId,
          categoryId: professional.categoryId,
        },
      },
    });
    if (!authority)
      throw new BadRequestException(
        'This council does not register professionals of this category.',
      );

    try {
      const claim = await db.$transaction(async (tx) => {
        const [row] = await tx.$queryRaw<
          { seq: bigint }[]
        >`SELECT nextval('claim_reference_seq') AS seq`;
        const created = await tx.claim.create({
          data: {
            reference: formatClaimReference(new Date().getUTCFullYear(), Number(row!.seq)),
            type: 'PROFESSIONAL',
            professionalId: professional.id,
            claimantUserId: auth.userId,
            status: 'DRAFT',
            submittedFullName: input.fullName,
            submittedEmail: input.email,
            submittedMobile: input.mobile,
            submittedCity: input.city,
            registrationAuthorityId: input.registrationAuthorityId,
            submittedRegistrationNumber: input.registrationNumber,
            declarationAcceptedAt: new Date(),
            privacyNoticeAcceptedAt: new Date(),
          },
        });
        await this.transition(
          tx,
          created.id,
          'SUBMITTED',
          auth.userId,
          'Claim submitted by claimant',
        );
        await this.transition(
          tx,
          created.id,
          'PENDING_CONTACT_VERIFICATION',
          null,
          'Contact code sent',
        );
        await this.audit.log(
          {
            actorId: auth.userId,
            action: 'claim.created',
            entityType: 'claim',
            entityId: created.id,
          },
          tx,
        );
        return created;
      });
      await this.sendContactCode(auth.userId, claim.id, claim.submittedEmail, claim.reference);
      return this.getForClaimant(auth, claim.reference);
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('You already have an open claim for this profile.');
      throw e;
    }
  }

  /** A clinic or hospital claim by an authorised representative (PRD 8.4). */
  async startInstitutionClaim(auth: AuthContext, input: StartInstitutionClaimInput) {
    if (!auth.emailVerified)
      throw new ForbiddenException('Verify your account email before claiming a listing.');
    const db = this.prisma.db;
    const institution = await db.institution.findFirst({
      where: { id: input.institutionId, recordStatus: 'ACTIVE', deletedAt: null },
    });
    if (!institution) throw new NotFoundException('Listing not found.');
    if (institution.isClaimed) {
      throw new ConflictException(
        'This listing has already been claimed. Contact support if you believe this is wrong.',
      );
    }
    try {
      const claim = await db.$transaction(async (tx) => {
        const [row] = await tx.$queryRaw<
          { seq: bigint }[]
        >`SELECT nextval('claim_reference_seq') AS seq`;
        const now = new Date();
        const created = await tx.claim.create({
          data: {
            reference: formatClaimReference(now.getUTCFullYear(), Number(row!.seq)),
            type: 'INSTITUTION',
            institutionId: institution.id,
            claimantUserId: auth.userId,
            status: 'DRAFT',
            submittedFullName: input.fullName,
            designation: input.designation,
            submittedEmail: input.officialEmail,
            submittedMobile: input.mobile,
            submittedRegistrationDetails: input.registrationDetails,
            declarationAcceptedAt: now,
            privacyNoticeAcceptedAt: now,
          },
        });
        await this.transition(
          tx,
          created.id,
          'SUBMITTED',
          auth.userId,
          'Claim submitted by representative',
        );
        await this.transition(
          tx,
          created.id,
          'PENDING_CONTACT_VERIFICATION',
          null,
          'Contact code sent',
        );
        await this.audit.log(
          {
            actorId: auth.userId,
            action: 'claim.created',
            entityType: 'claim',
            entityId: created.id,
            after: { type: 'INSTITUTION', institutionId: institution.id },
          },
          tx,
        );
        return created;
      });
      await this.sendContactCode(auth.userId, claim.id, claim.submittedEmail, claim.reference);
      return this.getForClaimant(auth, claim.reference);
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ConflictException('You already have an open claim for this listing.');
      throw e;
    }
  }

  /**
   * A doctor who is not listed yet applies for a new listing. This creates a HIDDEN professional
   * record and a claim on it in one transaction; staff approval publishes the record.
   */
  async startNewListing(auth: AuthContext, input: NewListingApplicationInput) {
    if (!auth.emailVerified)
      throw new ForbiddenException('Verify your account email before applying for a listing.');
    const db = this.prisma.db;
    const [category, authority, specialty, source] = await Promise.all([
      db.professionalCategory.findUnique({ where: { id: input.categoryId } }),
      db.registrationAuthorityCategory.findUnique({
        where: {
          authorityId_categoryId: {
            authorityId: input.registrationAuthorityId,
            categoryId: input.categoryId,
          },
        },
      }),
      input.specialtyId ? db.specialty.findUnique({ where: { id: input.specialtyId } }) : null,
      db.dataSource.upsert({
        where: { code: 'OWNER_SUBMISSION' },
        update: {},
        create: OWNER_SUBMISSION_SOURCE,
      }),
    ]);
    if (!category) throw new BadRequestException('Choose a professional category.');
    if (!authority)
      throw new BadRequestException(
        'This council does not register professionals of this category.',
      );
    if (input.specialtyId && !specialty) throw new BadRequestException('Unknown specialty.');

    // Already listed under this registration? Send them to claim that profile instead.
    const existing = await db.professionalRegistration.findUnique({
      where: {
        authorityId_registrationNumberNormalized: {
          authorityId: input.registrationAuthorityId,
          registrationNumberNormalized: normalizeRegistrationNumber(input.registrationNumber),
        },
      },
      include: { professional: { select: { slug: true, visibility: true } } },
    });
    if (existing) {
      throw new ConflictException(
        existing.professional.visibility === 'PUBLIC'
          ? `A profile with this registration number is already listed. Claim it at /claim-profile/${existing.professional.slug}/ instead.`
          : 'An application for this registration number is already being reviewed.',
      );
    }
    const open = await db.claim.count({
      where: { claimantUserId: auth.userId, createsListing: true, status: { in: OPEN_STATUSES } },
    });
    if (open > 0)
      throw new ConflictException(
        'You already have a listing application in progress. Continue it from your account.',
      );

    const base = slugify(
      [input.fullName, specialty?.name ?? category.name, input.city].filter(Boolean).join(' '),
    );
    const claim = await db.$transaction(async (tx) => {
      let slug = base;
      while (await tx.professional.findUnique({ where: { slug }, select: { id: true } })) {
        slug = `${base.slice(0, 72)}-${randomBytes(3).toString('hex')}`;
      }
      const professional = await tx.professional.create({
        data: {
          slug,
          fullName: input.fullName,
          professionalTitle: input.professionalTitle,
          categoryId: category.id,
          visibility: 'HIDDEN',
          ...(specialty && {
            specialties: { create: { specialtyId: specialty.id, isPrimary: true } },
          }),
        },
      });
      const [row] = await tx.$queryRaw<
        { seq: bigint }[]
      >`SELECT nextval('claim_reference_seq') AS seq`;
      const created = await tx.claim.create({
        data: {
          reference: formatClaimReference(new Date().getUTCFullYear(), Number(row!.seq)),
          type: 'PROFESSIONAL',
          professionalId: professional.id,
          claimantUserId: auth.userId,
          createsListing: true,
          status: 'DRAFT',
          submittedFullName: input.fullName,
          submittedEmail: input.email,
          submittedMobile: input.mobile,
          submittedCity: input.city,
          registrationAuthorityId: input.registrationAuthorityId,
          submittedRegistrationNumber: input.registrationNumber,
          declarationAcceptedAt: new Date(),
          privacyNoticeAcceptedAt: new Date(),
        },
      });
      await tx.recordSource.create({
        data: {
          professionalId: professional.id,
          dataSourceId: source.id,
          sourceReference: created.reference,
          collectedAt: new Date(),
        },
      });
      await this.transition(tx, created.id, 'SUBMITTED', auth.userId, 'New listing application');
      await this.transition(
        tx,
        created.id,
        'PENDING_CONTACT_VERIFICATION',
        null,
        'Contact code sent',
      );
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'claim.new_listing_created',
          entityType: 'claim',
          entityId: created.id,
          after: { professionalId: professional.id, slug },
        },
        tx,
      );
      return created;
    });
    await this.sendContactCode(auth.userId, claim.id, claim.submittedEmail, claim.reference);
    return this.getForClaimant(auth, claim.reference);
  }

  /**
   * A clinic, hospital or centre that is not listed yet applies for a listing (PRD 8.4). This
   * creates a HIDDEN institution with its main branch and address, and a claim on it, in one
   * transaction. Nothing is public until staff have checked the establishment's registration
   * (Clinical Establishments Act or state licence) and approved the claim.
   */
  async startNewInstitutionListing(auth: AuthContext, input: NewInstitutionListingInput) {
    if (!auth.emailVerified)
      throw new ForbiddenException('Verify your account email before registering a listing.');
    const db = this.prisma.db;
    const state = await db.state.findUnique({ where: { id: input.stateId } });
    if (!state) throw new BadRequestException('Choose a state.');
    const normalizedNumber = normalizeRegistrationNumber(input.registrationNumber);

    // 1. Same registration already on DoctorDM: claim that listing instead.
    const identifier = await db.institutionIdentifier.findUnique({
      where: {
        scheme_valueNormalized: {
          scheme: input.registrationScheme,
          valueNormalized: normalizedNumber,
        },
      },
      include: { institution: { select: { slug: true, visibility: true, deletedAt: true } } },
    });
    if (identifier && !identifier.institution.deletedAt) {
      throw new ConflictException(
        identifier.institution.visibility === 'PUBLIC'
          ? `A listing with this registration number is already on DoctorDM. Claim it at /claim-profile/clinic/${identifier.institution.slug}/ instead.`
          : 'An application for this registration number is already being reviewed.',
      );
    }
    // 2. Same registration in an application that is still open.
    const pending = await db.claim.findMany({
      where: {
        type: 'INSTITUTION',
        createsListing: true,
        status: { in: OPEN_STATUSES },
        submittedIdentifierScheme: input.registrationScheme,
      },
      select: { claimantUserId: true, submittedRegistrationNumber: true },
    });
    const samePending = pending.filter(
      (c) =>
        c.submittedRegistrationNumber &&
        normalizeRegistrationNumber(c.submittedRegistrationNumber) === normalizedNumber,
    );
    if (samePending.length) {
      throw new ConflictException(
        samePending.some((c) => c.claimantUserId === auth.userId)
          ? 'You already have an application in progress for this registration. Continue it from your account.'
          : 'An application for this registration number is already being reviewed.',
      );
    }
    const openForUser = await db.claim.count({
      where: {
        claimantUserId: auth.userId,
        type: 'INSTITUTION',
        createsListing: true,
        status: { in: OPEN_STATUSES },
      },
    });
    if (openForUser >= MAX_OPEN_INSTITUTION_APPLICATIONS) {
      throw new ConflictException(
        `You can have at most ${MAX_OPEN_INSTITUTION_APPLICATIONS} listing applications in progress. Finish one from your account first.`,
      );
    }

    // 3. A public listing with the same name in the same city: most likely already listed.
    const city = await db.city.findFirst({
      where: { stateId: state.id, name: { equals: input.city, mode: 'insensitive' } },
    });
    if (city && !input.confirmNotListed) {
      const key = nameKey(input.name);
      const candidates = await db.institution.findMany({
        where: {
          recordStatus: 'ACTIVE',
          visibility: 'PUBLIC',
          deletedAt: null,
          branches: { some: { deletedAt: null, address: { cityId: city.id } } },
          name: { contains: input.name.trim().split(/\s+/)[0]!, mode: 'insensitive' },
        },
        select: { name: true, slug: true, type: true, isClaimed: true },
        take: 50,
      });
      const matches = candidates.filter((c) => nameKey(c.name) === key).slice(0, 5);
      if (matches.length) {
        throw new ConflictException({
          message:
            'A clinic or hospital with this name is already listed in this city. If it is yours, claim it instead of registering again.',
          details: { matches },
        });
      }
    }

    const source = await db.dataSource.upsert({
      where: { code: 'OWNER_SUBMISSION' },
      update: {},
      create: OWNER_SUBMISSION_SOURCE,
    });
    const country = await db.country.findUniqueOrThrow({ where: { id: state.countryId } });
    const base = slugify(`${input.name} ${input.city}`);

    const claim = await db.$transaction(async (tx) => {
      let cityId = city?.id;
      if (!cityId) {
        // A town that is not in the reference list yet. City slugs are global, so add the state
        // when the plain name is taken (e.g. aurangabad-bihar).
        let citySlug = slugify(input.city);
        if (await tx.city.findUnique({ where: { slug: citySlug }, select: { id: true } }))
          citySlug = slugify(`${input.city} ${state.name}`);
        const created = await tx.city.upsert({
          where: { slug: citySlug },
          update: {},
          create: { stateId: state.id, name: input.city, slug: citySlug, isUserSubmitted: true },
        });
        if (created.stateId !== state.id)
          throw new BadRequestException('Check the city and state you entered.');
        cityId = created.id;
      }
      let slug = base;
      while (await tx.institution.findUnique({ where: { slug }, select: { id: true } })) {
        slug = `${base.slice(0, 72)}-${randomBytes(3).toString('hex')}`;
      }
      const address = await tx.address.create({
        data: {
          line1: input.addressLine,
          cityId,
          stateId: state.id,
          countryId: country.id,
          postalCode: input.postalCode,
        },
      });
      const institution = await tx.institution.create({
        data: {
          slug,
          name: input.name,
          type: input.type,
          website: input.website,
          visibility: 'HIDDEN',
          branches: {
            create: {
              name: input.name,
              slug: 'main',
              isMain: true,
              addressId: address.id,
              phone: input.publicPhone,
            },
          },
        },
      });
      const [row] = await tx.$queryRaw<
        { seq: bigint }[]
      >`SELECT nextval('claim_reference_seq') AS seq`;
      const now = new Date();
      const created = await tx.claim.create({
        data: {
          reference: formatClaimReference(now.getUTCFullYear(), Number(row!.seq)),
          type: 'INSTITUTION',
          institutionId: institution.id,
          claimantUserId: auth.userId,
          createsListing: true,
          status: 'DRAFT',
          submittedFullName: input.fullName,
          designation: input.designation,
          submittedEmail: input.officialEmail,
          submittedMobile: input.mobile,
          submittedCity: input.city,
          submittedIdentifierScheme: input.registrationScheme,
          submittedRegistrationNumber: input.registrationNumber,
          submittedRegistrationDetails: input.registrationAuthority,
          declarationAcceptedAt: now,
          privacyNoticeAcceptedAt: now,
        },
      });
      await tx.recordSource.create({
        data: {
          institutionId: institution.id,
          dataSourceId: source.id,
          sourceReference: created.reference,
          collectedAt: now,
        },
      });
      await this.transition(
        tx,
        created.id,
        'SUBMITTED',
        auth.userId,
        'New clinic or hospital listing application',
      );
      await this.transition(
        tx,
        created.id,
        'PENDING_CONTACT_VERIFICATION',
        null,
        'Contact code sent',
      );
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'claim.new_institution_listing_created',
          entityType: 'claim',
          entityId: created.id,
          after: { institutionId: institution.id, slug, type: input.type },
        },
        tx,
      );
      return created;
    });
    await this.sendContactCode(auth.userId, claim.id, claim.submittedEmail, claim.reference);
    return this.getForClaimant(auth, claim.reference);
  }

  async resendContactCode(auth: AuthContext, reference: string) {
    const claim = await this.ownClaim(auth, reference);
    if (claim.status !== 'PENDING_CONTACT_VERIFICATION')
      throw new BadRequestException('Contact details are already verified.');
    await this.sendContactCode(auth.userId, claim.id, claim.submittedEmail, claim.reference);
  }

  async verifyContact(auth: AuthContext, reference: string, code: string) {
    const claim = await this.ownClaim(auth, reference);
    if (claim.status !== 'PENDING_CONTACT_VERIFICATION')
      throw new BadRequestException('Contact details are already verified.');
    await this.codes.consume({
      userId: auth.userId,
      purpose: 'CLAIM_CONTACT',
      subjectId: claim.id,
      code,
    });
    await this.prisma.db.$transaction(async (tx) => {
      await tx.claim.update({ where: { id: claim.id }, data: { contactVerifiedAt: new Date() } });
      await this.transition(
        tx,
        claim.id,
        'AWAITING_DOCUMENTS',
        auth.userId,
        'Contact email verified',
      );
    });
    return this.getForClaimant(auth, reference);
  }

  async addDocument(
    auth: AuthContext,
    reference: string,
    documentType: ClaimDocumentType,
    file: { buffer: Buffer; originalname: string; size: number } | undefined,
  ) {
    const claim = await this.ownClaim(auth, reference);
    if (!DOCUMENT_STATUSES.includes(claim.status))
      throw new BadRequestException('Documents cannot be added at this stage.');
    if (!file || file.size === 0) throw new BadRequestException('Choose a file to upload.');
    if (file.size > CLAIM_DOCUMENT_MAX_BYTES)
      throw new BadRequestException('Files must be 10 MB or smaller.');
    const mime = sniffMime(file.buffer);
    if (!mime) throw new BadRequestException('Upload a PDF, JPEG or PNG file.');
    const db = this.prisma.db;
    if (
      (await db.claimDocument.count({ where: { claimId: claim.id, deletedAt: null } })) >=
      MAX_DOCUMENTS
    ) {
      throw new BadRequestException(`A claim can have at most ${MAX_DOCUMENTS} documents.`);
    }
    const storageKey = await this.storage.put(`claims/${claim.id}`, file.buffer);
    const doc = await db.claimDocument.create({
      data: {
        claimId: claim.id,
        documentType,
        storageKey,
        originalFilename: file.originalname.replace(/[^\w.\- ]/g, '_').slice(0, 120),
        mimeType: mime,
        sizeBytes: file.size,
        sha256: createHash('sha256').update(file.buffer).digest('hex'),
        uploadedById: auth.userId,
        // Malware scanning is not connected yet; reviewers see PENDING until it is (PRD 7.8).
        scanStatus: 'PENDING',
      },
    });
    await this.audit.log({
      actorId: auth.userId,
      action: 'claim.document_uploaded',
      entityType: 'claim',
      entityId: claim.id,
      after: { documentId: doc.id, documentType },
    });
    return {
      id: doc.id,
      documentType: doc.documentType,
      originalFilename: doc.originalFilename,
      sizeBytes: doc.sizeBytes,
    };
  }

  async submitForReview(auth: AuthContext, reference: string) {
    const claim = await this.ownClaim(auth, reference);
    if (!DOCUMENT_STATUSES.includes(claim.status))
      throw new BadRequestException('This claim cannot be submitted now.');
    const types = new Set(
      (
        await this.prisma.db.claimDocument.findMany({
          where: { claimId: claim.id, deletedAt: null },
        })
      ).map((d) => d.documentType),
    );
    const missing = requiredDocuments(claim).filter((t) => !types.has(t));
    if (missing.length)
      throw new BadRequestException(`Upload these documents first: ${missing.join(', ')}.`);
    await this.prisma.db.$transaction(async (tx) => {
      await tx.claim.update({ where: { id: claim.id }, data: { submittedAt: new Date() } });
      await this.transition(
        tx,
        claim.id,
        'UNDER_REVIEW',
        auth.userId,
        'Documents submitted for review',
      );
      await this.refreshLabels(tx, claim);
    });
    await this.mail.send({
      to: claim.submittedEmail,
      subject: `Claim ${claim.reference} received`,
      text: `We have received your claim ${claim.reference}. Our verification team will review it and email you.`,
    });
    return this.getForClaimant(auth, reference);
  }

  async withdraw(auth: AuthContext, reference: string) {
    const claim = await this.ownClaim(auth, reference);
    await this.prisma.db.$transaction(async (tx) => {
      await this.transition(tx, claim.id, 'WITHDRAWN', auth.userId, 'Withdrawn by claimant');
      await this.refreshLabels(tx, claim);
    });
    return this.getForClaimant(auth, reference);
  }

  async listForClaimant(auth: AuthContext) {
    const claims = await this.prisma.db.claim.findMany({
      where: { claimantUserId: auth.userId },
      orderBy: { createdAt: 'desc' },
      include: {
        professional: { select: { fullName: true, slug: true } },
        institution: { select: { name: true, slug: true, type: true } },
      },
    });
    return claims.map((c) => ({
      reference: c.reference,
      type: c.type,
      status: c.status,
      createsListing: c.createsListing,
      createdAt: c.createdAt,
      professional: c.professional,
      institution: c.institution,
    }));
  }

  async getForClaimant(auth: AuthContext, reference: string) {
    const claim = await this.prisma.db.claim.findFirst({
      where: { reference, claimantUserId: auth.userId },
      include: {
        professional: { select: { fullName: true, slug: true } },
        institution: { select: { name: true, slug: true, type: true } },
        registrationAuthority: { select: { name: true } },
        documents: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
        events: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!claim) throw new NotFoundException('Claim not found.');
    return {
      reference: claim.reference,
      type: claim.type,
      status: claim.status,
      createsListing: claim.createsListing,
      requiredDocuments: requiredDocuments(claim),
      professional: claim.professional,
      institution: claim.institution,
      submittedFullName: claim.submittedFullName,
      designation: claim.designation,
      submittedRegistrationDetails: claim.submittedRegistrationDetails,
      submittedIdentifierScheme: claim.submittedIdentifierScheme,
      submittedEmail: claim.submittedEmail,
      registrationAuthority: claim.registrationAuthority?.name ?? null,
      submittedRegistrationNumber: claim.submittedRegistrationNumber,
      decisionReason: ['REJECTED', 'ADDITIONAL_INFORMATION_REQUIRED'].includes(claim.status)
        ? claim.decisionReason
        : null,
      documents: claim.documents.map((d) => ({
        id: d.id,
        documentType: d.documentType,
        originalFilename: d.originalFilename,
        sizeBytes: d.sizeBytes,
        uploadedAt: d.createdAt,
      })),
      history: claim.events.map((e) => ({ status: e.toStatus, at: e.createdAt })),
      createdAt: claim.createdAt,
    };
  }

  // ── Staff ─────────────────────────────────────────────────────────────────────

  async listForReview(status?: ClaimStatus) {
    const claims = await this.prisma.db.claim.findMany({
      where: status
        ? { status }
        : { status: { in: ['UNDER_REVIEW', 'ADDITIONAL_INFORMATION_REQUIRED'] } },
      orderBy: [{ submittedAt: 'asc' }, { createdAt: 'asc' }],
      take: 200,
      include: {
        professional: {
          select: { fullName: true, slug: true, category: { select: { name: true } } },
        },
        institution: { select: { name: true, slug: true, type: true } },
        registrationAuthority: { select: { shortName: true } },
        _count: { select: { documents: true } },
      },
    });
    return claims.map((c) => ({
      reference: c.reference,
      type: c.type,
      status: c.status,
      createsListing: c.createsListing,
      submittedFullName: c.submittedFullName,
      professional: c.professional,
      institution: c.institution,
      registrationAuthority: c.registrationAuthority?.shortName ?? null,
      submittedRegistrationNumber: c.submittedRegistrationNumber,
      documentCount: c._count.documents,
      submittedAt: c.submittedAt,
    }));
  }

  async getForReview(reference: string) {
    const claim = await this.prisma.db.claim.findUnique({
      where: { reference },
      include: {
        professional: {
          include: {
            category: true,
            registrations: { include: { authority: true } },
            qualifications: { include: { qualification: true } },
          },
        },
        institution: {
          include: {
            identifiers: true,
            branches: {
              where: { deletedAt: null },
              orderBy: { isMain: 'desc' },
              include: { address: { include: { city: true, state: true } } },
            },
          },
        },
        claimant: {
          select: { email: true, fullName: true, emailVerifiedAt: true, createdAt: true },
        },
        registrationAuthority: true,
        documents: { where: { deletedAt: null }, orderBy: { createdAt: 'asc' } },
        events: { orderBy: { createdAt: 'asc' }, include: { actor: { select: { email: true } } } },
      },
    });
    if (!claim) throw new NotFoundException('Claim not found.');
    const { documents, ...rest } = claim;
    return {
      ...rest,
      requiredDocuments: requiredDocuments(claim),
      // Storage keys never leave the API.
      documents: documents.map(({ storageKey: _key, ...d }) => d),
    };
  }

  async openDocument(auth: AuthContext, reference: string, documentId: string) {
    const doc = await this.prisma.db.claimDocument.findFirst({
      where: { id: documentId, deletedAt: null, claim: { reference } },
    });
    if (!doc) throw new NotFoundException('Document not found.');
    await this.audit.log({
      actorId: auth.userId,
      action: 'claim.document_viewed',
      entityType: 'claim',
      entityId: doc.claimId,
      after: { documentId: doc.id },
    });
    return {
      stream: this.storage.read(doc.storageKey),
      mimeType: doc.mimeType,
      filename: doc.originalFilename,
    };
  }

  async decide(auth: AuthContext, reference: string, input: ClaimDecisionInput) {
    const db = this.prisma.db;
    const claim = await db.claim.findUnique({ where: { reference } });
    if (!claim) throw new NotFoundException('Claim not found.');
    if (claim.claimantUserId === auth.userId)
      throw new ForbiddenException('You cannot review your own claim.');

    const to: ClaimStatus = {
      APPROVE: 'APPROVED',
      REJECT: 'REJECTED',
      REQUEST_INFORMATION: 'ADDITIONAL_INFORMATION_REQUIRED',
      SUSPEND: 'SUSPENDED',
    }[input.action] as ClaimStatus;
    if (!canTransitionClaim(claim.status, to)) {
      throw new BadRequestException(`A claim that is ${claim.status} cannot be moved to ${to}.`);
    }
    if (input.verification) {
      const allowed: readonly string[] =
        claim.type === 'INSTITUTION' ? INSTITUTION_CLAIM_SCOPES : PROFESSIONAL_CLAIM_SCOPES;
      const wrong = input.verification.scope.filter((s) => !allowed.includes(s));
      if (wrong.length)
        throw new BadRequestException(
          `These checks do not apply to this claim: ${wrong.join(', ')}.`,
        );
    }

    await db.$transaction(async (tx) => {
      await tx.claim.update({
        where: { id: claim.id },
        data: { decidedAt: new Date(), decidedById: auth.userId, decisionReason: input.reason },
      });
      await this.transition(tx, claim.id, to, auth.userId, input.reason);
      if (to === 'APPROVED') {
        if (claim.type === 'INSTITUTION') await this.approveInstitution(tx, auth, claim, input);
        else await this.approve(tx, auth, claim, input);
      }
      if (to === 'SUSPENDED' && claim.professionalId) {
        await tx.professionalAccountUser.updateMany({
          where: { grantedByClaimId: claim.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.professional.update({
          where: { id: claim.professionalId },
          // A listing that only exists because of this claim is taken down with it.
          data: { isClaimed: false, ...(claim.createsListing && { visibility: 'HIDDEN' }) },
        });
      }
      if (to === 'SUSPENDED' && claim.institutionId) {
        // Suspending the claim removes every access it led to, including users the owner added.
        await tx.institutionAccountUser.updateMany({
          where: { institutionId: claim.institutionId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.institution.update({
          where: { id: claim.institutionId },
          // A listing that only exists because of this claim is taken down with it.
          data: { isClaimed: false, ...(claim.createsListing && { visibility: 'HIDDEN' }) },
        });
      }
      await this.refreshLabels(tx, claim);
      await this.audit.log(
        {
          actorId: auth.userId,
          action: `claim.${input.action.toLowerCase()}`,
          entityType: 'claim',
          entityId: claim.id,
          before: { status: claim.status },
          after: { status: to, reason: input.reason },
        },
        tx,
      );
    });

    const message: Record<string, string> = {
      APPROVED:
        claim.type === 'INSTITUTION'
          ? claim.createsListing
            ? `Your listing application ${claim.reference} has been approved. Your clinic or hospital is now live on DoctorDM and you can manage it from the clinic dashboard after logging in.`
            : `Your claim ${claim.reference} has been approved. You can now manage your listing from the clinic dashboard.`
          : claim.createsListing
            ? `Your listing application ${claim.reference} has been approved. Your DoctorDM profile is now live and you can manage it from your dashboard.`
            : `Your claim ${claim.reference} has been approved. You can now manage your DoctorDM profile.`,
      REJECTED: `Your claim ${claim.reference} was not approved. Reason: ${input.reason}`,
      ADDITIONAL_INFORMATION_REQUIRED: `We need more information for claim ${claim.reference}: ${input.reason}`,
      SUSPENDED: `Access granted by claim ${claim.reference} has been suspended. Reason: ${input.reason}`,
    };
    await this.mail.send({
      to: claim.submittedEmail,
      subject: `Update on claim ${claim.reference}`,
      text: message[to]!,
    });
    // Refer-a-friend: an invited professional or institution counts once approved.
    if (to === 'APPROVED') await this.referrals.onClaimApproved(claim.id);
    // The public profile's verification label changed: let search engines recrawl it.
    if (to === 'APPROVED' || to === 'SUSPENDED') {
      this.seo.notifyProfessionalChanged(claim.professionalId);
      this.seo.notifyInstitutionChanged(claim.institutionId);
    }
    return this.getForReview(reference);
  }

  // ── Internals ─────────────────────────────────────────────────────────────────

  /** Approval (PRD 7.3 step 14), inside the decision transaction. */
  private async approve(
    tx: Tx,
    auth: AuthContext,
    claim: Prisma.ClaimGetPayload<object>,
    input: ClaimDecisionInput,
  ) {
    if (
      !claim.professionalId ||
      !claim.registrationAuthorityId ||
      !claim.submittedRegistrationNumber
    ) {
      throw new BadRequestException('This claim has no registration details to verify.');
    }
    const source = await tx.verificationSource.findUnique({
      where: { code: input.verification!.sourceCode },
    });
    if (!source) throw new BadRequestException('Unknown verification source.');

    const normalized = normalizeRegistrationNumber(claim.submittedRegistrationNumber);
    let registration = await tx.professionalRegistration.findUnique({
      where: {
        authorityId_registrationNumberNormalized: {
          authorityId: claim.registrationAuthorityId,
          registrationNumberNormalized: normalized,
        },
      },
    });
    if (registration && registration.professionalId !== claim.professionalId) {
      throw new ConflictException(
        'This registration number belongs to a different profile. Resolve the duplicate first.',
      );
    }
    registration ??= await tx.professionalRegistration.create({
      data: {
        professionalId: claim.professionalId,
        authorityId: claim.registrationAuthorityId,
        registrationNumber: claim.submittedRegistrationNumber,
        registrationNumberNormalized: normalized,
      },
    });
    const now = new Date();
    await tx.professionalRegistration.update({
      where: { id: registration.id },
      data: { status: 'ACTIVE', verifiedAt: now, lastReverifiedAt: now },
    });
    const record = await tx.verificationRecord.create({
      data: {
        registrationId: registration.id,
        claimId: claim.id,
        sourceId: source.id,
        sourceReference: input.verification!.sourceReference,
        scope: input.verification!.scope,
        result: 'CONFIRMED',
        reviewerId: auth.userId,
        checkedAt: now,
        expiresAt: new Date(now.getTime() + REVERIFY_AFTER_MS),
        notes: input.reason,
      },
    });
    await tx.verificationEvent.create({
      data: {
        verificationRecordId: record.id,
        toStatus: 'CONFIRMED',
        actorId: auth.userId,
        reason: input.reason,
      },
    });
    await tx.professionalAccountUser.create({
      data: {
        userId: claim.claimantUserId,
        professionalId: claim.professionalId,
        role: 'OWNER',
        grantedByClaimId: claim.id,
      },
    });
    await tx.professional.update({
      where: { id: claim.professionalId },
      data: {
        isClaimed: true,
        lastVerifiedAt: now,
        lastConfirmedAt: now,
        // A new listing goes live only now, after its registration has been checked.
        ...(claim.createsListing && { visibility: 'PUBLIC' as const }),
      },
    });
  }

  /**
   * Institution approval (PRD 8.4). The reviewer records which register or document confirmed the
   * establishment; the representative becomes the listing's owner. Institution access never
   * grants rights over any professional's credentials (PRD 8.5).
   */
  private async approveInstitution(
    tx: Tx,
    auth: AuthContext,
    claim: Prisma.ClaimGetPayload<object>,
    input: ClaimDecisionInput,
  ) {
    if (!claim.institutionId) throw new BadRequestException('This claim has no listing.');
    const source = await tx.verificationSource.findUnique({
      where: { code: input.verification!.sourceCode },
    });
    if (!source) throw new BadRequestException('Unknown verification source.');
    const now = new Date();
    const record = await tx.verificationRecord.create({
      data: {
        institutionId: claim.institutionId,
        claimId: claim.id,
        sourceId: source.id,
        sourceReference: input.verification!.sourceReference,
        scope: input.verification!.scope,
        result: 'CONFIRMED',
        reviewerId: auth.userId,
        checkedAt: now,
        expiresAt: new Date(now.getTime() + REVERIFY_AFTER_MS),
        notes: input.reason,
      },
    });
    await tx.verificationEvent.create({
      data: {
        verificationRecordId: record.id,
        toStatus: 'CONFIRMED',
        actorId: auth.userId,
        reason: input.reason,
      },
    });
    // A re-approval after suspension reuses the claimant's row instead of adding a second one.
    await tx.institutionAccountUser.upsert({
      where: {
        userId_institutionId: { userId: claim.claimantUserId, institutionId: claim.institutionId },
      },
      create: {
        userId: claim.claimantUserId,
        institutionId: claim.institutionId,
        role: 'OWNER',
        grantedByClaimId: claim.id,
      },
      update: { role: 'OWNER', revokedAt: null, grantedByClaimId: claim.id },
    });
    if (claim.submittedIdentifierScheme && claim.submittedRegistrationNumber) {
      // The establishment's registration becomes a recorded identifier only once it is checked.
      const valueNormalized = normalizeRegistrationNumber(claim.submittedRegistrationNumber);
      const existing = await tx.institutionIdentifier.findUnique({
        where: {
          scheme_valueNormalized: { scheme: claim.submittedIdentifierScheme, valueNormalized },
        },
      });
      if (existing && existing.institutionId !== claim.institutionId) {
        throw new ConflictException(
          'This registration number belongs to a different listing. Resolve the duplicate first.',
        );
      }
      if (!existing) {
        await tx.institutionIdentifier.create({
          data: {
            institutionId: claim.institutionId,
            scheme: claim.submittedIdentifierScheme,
            value: claim.submittedRegistrationNumber,
            valueNormalized,
            issuedBy: claim.submittedRegistrationDetails,
          },
        });
      }
    }
    await tx.institution.update({
      where: { id: claim.institutionId },
      data: {
        isClaimed: true,
        lastVerifiedAt: now,
        // A new listing goes live only now, after its registration has been checked.
        ...(claim.createsListing && { visibility: 'PUBLIC' as const }),
      },
    });
  }

  private async refreshLabels(
    tx: Tx,
    claim: { professionalId: string | null; institutionId: string | null },
  ) {
    await this.refreshProfessionalLabel(tx, claim.professionalId);
    await this.refreshInstitutionLabel(tx, claim.institutionId);
  }

  /** Same derivation as professionals: what was checked, by whom, and whether it is still current. */
  private async refreshInstitutionLabel(tx: Tx, institutionId: string | null) {
    if (!institutionId) return;
    const [institution, checks, underReview] = await Promise.all([
      tx.institution.findUniqueOrThrow({ where: { id: institutionId } }),
      tx.verificationRecord.findMany({
        where: { OR: [{ institutionId }, { branch: { institutionId } }] },
      }),
      tx.claim.count({
        where: {
          institutionId,
          status: { in: ['UNDER_REVIEW', 'ADDITIONAL_INFORMATION_REQUIRED'] },
        },
      }),
    ]);
    const label = deriveInstitutionLabel({
      claimed: institution.isClaimed,
      claimUnderReview: underReview > 0,
      checks: checks.map((c) => ({
        result: c.result,
        expiresAt: c.expiresAt,
        scope: c.scope,
        institutionLevel: c.institutionId !== null,
      })),
    });
    await tx.institution.update({
      where: { id: institutionId },
      data: { verificationLabel: label },
    });
  }

  /** Move a claim through the state machine (PRD 7.5) and log the change. */
  private async transition(
    tx: Tx,
    claimId: string,
    to: ClaimStatus,
    actorId: string | null,
    reason: string,
  ) {
    const claim = await tx.claim.findUniqueOrThrow({ where: { id: claimId } });
    if (!canTransitionClaim(claim.status, to)) {
      throw new BadRequestException(`A claim that is ${claim.status} cannot be moved to ${to}.`);
    }
    await tx.claim.update({ where: { id: claimId }, data: { status: to } });
    await tx.verificationEvent.create({
      data: { claimId, fromStatus: claim.status, toStatus: to, actorId, reason },
    });
  }

  /** Public label is always derived (PRD 6.4), never set by hand. */
  private async refreshProfessionalLabel(tx: Tx, professionalId: string | null) {
    if (!professionalId) return;
    const [professional, checks, underReview] = await Promise.all([
      tx.professional.findUniqueOrThrow({ where: { id: professionalId } }),
      tx.verificationRecord.findMany({ where: { registration: { professionalId } } }),
      tx.claim.count({
        where: {
          professionalId,
          status: { in: ['UNDER_REVIEW', 'ADDITIONAL_INFORMATION_REQUIRED'] },
        },
      }),
    ]);
    const label = deriveProfessionalLabel({
      claimed: professional.isClaimed,
      claimUnderReview: underReview > 0,
      registrationChecks: checks.map((c) => ({ result: c.result, expiresAt: c.expiresAt })),
      hasUnverifiedSubmittedInfo: false,
    });
    await tx.professional.update({
      where: { id: professionalId },
      data: { verificationLabel: label },
    });
  }

  private async sendContactCode(userId: string, claimId: string, email: string, reference: string) {
    const code = await this.codes.issue({
      userId,
      purpose: 'CLAIM_CONTACT',
      target: email,
      subjectId: claimId,
    });
    await this.mail.send({
      to: email,
      subject: `Verify your contact email for claim ${reference}`,
      text: `Your DoctorDM code for claim ${reference} is ${code}. It expires in 10 minutes.`,
    });
  }

  private async ownClaim(auth: AuthContext, reference: string) {
    const claim = await this.prisma.db.claim.findFirst({
      where: { reference, claimantUserId: auth.userId },
    });
    if (!claim) throw new NotFoundException('Claim not found.');
    return claim;
  }
}
