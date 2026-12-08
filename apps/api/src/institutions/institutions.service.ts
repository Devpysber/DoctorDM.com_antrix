import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type InstitutionAccessRole, Prisma, type ProfileChangeRequest } from '@doctordm/database';
import {
  type BranchContactInput,
  type InstitutionAffiliationProposalInput,
  type InstitutionChangeRequestInput,
  type InstitutionDetailsInput,
  type InstitutionServicesInput,
  type OperatingHoursInput,
  normalizeRegistrationNumber,
} from '@doctordm/validation';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

type Client = { ip?: string; userAgent?: string };
type Tx = Prisma.TransactionClient;
type Access = { role: InstitutionAccessRole; branchId: string | null };

/** Field paths used in profile_change_requests for institution changes reviewed by staff. */
export const INSTITUTION_FIELD_PATH = {
  NAME: 'name',
  IDENTIFIER_ADD: 'identifiers.add',
  ADDRESS: 'address',
} as const;
const REVIEWED_PATHS = new Set<string>(Object.values(INSTITUTION_FIELD_PATH));

/** Who may do what (PRD 8.5). Editors keep day-to-day facts current; admins also manage doctors. */
const CAN = {
  editFacts: ['OWNER', 'ADMIN', 'EDITOR'],
  manageDoctors: ['OWNER', 'ADMIN'],
  requestIdentityChange: ['OWNER', 'ADMIN'],
} satisfies Record<string, InstitutionAccessRole[]>;

const IDENTIFIER_TEXT: Record<string, string> = {
  HFR_ID: 'ABDM Health Facility Registry ID',
  CLINICAL_ESTABLISHMENT_REGISTRATION: 'Clinical establishment registration',
  NABH: 'NABH accreditation',
  NABL: 'NABL accreditation',
  GSTIN: 'GSTIN',
  OTHER: 'Other registration',
};

@Injectable()
export class InstitutionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ── Overview ────────────────────────────────────────────────────────────────

  /** Listings this user may manage: only rows granted by an approved claim or by staff. */
  async listMine(auth: AuthContext) {
    const rows = await this.prisma.db.institutionAccountUser.findMany({
      where: { userId: auth.userId, revokedAt: null, institution: { deletedAt: null } },
      include: {
        institution: {
          select: { id: true, slug: true, name: true, type: true, verificationLabel: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => ({ role: r.role, ...r.institution }));
  }

  async overview(auth: AuthContext, institutionId: string) {
    const access = await this.requireAccess(auth, institutionId);
    const db = this.prisma.db;
    const i = await db.institution.findUniqueOrThrow({
      where: { id: institutionId },
      include: {
        identifiers: { orderBy: { createdAt: 'asc' } },
        verificationRecords: {
          orderBy: { checkedAt: 'desc' },
          take: 1,
          include: { source: { select: { name: true } } },
        },
        branches: {
          where: {
            deletedAt: null,
            ...(access.branchId ? { id: access.branchId } : {}),
          },
          orderBy: [{ isMain: 'desc' }, { name: 'asc' }],
          include: {
            address: { include: { city: true, state: true, locality: true } },
            verificationRecords: { orderBy: { checkedAt: 'desc' }, take: 1 },
          },
        },
        departments: {
          where: { branchId: null },
          include: { department: { select: { id: true, name: true } } },
        },
        facilities: {
          where: { branchId: null },
          include: { facility: { select: { id: true, name: true } } },
        },
        affiliations: {
          where: { status: { not: 'ENDED' } },
          orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
          include: {
            professional: {
              select: {
                id: true,
                slug: true,
                fullName: true,
                professionalTitle: true,
                verificationLabel: true,
                isClaimed: true,
                category: { select: { name: true } },
              },
            },
            branch: { select: { name: true } },
            department: { select: { name: true } },
          },
        },
        claims: {
          where: { status: 'APPROVED' },
          orderBy: { decidedAt: 'desc' },
          take: 1,
          select: { reference: true, decidedAt: true },
        },
      },
    });
    const changes = await db.profileChangeRequest.findMany({
      where: { OR: [{ institutionId }, { branch: { institutionId } }] },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { requestedBy: { select: { fullName: true, email: true } } },
    });

    const confirmedDoctors = i.affiliations.filter((a) => a.status === 'CONFIRMED');
    const checklist = [
      {
        key: 'about',
        done: Boolean(i.about),
        tip: 'Describe your clinic in a few factual sentences: who you are and what you offer.',
      },
      {
        key: 'hours',
        done: i.branches.every((b) => b.operatingHours),
        tip: 'Add opening hours for every location so patients know when to visit.',
      },
      {
        key: 'contact',
        done: i.branches.every((b) => b.phone),
        tip: 'Add an official phone number for every location.',
      },
      {
        key: 'departments',
        done: i.departments.length > 0,
        tip: 'List the departments or specialities your clinic offers.',
      },
      {
        key: 'facilities',
        done: i.facilities.length > 0,
        tip: 'List facilities like a pharmacy, laboratory or wheelchair access.',
      },
      {
        key: 'doctors',
        done: confirmedDoctors.length > 0,
        tip: 'Add the doctors who practise here. Each doctor confirms before they appear.',
      },
      {
        key: 'registration',
        done: i.identifiers.length > 0,
        tip: 'Add your clinical establishment registration or ABDM facility ID.',
      },
      {
        key: 'website',
        done: Boolean(i.website),
        tip: 'Add your website, if you have one.',
      },
    ];

    return {
      role: access.role,
      branchScoped: access.branchId !== null,
      institution: {
        id: i.id,
        slug: i.slug,
        name: i.name,
        legalName: i.legalName,
        type: i.type,
        about: i.about,
        website: i.website,
        verificationLabel: i.verificationLabel,
        isClaimed: i.isClaimed,
        isSample: i.isSample,
        lastVerifiedAt: i.lastVerifiedAt,
        updatedAt: i.updatedAt,
      },
      claim: i.claims[0] ?? null,
      lastCheck: i.verificationRecords[0]
        ? {
            source: i.verificationRecords[0].source.name,
            scope: i.verificationRecords[0].scope,
            result: i.verificationRecords[0].result,
            checkedAt: i.verificationRecords[0].checkedAt,
            expiresAt: i.verificationRecords[0].expiresAt,
          }
        : null,
      identifiers: i.identifiers.map((x) => ({
        id: x.id,
        scheme: x.scheme,
        label: IDENTIFIER_TEXT[x.scheme] ?? x.scheme,
        value: x.value,
        issuedBy: x.issuedBy,
      })),
      branches: i.branches.map((b) => ({
        id: b.id,
        name: b.name,
        isMain: b.isMain,
        phone: b.phone,
        email: b.email,
        operatingHours: b.operatingHours,
        address: b.address && {
          line1: b.address.line1,
          line2: b.address.line2,
          locality: b.address.locality?.name ?? null,
          city: b.address.city.name,
          state: b.address.state.name,
          postalCode: b.address.postalCode,
        },
        lastCheck: b.verificationRecords[0]
          ? { scope: b.verificationRecords[0].scope, checkedAt: b.verificationRecords[0].checkedAt }
          : null,
      })),
      departments: i.departments.map((d) => d.department),
      facilities: i.facilities.map((f) => f.facility),
      doctors: i.affiliations.map((a) => ({
        id: a.id,
        status: a.status,
        role: a.role,
        branch: a.branch?.name ?? null,
        department: a.department?.name ?? null,
        professional: {
          id: a.professional.id,
          slug: a.professional.slug,
          fullName: a.professional.fullName,
          title: a.professional.professionalTitle ?? a.professional.category.name,
          verificationLabel: a.professional.verificationLabel,
          isClaimed: a.professional.isClaimed,
        },
      })),
      checklist,
      completeness: Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100),
      changes: changes.map((c) => presentChange(c, c.requestedBy)),
    };
  }

  /** Reference lists for the forms, and a doctor search for adding doctors. */
  async options(auth: AuthContext, institutionId: string, q?: string) {
    await this.requireAccess(auth, institutionId);
    const db = this.prisma.db;
    const term = q?.trim() ?? '';
    const [departments, facilities, professionals] = await Promise.all([
      db.department.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      db.facility.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      term.length >= 2
        ? db.professional.findMany({
            where: {
              deletedAt: null,
              recordStatus: 'ACTIVE',
              visibility: 'PUBLIC',
              fullName: { contains: term, mode: 'insensitive' },
              affiliations: { none: { institutionId, status: { not: 'ENDED' } } },
            },
            select: {
              id: true,
              fullName: true,
              professionalTitle: true,
              category: { select: { name: true } },
            },
            orderBy: { fullName: 'asc' },
            take: 10,
          })
        : Promise.resolve([]),
    ]);
    return {
      departments,
      facilities,
      professionals: professionals.map((p) => ({
        id: p.id,
        fullName: p.fullName,
        title: p.professionalTitle ?? p.category.name,
      })),
    };
  }

  // ── Facts applied at once (not verified; logged in history and audit) ───────

  async updateDetails(
    auth: AuthContext,
    institutionId: string,
    input: InstitutionDetailsInput,
    client: Client,
  ) {
    await this.requireAccess(auth, institutionId, CAN.editFacts, { wholeInstitution: true });
    return this.prisma.db.$transaction(async (tx) => {
      const before = await tx.institution.findUniqueOrThrow({ where: { id: institutionId } });
      const fields = (['about', 'website'] as const).filter(
        (f) => input[f] !== undefined && input[f] !== before[f],
      );
      if (fields.length === 0) return { changed: [] };
      await tx.institution.update({
        where: { id: institutionId },
        data: Object.fromEntries(fields.map((f) => [f, input[f]])),
      });
      for (const f of fields)
        await this.recordDirectChange(tx, auth, { institutionId }, f, before[f], input[f] ?? null);
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'institution.details_updated',
          entityType: 'institution',
          entityId: institutionId,
          before: Object.fromEntries(fields.map((f) => [f, before[f]])),
          after: Object.fromEntries(fields.map((f) => [f, input[f] ?? null])),
          ...client,
        },
        tx,
      );
      return { changed: fields };
    });
  }

  async updateBranchContact(
    auth: AuthContext,
    institutionId: string,
    branchId: string,
    input: BranchContactInput,
    client: Client,
  ) {
    await this.requireBranch(auth, institutionId, branchId);
    return this.prisma.db.$transaction(async (tx) => {
      const before = await tx.institutionBranch.findUniqueOrThrow({ where: { id: branchId } });
      const fields = (['phone', 'email'] as const).filter((f) => input[f] !== before[f]);
      if (fields.length === 0) return { changed: [] };
      await tx.institutionBranch.update({
        where: { id: branchId },
        data: Object.fromEntries(fields.map((f) => [f, input[f]])),
      });
      for (const f of fields)
        await this.recordDirectChange(tx, auth, { branchId }, f, before[f], input[f]);
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'institution.branch_contact_updated',
          entityType: 'institution_branch',
          entityId: branchId,
          before: Object.fromEntries(fields.map((f) => [f, before[f]])),
          after: Object.fromEntries(fields.map((f) => [f, input[f]])),
          ...client,
        },
        tx,
      );
      return { changed: fields };
    });
  }

  async updateBranchHours(
    auth: AuthContext,
    institutionId: string,
    branchId: string,
    input: OperatingHoursInput,
    client: Client,
  ) {
    await this.requireBranch(auth, institutionId, branchId);
    let value: Record<string, string | boolean> | null;
    if (input.open24x7) value = { open24x7: true };
    else {
      const hours: Record<string, string> = {};
      for (const row of input.hours) {
        if (hours[row.days]) throw new BadRequestException(`"${row.days}" is listed twice.`);
        hours[row.days] = row.hours;
      }
      value = Object.keys(hours).length ? hours : null;
    }
    return this.prisma.db.$transaction(async (tx) => {
      const before = await tx.institutionBranch.findUniqueOrThrow({ where: { id: branchId } });
      if (sameJson(before.operatingHours, value)) return { operatingHours: value };
      await tx.institutionBranch.update({
        where: { id: branchId },
        data: { operatingHours: value ?? Prisma.DbNull },
      });
      await this.recordDirectChange(
        tx,
        auth,
        { branchId },
        'operatingHours',
        before.operatingHours,
        value,
      );
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'institution.operating_hours_updated',
          entityType: 'institution_branch',
          entityId: branchId,
          before: (before.operatingHours ?? null) as Prisma.InputJsonValue,
          after: value as Prisma.InputJsonValue,
          ...client,
        },
        tx,
      );
      return { operatingHours: value };
    });
  }

  /** Replace the institution-wide departments and facilities. Branch-level rows are left alone. */
  async updateServices(
    auth: AuthContext,
    institutionId: string,
    input: InstitutionServicesInput,
    client: Client,
  ) {
    await this.requireAccess(auth, institutionId, CAN.editFacts, { wholeInstitution: true });
    const departmentIds = [...new Set(input.departmentIds)];
    const facilityIds = [...new Set(input.facilityIds)];
    const db = this.prisma.db;
    const [knownDepartments, knownFacilities] = await Promise.all([
      db.department.count({ where: { id: { in: departmentIds } } }),
      db.facility.count({ where: { id: { in: facilityIds } } }),
    ]);
    if (knownDepartments !== departmentIds.length || knownFacilities !== facilityIds.length)
      throw new BadRequestException('Choose departments and facilities from the list.');

    return db.$transaction(async (tx) => {
      const [beforeDepartments, beforeFacilities] = await Promise.all([
        tx.institutionDepartment.findMany({
          where: { institutionId, branchId: null },
          include: { department: true },
        }),
        tx.institutionFacility.findMany({
          where: { institutionId, branchId: null },
          include: { facility: true },
        }),
      ]);
      const names = async () => ({
        departments: (
          await tx.department.findMany({
            where: { id: { in: departmentIds } },
            orderBy: { name: 'asc' },
          })
        ).map((d) => d.name),
        facilities: (
          await tx.facility.findMany({
            where: { id: { in: facilityIds } },
            orderBy: { name: 'asc' },
          })
        ).map((f) => f.name),
      });
      const before = {
        departments: beforeDepartments.map((d) => d.department.name).sort(),
        facilities: beforeFacilities.map((f) => f.facility.name).sort(),
      };

      await tx.institutionDepartment.deleteMany({
        where: { institutionId, branchId: null, departmentId: { notIn: departmentIds } },
      });
      const haveDepartments = new Set(beforeDepartments.map((d) => d.departmentId));
      await tx.institutionDepartment.createMany({
        data: departmentIds
          .filter((id) => !haveDepartments.has(id))
          .map((departmentId) => ({ institutionId, departmentId })),
      });
      await tx.institutionFacility.deleteMany({
        where: { institutionId, branchId: null, facilityId: { notIn: facilityIds } },
      });
      const haveFacilities = new Set(beforeFacilities.map((f) => f.facilityId));
      await tx.institutionFacility.createMany({
        data: facilityIds
          .filter((id) => !haveFacilities.has(id))
          .map((facilityId) => ({ institutionId, facilityId })),
      });

      const after = await names();
      const changed = (['departments', 'facilities'] as const).filter(
        (k) => before[k].join('|') !== after[k].join('|'),
      );
      for (const k of changed)
        await this.recordDirectChange(tx, auth, { institutionId }, k, before[k], after[k]);
      if (changed.length) {
        await tx.institution.update({
          where: { id: institutionId },
          data: { updatedAt: new Date() },
        });
        await this.audit.log(
          {
            actorId: auth.userId,
            action: 'institution.services_updated',
            entityType: 'institution',
            entityId: institutionId,
            before,
            after,
            ...client,
          },
          tx,
        );
      }
      return { changed, ...after };
    });
  }

  // ── Doctors (both sides must agree before a link is public) ─────────────────

  async proposeDoctor(
    auth: AuthContext,
    institutionId: string,
    input: InstitutionAffiliationProposalInput,
    client: Client,
  ) {
    const access = await this.requireAccess(auth, institutionId, CAN.manageDoctors);
    const db = this.prisma.db;
    const branchId = access.branchId ?? input.branchId ?? null;
    if (input.branchId && access.branchId && input.branchId !== access.branchId)
      throw new NotFoundException('Location not found.');
    if (branchId) {
      const b = await db.institutionBranch.count({
        where: { id: branchId, institutionId, deletedAt: null },
      });
      if (!b) throw new NotFoundException('Location not found.');
    }
    const professional = await db.professional.findFirst({
      where: { id: input.professionalId, deletedAt: null, recordStatus: 'ACTIVE' },
    });
    if (!professional) throw new NotFoundException('Doctor not found.');
    const existing = await db.professionalInstitution.count({
      where: { professionalId: professional.id, institutionId, status: { not: 'ENDED' } },
    });
    if (existing) throw new ConflictException('This doctor is already linked to your listing.');

    return db.$transaction(async (tx) => {
      const link = await tx.professionalInstitution.create({
        data: {
          professionalId: professional.id,
          institutionId,
          branchId,
          departmentId: input.departmentId ?? null,
          role: input.role || null,
          status: 'PROPOSED_BY_INSTITUTION',
        },
      });
      await this.recordDirectChange(
        tx,
        auth,
        { institutionId },
        'doctors.proposed',
        null,
        { professionalId: professional.id, label: professional.fullName, role: input.role ?? null },
        'Waiting for the doctor to confirm.',
      );
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'institution.doctor_proposed',
          entityType: 'professional_institution',
          entityId: link.id,
          after: { institutionId, professionalId: professional.id, status: link.status },
          ...client,
        },
        tx,
      );
      return { id: link.id, status: link.status };
    });
  }

  /** Confirm a doctor who says they practise here, decline that request, or end a link. */
  async decideDoctor(
    auth: AuthContext,
    institutionId: string,
    affiliationId: string,
    action: 'confirm' | 'decline' | 'end',
    client: Client,
  ) {
    const access = await this.requireAccess(auth, institutionId, CAN.manageDoctors);
    return this.prisma.db.$transaction(async (tx) => {
      const link = await tx.professionalInstitution.findFirst({
        where: {
          id: affiliationId,
          institutionId,
          status: { not: 'ENDED' },
          ...(access.branchId ? { branchId: access.branchId } : {}),
        },
        include: { professional: { select: { fullName: true } } },
      });
      if (!link) throw new NotFoundException('Doctor link not found.');
      if (
        (action === 'confirm' || action === 'decline') &&
        link.status !== 'PROPOSED_BY_PROFESSIONAL'
      )
        throw new ConflictException('Only a request from the doctor can be confirmed or declined.');
      const now = new Date();
      const updated = await tx.professionalInstitution.update({
        where: { id: link.id },
        data:
          action === 'confirm'
            ? { status: 'CONFIRMED', confirmedAt: now }
            : { status: 'ENDED', endDate: link.status === 'CONFIRMED' ? now : null },
      });
      await this.recordDirectChange(
        tx,
        auth,
        { institutionId },
        `doctors.${action === 'confirm' ? 'confirmed' : action === 'decline' ? 'declined' : 'ended'}`,
        { label: link.professional.fullName, status: link.status },
        { label: link.professional.fullName, status: updated.status },
      );
      await this.audit.log(
        {
          actorId: auth.userId,
          action: `institution.doctor_${action === 'end' ? 'ended' : `${action}d`}`,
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

  // ── Identity changes reviewed by staff ──────────────────────────────────────

  async requestChange(
    auth: AuthContext,
    institutionId: string,
    input: InstitutionChangeRequestInput,
    client: Client,
  ) {
    const access = await this.requireAccess(auth, institutionId, CAN.requestIdentityChange);
    const db = this.prisma.db;
    const institution = await db.institution.findUniqueOrThrow({ where: { id: institutionId } });
    const fieldPath = INSTITUTION_FIELD_PATH[input.kind];
    let target: { institutionId: string } | { branchId: string } = { institutionId };
    let oldValue: Prisma.InputJsonValue | null = null;
    let newValue: Prisma.InputJsonObject;

    switch (input.kind) {
      case 'NAME':
        if (access.branchId) throw new ForbiddenException('Only listing-wide users can do this.');
        if (input.name === institution.name)
          throw new BadRequestException('That is already the name on your listing.');
        oldValue = { name: institution.name };
        newValue = { name: input.name };
        break;
      case 'IDENTIFIER_ADD': {
        if (access.branchId) throw new ForbiddenException('Only listing-wide users can do this.');
        const valueNormalized = normalizeRegistrationNumber(input.value);
        const taken = await db.institutionIdentifier.findUnique({
          where: { scheme_valueNormalized: { scheme: input.scheme, valueNormalized } },
        });
        if (taken)
          throw new ConflictException(
            taken.institutionId === institutionId
              ? 'This registration is already on your listing.'
              : 'This registration is linked to another listing. Contact support.',
          );
        newValue = {
          scheme: input.scheme,
          value: input.value,
          issuedBy: input.issuedBy ?? null,
          label: `${IDENTIFIER_TEXT[input.scheme]}: ${input.value}`,
        };
        break;
      }
      case 'ADDRESS': {
        await this.requireBranch(auth, institutionId, input.branchId, CAN.requestIdentityChange);
        const branch = await db.institutionBranch.findUniqueOrThrow({
          where: { id: input.branchId },
          include: { address: true },
        });
        if (!branch.address)
          throw new BadRequestException('This location has no address yet. Contact support.');
        target = { branchId: branch.id };
        oldValue = {
          line1: branch.address.line1,
          line2: branch.address.line2,
          postalCode: branch.address.postalCode,
        };
        newValue = {
          line1: input.line1,
          line2: input.line2 || null,
          postalCode: input.postalCode,
          label: [input.line1, input.line2, input.postalCode].filter(Boolean).join(', '),
        };
        break;
      }
    }

    const pending = await db.profileChangeRequest.count({
      where: { ...target, fieldPath, status: 'PENDING' },
    });
    if (pending) throw new ConflictException('You already have this change waiting for review.');

    return db.$transaction(async (tx) => {
      const request = await tx.profileChangeRequest.create({
        data: {
          ...target,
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
          after: { ...target, fieldPath, newValue, status: 'PENDING' },
          ...client,
        },
        tx,
      );
      return presentChange(request);
    });
  }

  async withdrawChange(
    auth: AuthContext,
    institutionId: string,
    requestId: string,
    client: Client,
  ) {
    await this.requireAccess(auth, institutionId);
    return this.prisma.db.$transaction(async (tx) => {
      const request = await tx.profileChangeRequest.findFirst({
        where: { id: requestId, OR: [{ institutionId }, { branch: { institutionId } }] },
      });
      if (!request) throw new NotFoundException('Change request not found.');
      if (request.status !== 'PENDING')
        throw new ConflictException('Only a change waiting for review can be withdrawn.');
      const updated = await tx.profileChangeRequest.update({
        where: { id: requestId },
        data: { status: 'WITHDRAWN' },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'profile_change.withdrawn',
          entityType: 'profile_change_request',
          entityId: request.id,
          before: { status: request.status },
          after: { status: 'WITHDRAWN', fieldPath: request.fieldPath },
          ...client,
        },
        tx,
      );
      return presentChange(updated);
    });
  }

  /** Staff approved an institution change: apply it inside the decision transaction. */
  async applyApprovedChange(
    tx: Tx,
    auth: AuthContext,
    request: ProfileChangeRequest,
    client: Client,
  ) {
    if (!REVIEWED_PATHS.has(request.fieldPath))
      throw new BadRequestException('This change type cannot be applied here.');
    const value = (request.newValue ?? {}) as Record<string, unknown>;
    switch (request.fieldPath) {
      case INSTITUTION_FIELD_PATH.NAME: {
        const id = request.institutionId!;
        const before = await tx.institution.findUniqueOrThrow({ where: { id } });
        await tx.institution.update({ where: { id }, data: { name: String(value.name) } });
        await this.audit.log(
          {
            actorId: auth.userId,
            action: 'institution.name_changed',
            entityType: 'institution',
            entityId: id,
            before: { name: before.name },
            after: { name: String(value.name) },
            ...client,
          },
          tx,
        );
        return;
      }
      case INSTITUTION_FIELD_PATH.IDENTIFIER_ADD: {
        const id = request.institutionId!;
        const valueNormalized = normalizeRegistrationNumber(String(value.value));
        const scheme = String(value.scheme) as Prisma.InstitutionIdentifierCreateInput['scheme'];
        const taken = await tx.institutionIdentifier.findUnique({
          where: { scheme_valueNormalized: { scheme, valueNormalized } },
        });
        if (taken) throw new ConflictException('This registration is already on a listing.');
        // Listed as submitted; checking it against the register is a separate verification step.
        await tx.institutionIdentifier.create({
          data: {
            institutionId: id,
            scheme,
            value: String(value.value),
            valueNormalized,
            issuedBy: (value.issuedBy as string | null) ?? null,
          },
        });
        return;
      }
      case INSTITUTION_FIELD_PATH.ADDRESS: {
        const branch = await tx.institutionBranch.findUniqueOrThrow({
          where: { id: request.branchId! },
          include: { address: true },
        });
        if (!branch.address) throw new BadRequestException('This location has no address.');
        await tx.address.update({
          where: { id: branch.address.id },
          data: {
            line1: String(value.line1),
            line2: (value.line2 as string | null) ?? null,
            postalCode: String(value.postalCode),
          },
        });
        await this.audit.log(
          {
            actorId: auth.userId,
            action: 'institution.address_changed',
            entityType: 'institution_branch',
            entityId: branch.id,
            before: {
              line1: branch.address.line1,
              line2: branch.address.line2,
              postalCode: branch.address.postalCode,
            },
            after: value as Prisma.InputJsonObject,
            ...client,
          },
          tx,
        );
        return;
      }
    }
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  /** Access comes only from an active account row. 404, not 403, so listings are not probed. */
  private async requireAccess(
    auth: AuthContext,
    institutionId: string,
    roles?: InstitutionAccessRole[],
    opts: { wholeInstitution?: boolean } = {},
  ): Promise<Access> {
    const access = await this.prisma.db.institutionAccountUser.findFirst({
      where: { userId: auth.userId, institutionId, revokedAt: null },
    });
    if (!access) throw new NotFoundException('Listing not found.');
    if (roles && !roles.includes(access.role))
      throw new ForbiddenException('Your role on this listing cannot do this.');
    if (opts.wholeInstitution && access.branchId)
      throw new ForbiddenException('Only listing-wide users can do this.');
    return { role: access.role, branchId: access.branchId };
  }

  private async requireBranch(
    auth: AuthContext,
    institutionId: string,
    branchId: string,
    roles: InstitutionAccessRole[] = CAN.editFacts,
  ) {
    const access = await this.requireAccess(auth, institutionId, roles);
    const branch = await this.prisma.db.institutionBranch.findFirst({
      where: { id: branchId, institutionId, deletedAt: null },
    });
    if (!branch || (access.branchId && access.branchId !== branchId))
      throw new NotFoundException('Location not found.');
    return access;
  }

  private async recordDirectChange(
    tx: Tx,
    auth: AuthContext,
    target: { institutionId: string } | { branchId: string },
    fieldPath: string,
    oldValue: unknown,
    newValue: unknown,
    note = 'Applied directly: this field is not verified.',
  ) {
    await tx.profileChangeRequest.create({
      data: {
        ...target,
        fieldPath,
        oldValue: (oldValue ?? undefined) as Prisma.InputJsonValue | undefined,
        newValue: (newValue ?? undefined) as Prisma.InputJsonValue | undefined,
        requestedById: auth.userId,
        status: 'APPROVED',
        reviewedAt: new Date(),
        decisionNote: note,
      },
    });
  }
}

/** Key-order-insensitive comparison for small JSON objects such as opening hours. */
function sameJson(a: unknown, b: unknown): boolean {
  const norm = (v: unknown) =>
    v && typeof v === 'object'
      ? JSON.stringify(
          Object.entries(v as Record<string, unknown>).sort(([x], [y]) => x.localeCompare(y)),
        )
      : JSON.stringify(v ?? null);
  return norm(a) === norm(b);
}

export function presentChange(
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
