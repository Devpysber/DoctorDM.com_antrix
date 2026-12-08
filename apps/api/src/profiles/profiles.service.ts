import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type ProfileChangeRequest, type ReviewStatus } from '@doctordm/database';
import type {
  ConsultationHoursInput,
  OnlineConsultationInput,
  ProfessionalDetailsInput,
  ProfileChangeDecisionInput,
  ProfileChangeRequestInput,
} from '@doctordm/validation';
import { AuditService } from '../audit/audit.service';
import { INSTITUTION_FIELD_PATH, InstitutionsService } from '../institutions/institutions.service';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

type Client = { ip?: string; userAgent?: string };

/** Field paths used in profile_change_requests for each reviewed change. */
const FIELD_PATH = {
  NAME: 'fullName',
  QUALIFICATION_ADD: 'qualifications.add',
  AFFILIATION_ADD: 'affiliations.add',
} as const;
/** Credential changes: only the profile owner may request them (not a manager). */
const OWNER_ONLY = new Set<string>([FIELD_PATH.NAME, FIELD_PATH.QUALIFICATION_ADD]);

@Injectable()
export class ProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly institutions: InstitutionsService,
  ) {}

  // ── Owner dashboard ──────────────────────────────────────────────────────────

  /** Profiles this user may manage: only access rows granted by an approved claim or staff. */
  async listMine(auth: AuthContext) {
    const rows = await this.prisma.db.professionalAccountUser.findMany({
      where: { userId: auth.userId, revokedAt: null, professional: { deletedAt: null } },
      include: {
        professional: {
          select: { id: true, slug: true, fullName: true, verificationLabel: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({ role: r.role, ...r.professional }));
  }

  async overview(auth: AuthContext, professionalId: string) {
    const role = await this.requireAccess(auth, professionalId);
    const db = this.prisma.db;
    const p = await db.professional.findUniqueOrThrow({
      where: { id: professionalId },
      include: {
        category: { select: { name: true } },
        registrations: {
          where: { deletedAt: null },
          include: {
            authority: { select: { name: true, shortName: true } },
            verificationRecords: { orderBy: { checkedAt: 'desc' }, take: 1 },
          },
        },
        qualifications: {
          include: { qualification: { select: { name: true, abbreviation: true } } },
          orderBy: { completionYear: 'asc' },
        },
        specialties: { include: { specialty: { select: { name: true } } } },
        affiliations: {
          where: { status: { not: 'ENDED' } },
          orderBy: { isPrimary: 'desc' },
          include: {
            institution: { select: { name: true, slug: true, type: true } },
            branch: { select: { name: true } },
          },
        },
      },
    });
    const changes = await db.profileChangeRequest.findMany({
      where: { professionalId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { requestedBy: { select: { fullName: true, email: true } } },
    });

    const missing: string[] = [];
    if (!p.professionalTitle)
      missing.push('Add a professional title, like "Consultant Cardiologist".');
    if (!p.about) missing.push('Write a short introduction about your practice.');
    if (p.qualifications.length === 0) missing.push('Add your qualifications.');
    if (p.affiliations.length === 0) missing.push('Add the hospital or clinic where you practise.');
    else if (p.affiliations.some((a) => !a.consultationHours))
      missing.push('Add consultation hours for each place you practise.');

    return {
      role,
      profile: {
        id: p.id,
        slug: p.slug,
        fullName: p.fullName,
        professionalTitle: p.professionalTitle,
        about: p.about,
        onlineConsultModes: p.onlineConsultModes,
        onlineConsultUrl: p.onlineConsultUrl,
        category: p.category.name,
        verificationLabel: p.verificationLabel,
        isClaimed: p.isClaimed,
        isSample: p.isSample,
        lastVerifiedAt: p.lastVerifiedAt,
      },
      registrations: p.registrations.map((r) => ({
        id: r.id,
        authority: r.authority.shortName ?? r.authority.name,
        registrationNumber: r.registrationNumber,
        status: r.status,
        lastCheck: r.verificationRecords[0]
          ? {
              result: r.verificationRecords[0].result,
              checkedAt: r.verificationRecords[0].checkedAt,
              expiresAt: r.verificationRecords[0].expiresAt,
            }
          : null,
      })),
      qualifications: p.qualifications.map((q) => ({
        id: q.id,
        name: q.qualification.abbreviation,
        fullName: q.qualification.name,
        awardingInstitution: q.awardingInstitution,
        completionYear: q.completionYear,
        verificationStatus: q.verificationStatus,
      })),
      specialties: p.specialties.map((s) => ({ name: s.specialty.name, isPrimary: s.isPrimary })),
      affiliations: p.affiliations.map((a) => ({
        id: a.id,
        institution: a.institution,
        branch: a.branch?.name ?? null,
        role: a.role,
        status: a.status,
        consultationHours: a.consultationHours,
      })),
      missing,
      changes: changes.map((c) => this.presentChange(c, c.requestedBy)),
    };
  }

  /** Choices for the change request forms: qualifications for this profession, institutions by name. */
  async options(auth: AuthContext, professionalId: string, q?: string) {
    await this.requireAccess(auth, professionalId);
    const db = this.prisma.db;
    const p = await db.professional.findUniqueOrThrow({ where: { id: professionalId } });
    const [qualifications, institutions] = await Promise.all([
      db.qualification.findMany({
        where: { OR: [{ categoryId: p.categoryId }, { categoryId: null }] },
        select: { id: true, name: true, abbreviation: true },
        orderBy: { name: 'asc' },
      }),
      q && q.trim().length >= 2
        ? db.institution.findMany({
            where: {
              deletedAt: null,
              recordStatus: 'ACTIVE',
              name: { contains: q.trim(), mode: 'insensitive' },
            },
            select: { id: true, name: true, type: true },
            orderBy: { name: 'asc' },
            take: 10,
          })
        : Promise.resolve([]),
    ]);
    return { qualifications, institutions };
  }

  /** Non-verified details: applied at once, and kept in the change history and audit log. */
  async updateDetails(
    auth: AuthContext,
    professionalId: string,
    input: ProfessionalDetailsInput,
    client: Client,
  ) {
    await this.requireAccess(auth, professionalId);
    return this.prisma.db.$transaction(async (tx) => {
      const before = await tx.professional.findUniqueOrThrow({ where: { id: professionalId } });
      const fields = (['professionalTitle', 'about'] as const).filter(
        (f) => input[f] !== undefined && input[f] !== before[f],
      );
      if (fields.length === 0) return { changed: [] };
      await tx.professional.update({
        where: { id: professionalId },
        data: Object.fromEntries(fields.map((f) => [f, input[f]])),
      });
      for (const f of fields) {
        await this.recordDirectChange(tx, auth, {
          professionalId,
          fieldPath: f,
          oldValue: before[f],
          newValue: input[f] ?? null,
        });
      }
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'professional.details_updated',
          entityType: 'professional',
          entityId: professionalId,
          before: Object.fromEntries(fields.map((f) => [f, before[f]])),
          after: Object.fromEntries(fields.map((f) => [f, input[f] ?? null])),
          ...client,
        },
        tx,
      );
      return { changed: fields };
    });
  }

  async updateConsultationHours(
    auth: AuthContext,
    professionalId: string,
    affiliationId: string,
    input: ConsultationHoursInput,
    client: Client,
  ) {
    await this.requireAccess(auth, professionalId);
    const hours: Record<string, string> = {};
    for (const row of input.hours) {
      if (hours[row.days]) throw new BadRequestException(`"${row.days}" is listed twice.`);
      hours[row.days] = row.hours;
    }
    const value = Object.keys(hours).length ? hours : null;
    return this.prisma.db.$transaction(async (tx) => {
      const affiliation = await tx.professionalInstitution.findFirst({
        where: { id: affiliationId, professionalId, status: { not: 'ENDED' } },
      });
      if (!affiliation) throw new NotFoundException('Practice location not found.');
      await tx.professionalInstitution.update({
        where: { id: affiliationId },
        data: { consultationHours: value ?? Prisma.DbNull },
      });
      await this.recordDirectChange(tx, auth, {
        professionalId,
        fieldPath: `affiliations.${affiliationId}.consultationHours`,
        oldValue: affiliation.consultationHours,
        newValue: value,
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'professional.consultation_hours_updated',
          entityType: 'professional_institution',
          entityId: affiliationId,
          before: (affiliation.consultationHours ?? null) as Prisma.InputJsonValue,
          after: value as Prisma.InputJsonValue,
          ...client,
        },
        tx,
      );
      return { consultationHours: value };
    });
  }

  /** Online consultation is a factual, unverified field: applied directly and logged. */
  async updateOnlineConsultation(
    auth: AuthContext,
    professionalId: string,
    input: OnlineConsultationInput,
    client: Client,
  ) {
    await this.requireAccess(auth, professionalId);
    return this.prisma.db.$transaction(async (tx) => {
      const before = await tx.professional.findUniqueOrThrow({ where: { id: professionalId } });
      const old = { modes: before.onlineConsultModes, bookingUrl: before.onlineConsultUrl };
      await tx.professional.update({
        where: { id: professionalId },
        data: { onlineConsultModes: input.modes, onlineConsultUrl: input.bookingUrl },
      });
      await this.recordDirectChange(tx, auth, {
        professionalId,
        fieldPath: 'onlineConsultation',
        oldValue: old,
        newValue: input,
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'professional.online_consultation_updated',
          entityType: 'professional',
          entityId: professionalId,
          before: old,
          after: input,
          ...client,
        },
        tx,
      );
      return input;
    });
  }

  /** Name, qualification and association changes wait for staff review (PRD 11.3). */
  async requestChange(
    auth: AuthContext,
    professionalId: string,
    input: ProfileChangeRequestInput,
    client: Client,
  ) {
    const role = await this.requireAccess(auth, professionalId);
    const fieldPath = FIELD_PATH[input.kind];
    if (OWNER_ONLY.has(fieldPath) && role !== 'OWNER')
      throw new ForbiddenException('Only the profile owner can request credential changes.');
    const db = this.prisma.db;
    const professional = await db.professional.findUniqueOrThrow({ where: { id: professionalId } });

    let oldValue: Prisma.InputJsonValue | null = null;
    let newValue: Prisma.InputJsonObject;
    switch (input.kind) {
      case 'NAME':
        if (input.fullName === professional.fullName)
          throw new BadRequestException('That is already the name on your profile.');
        oldValue = { fullName: professional.fullName };
        newValue = { fullName: input.fullName };
        break;
      case 'QUALIFICATION_ADD': {
        const q = await db.qualification.findUnique({ where: { id: input.qualificationId } });
        if (!q) throw new BadRequestException('Unknown qualification.');
        if (q.categoryId && q.categoryId !== professional.categoryId)
          throw new BadRequestException('That qualification does not match your profession.');
        const exists = await db.professionalQualification.count({
          where: { professionalId, qualificationId: q.id },
        });
        if (exists) throw new ConflictException('That qualification is already on your profile.');
        newValue = {
          qualificationId: q.id,
          label: q.abbreviation,
          awardingInstitution: input.awardingInstitution ?? null,
          completionYear: input.completionYear ?? null,
        };
        break;
      }
      case 'AFFILIATION_ADD': {
        const inst = await db.institution.findFirst({
          where: { id: input.institutionId, deletedAt: null, recordStatus: 'ACTIVE' },
        });
        if (!inst) throw new BadRequestException('Unknown hospital or clinic.');
        const exists = await db.professionalInstitution.count({
          where: { professionalId, institutionId: inst.id, status: { not: 'ENDED' } },
        });
        if (exists) throw new ConflictException('That place is already on your profile.');
        // A claimed clinic confirms its own doctors; staff review only unclaimed listings.
        if (inst.isClaimed)
          return this.proposeToClaimedInstitution(auth, professionalId, inst, input, client);
        newValue = { institutionId: inst.id, label: inst.name, role: input.role ?? null };
        break;
      }
    }

    const pending = await db.profileChangeRequest.findMany({
      where: { professionalId, fieldPath, status: 'PENDING' },
    });
    const duplicate = pending.some((r) => {
      const v = r.newValue as Record<string, unknown> | null;
      return (
        input.kind === 'NAME' ||
        (input.kind === 'QUALIFICATION_ADD' && v?.qualificationId === input.qualificationId) ||
        (input.kind === 'AFFILIATION_ADD' && v?.institutionId === input.institutionId)
      );
    });
    if (duplicate) throw new ConflictException('You already have this change waiting for review.');

    return db.$transaction(async (tx) => {
      const request = await tx.profileChangeRequest.create({
        data: {
          professionalId,
          fieldPath,
          oldValue: oldValue ?? undefined,
          newValue,
          reason: input.reason || null,
          requestedById: auth.userId,
        },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'profile_change.requested',
          entityType: 'profile_change_request',
          entityId: request.id,
          after: { professionalId, fieldPath, newValue, status: 'PENDING' },
          ...client,
        },
        tx,
      );
      return this.presentChange(request);
    });
  }

  private async proposeToClaimedInstitution(
    auth: AuthContext,
    professionalId: string,
    inst: { id: string; name: string },
    input: Extract<ProfileChangeRequestInput, { kind: 'AFFILIATION_ADD' }>,
    client: Client,
  ) {
    return this.prisma.db.$transaction(async (tx) => {
      const link = await tx.professionalInstitution.create({
        data: {
          professionalId,
          institutionId: inst.id,
          role: input.role || null,
          status: 'PROPOSED_BY_PROFESSIONAL',
        },
      });
      await this.recordDirectChange(tx, auth, {
        professionalId,
        fieldPath: FIELD_PATH.AFFILIATION_ADD,
        oldValue: null,
        newValue: { institutionId: inst.id, label: inst.name, role: input.role ?? null },
        note: 'Sent to the clinic to confirm.',
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'professional.affiliation_proposed',
          entityType: 'professional_institution',
          entityId: link.id,
          after: { institutionId: inst.id, status: link.status },
          ...client,
        },
        tx,
      );
      return { sentTo: 'INSTITUTION', id: link.id, status: link.status };
    });
  }

  /** The doctor answers a clinic that listed them (PRD 8.5: both sides agree before it is public). */
  async decideAffiliation(
    auth: AuthContext,
    professionalId: string,
    affiliationId: string,
    action: 'confirm' | 'decline',
    client: Client,
  ) {
    await this.requireAccess(auth, professionalId);
    return this.prisma.db.$transaction(async (tx) => {
      const link = await tx.professionalInstitution.findFirst({
        where: { id: affiliationId, professionalId, status: 'PROPOSED_BY_INSTITUTION' },
        include: { institution: { select: { name: true } } },
      });
      if (!link) throw new NotFoundException('Request not found.');
      const updated = await tx.professionalInstitution.update({
        where: { id: link.id },
        data:
          action === 'confirm'
            ? { status: 'CONFIRMED', confirmedAt: new Date() }
            : { status: 'ENDED' },
      });
      await this.recordDirectChange(tx, auth, {
        professionalId,
        fieldPath: action === 'confirm' ? 'affiliations.confirmed' : 'affiliations.declined',
        oldValue: { label: link.institution.name, status: link.status },
        newValue: { label: link.institution.name, status: updated.status },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action:
            action === 'confirm'
              ? 'professional.affiliation_confirmed'
              : 'professional.affiliation_declined',
          entityType: 'professional_institution',
          entityId: link.id,
          before: { status: link.status },
          after: { status: updated.status },
          ...client,
        },
        tx,
      );
      return { id: updated.id, status: updated.status };
    });
  }

  async withdrawChange(
    auth: AuthContext,
    professionalId: string,
    requestId: string,
    client: Client,
  ) {
    await this.requireAccess(auth, professionalId);
    return this.prisma.db.$transaction(async (tx) => {
      const request = await tx.profileChangeRequest.findFirst({
        where: { id: requestId, professionalId },
      });
      if (!request) throw new NotFoundException('Change request not found.');
      if (request.status !== 'PENDING')
        throw new ConflictException('Only a change waiting for review can be withdrawn.');
      const updated = await tx.profileChangeRequest.update({
        where: { id: requestId },
        data: { status: 'WITHDRAWN' },
      });
      await this.logStatus(tx, auth.userId, request, 'WITHDRAWN', null, client);
      return this.presentChange(updated);
    });
  }

  // ── Staff review ─────────────────────────────────────────────────────────────

  async listForReview(status: ReviewStatus = 'PENDING') {
    const rows = await this.prisma.db.profileChangeRequest.findMany({
      where: {
        status,
        OR: [
          { professionalId: { not: null }, fieldPath: { in: Object.values(FIELD_PATH) } },
          {
            institutionId: { not: null },
            fieldPath: { in: [INSTITUTION_FIELD_PATH.NAME, INSTITUTION_FIELD_PATH.IDENTIFIER_ADD] },
          },
          { branchId: { not: null }, fieldPath: INSTITUTION_FIELD_PATH.ADDRESS },
        ],
      },
      orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
      take: 100,
      include: {
        professional: {
          select: {
            id: true,
            slug: true,
            fullName: true,
            isSample: true,
            registrations: {
              where: { deletedAt: null },
              select: {
                registrationNumber: true,
                authority: { select: { shortName: true, name: true } },
              },
            },
          },
        },
        institution: {
          select: {
            id: true,
            slug: true,
            name: true,
            type: true,
            isSample: true,
            identifiers: { select: { scheme: true, value: true } },
          },
        },
        branch: {
          select: {
            name: true,
            institution: {
              select: { id: true, slug: true, name: true, type: true, isSample: true },
            },
          },
        },
        requestedBy: { select: { fullName: true, email: true } },
        reviewedBy: { select: { fullName: true, email: true } },
      },
    });
    return rows.map((r) => ({
      institution:
        r.institution ?? (r.branch ? { ...r.branch.institution, identifiers: [] } : null),
      branch: r.branch ? r.branch.name : null,
      ...this.presentChange(r, r.requestedBy),
      reviewedBy: r.reviewedBy?.fullName ?? r.reviewedBy?.email ?? null,
      professional: r.professional && {
        ...r.professional,
        registrations: r.professional.registrations.map((g) => ({
          registrationNumber: g.registrationNumber,
          authority: g.authority.shortName ?? g.authority.name,
        })),
      },
    }));
  }

  /** Approving applies the change in the same transaction as the status change. */
  async decide(
    auth: AuthContext,
    requestId: string,
    input: ProfileChangeDecisionInput,
    client: Client,
  ) {
    return this.prisma.db.$transaction(async (tx) => {
      const request = await tx.profileChangeRequest.findUnique({ where: { id: requestId } });
      if (!request) throw new NotFoundException('Change request not found.');
      if (request.status !== 'PENDING')
        throw new ConflictException('This change has already been decided.');
      if (request.requestedById === auth.userId)
        throw new ForbiddenException('You cannot review a change you requested.');
      const professionalId = request.professionalId;
      const value = (request.newValue ?? {}) as Record<string, unknown>;
      const status: ReviewStatus = input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';

      if (status === 'APPROVED' && !professionalId) {
        await this.institutions.applyApprovedChange(tx, auth, request, client);
      } else if (status === 'APPROVED' && professionalId) {
        switch (request.fieldPath) {
          case FIELD_PATH.NAME: {
            const before = await tx.professional.findUniqueOrThrow({
              where: { id: professionalId },
            });
            await tx.professional.update({
              where: { id: professionalId },
              data: { fullName: String(value.fullName) },
            });
            await this.audit.log(
              {
                actorId: auth.userId,
                action: 'professional.name_changed',
                entityType: 'professional',
                entityId: professionalId,
                before: { fullName: before.fullName },
                after: { fullName: String(value.fullName) },
                ...client,
              },
              tx,
            );
            break;
          }
          case FIELD_PATH.QUALIFICATION_ADD:
            // Listed as submitted by the owner; a credential check is a separate verification step.
            await tx.professionalQualification.create({
              data: {
                professionalId,
                qualificationId: String(value.qualificationId),
                awardingInstitution: (value.awardingInstitution as string | null) ?? null,
                completionYear: (value.completionYear as number | null) ?? null,
                verificationStatus: 'UNVERIFIED',
              },
            });
            break;
          case FIELD_PATH.AFFILIATION_ADD:
            await tx.professionalInstitution.create({
              data: {
                professionalId,
                institutionId: String(value.institutionId),
                role: (value.role as string | null) ?? null,
                status: 'CONFIRMED',
                confirmedAt: new Date(),
              },
            });
            break;
          default:
            throw new BadRequestException('This change type cannot be applied here.');
        }
      }

      const updated = await tx.profileChangeRequest.update({
        where: { id: requestId },
        data: {
          status,
          reviewedById: auth.userId,
          reviewedAt: new Date(),
          decisionNote: input.note || null,
        },
      });
      await this.logStatus(tx, auth.userId, request, status, input.note ?? null, client);
      return this.presentChange(updated);
    });
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  /** Access comes only from an active account row (granted when a claim is APPROVED). */
  private async requireAccess(auth: AuthContext, professionalId: string) {
    const access = await this.prisma.db.professionalAccountUser.findFirst({
      where: { userId: auth.userId, professionalId, revokedAt: null },
    });
    // 404, not 403: do not reveal which profiles other people manage.
    if (!access) throw new NotFoundException('Profile not found.');
    return access.role;
  }

  private async recordDirectChange(
    tx: Prisma.TransactionClient,
    auth: AuthContext,
    c: {
      professionalId: string;
      fieldPath: string;
      oldValue: unknown;
      newValue: unknown;
      note?: string;
    },
  ) {
    await tx.profileChangeRequest.create({
      data: {
        professionalId: c.professionalId,
        fieldPath: c.fieldPath,
        oldValue: (c.oldValue ?? undefined) as Prisma.InputJsonValue | undefined,
        newValue: (c.newValue ?? undefined) as Prisma.InputJsonValue | undefined,
        requestedById: auth.userId,
        status: 'APPROVED',
        reviewedAt: new Date(),
        decisionNote: c.note ?? 'Applied directly: this field is not verified.',
      },
    });
  }

  private logStatus(
    tx: Prisma.TransactionClient,
    actorId: string,
    request: ProfileChangeRequest,
    to: ReviewStatus,
    note: string | null,
    client: Client,
  ) {
    return this.audit.log(
      {
        actorId,
        action: `profile_change.${to.toLowerCase()}`,
        entityType: 'profile_change_request',
        entityId: request.id,
        before: { status: request.status },
        after: { status: to, note, fieldPath: request.fieldPath },
        ...client,
      },
      tx,
    );
  }

  private presentChange(
    r: ProfileChangeRequest,
    requestedBy?: { fullName: string | null; email: string } | null,
  ) {
    return {
      id: r.id,
      fieldPath: r.fieldPath,
      oldValue: r.oldValue,
      newValue: r.newValue,
      reason: r.reason,
      status: r.status,
      decisionNote: r.decisionNote,
      createdAt: r.createdAt,
      reviewedAt: r.reviewedAt,
      requestedBy: requestedBy ? (requestedBy.fullName ?? requestedBy.email) : undefined,
    };
  }
}
