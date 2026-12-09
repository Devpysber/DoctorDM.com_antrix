import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { liveSubscriptionWhere, type Prisma } from '@doctordm/database';
import { PlanCode, PlanFeature } from '@doctordm/shared';
import type {
  EnquiryDecisionInput,
  EnquiryInput,
  UpgradeDecisionInput,
  UpgradeRequestInput,
} from '@doctordm/validation';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { loadEnv } from '../common/config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

type Client = { ip?: string; userAgent?: string };
export type SubjectKind = 'professional' | 'institution';
export type Subject = { kind: SubjectKind; id: string };

const subjectWhere = (s: Subject) =>
  s.kind === 'professional' ? { professionalId: s.id } : { institutionId: s.id };

const PUBLIC = { recordStatus: 'ACTIVE', visibility: 'PUBLIC', deletedAt: null } as const;

/**
 * Pro plan, upgrade requests and staff-screened enquiries (PRD 14).
 *
 * Pro is software: an enquiry inbox and support. It never touches search ordering,
 * verification labels or reviews (CLAUDE.md rule 4, PRD 14.3 and 17.2).
 */
@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  // ── Dashboard ─────────────────────────────────────────────────────────────

  async plan(auth: AuthContext, subject: Subject) {
    const access = await this.requireAccess(auth, subject);
    const db = this.prisma.db;
    const [live, pending, lastDecided] = await Promise.all([
      db.subscription.findFirst({
        where: { ...subjectWhere(subject), ...liveSubscriptionWhere() },
        include: { plan: true },
      }),
      db.upgradeRequest.findFirst({
        where: { ...subjectWhere(subject), status: 'PENDING' },
        select: { id: true, createdAt: true },
      }),
      db.upgradeRequest.findFirst({
        where: { ...subjectWhere(subject), status: { in: ['APPROVED', 'REJECTED'] } },
        orderBy: { reviewedAt: 'desc' },
        select: { status: true, reviewedAt: true, decisionNote: true },
      }),
    ]);
    return {
      plan: live ? PlanCode.PRO : PlanCode.FREE,
      planName: live?.plan.name ?? 'Free',
      features: live?.plan.features ?? [],
      subscription: live
        ? { status: live.status, startsAt: live.startsAt, endsAt: live.endsAt }
        : null,
      pendingRequest: pending,
      lastDecision: lastDecided,
      canRequestUpgrade: access.canUpgrade,
    };
  }

  async requestUpgrade(
    auth: AuthContext,
    subject: Subject,
    input: UpgradeRequestInput,
    client: Client,
  ) {
    const access = await this.requireAccess(auth, subject);
    if (!access.canUpgrade)
      throw new ForbiddenException('Only the owner of this listing can request an upgrade.');
    const db = this.prisma.db;
    if (
      await db.subscription.findFirst({
        where: { ...subjectWhere(subject), ...liveSubscriptionWhere() },
      })
    )
      throw new ConflictException('This account is already on Pro.');
    const plan = await db.plan.findUniqueOrThrow({ where: { code: PlanCode.PRO } });
    try {
      const created = await db.$transaction(async (tx) => {
        const row = await tx.upgradeRequest.create({
          data: {
            ...subjectWhere(subject),
            planId: plan.id,
            requestedById: auth.userId,
            contactPhone: input.contactPhone ?? null,
            message: input.message ?? null,
          },
        });
        await this.audit.log(
          {
            actorId: auth.userId,
            action: 'upgrade_request.created',
            entityType: 'upgrade_request',
            entityId: row.id,
            after: { ...subjectWhere(subject), plan: plan.code, status: row.status },
            ...client,
          },
          tx,
        );
        return row;
      });
      return { id: created.id, status: created.status, createdAt: created.createdAt };
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002')
        throw new ConflictException('An upgrade request is already waiting for our team.');
      throw e;
    }
  }

  /** Delivered enquiries only. `locked` is true when the account is not on Pro. */
  async enquiries(auth: AuthContext, subject: Subject) {
    await this.requireAccess(auth, subject, { forEnquiries: true });
    const db = this.prisma.db;
    const [live, rows] = await Promise.all([
      db.subscription.findFirst({
        where: { ...subjectWhere(subject), ...liveSubscriptionWhere(PlanFeature.ENQUIRIES) },
        select: { id: true },
      }),
      db.enquiry.findMany({
        where: { ...subjectWhere(subject), status: 'DELIVERED' },
        orderBy: { reviewedAt: 'desc' },
        take: 200,
        select: {
          id: true,
          senderName: true,
          senderEmail: true,
          senderPhone: true,
          message: true,
          createdAt: true,
          reviewedAt: true,
        },
      }),
    ]);
    return {
      locked: !live,
      enquiries: rows.map(({ reviewedAt, ...r }) => ({ ...r, deliveredAt: reviewedAt })),
    };
  }

  // ── Public enquiry form ───────────────────────────────────────────────────

  async submitEnquiry(input: EnquiryInput) {
    // Honeypot filled: answer as if it worked so bots learn nothing.
    if (input.website) return { status: 'received' as const };
    const db = this.prisma.db;
    const live = { some: liveSubscriptionWhere(PlanFeature.ENQUIRIES) };
    const target =
      input.subjectType === 'professional'
        ? await db.professional.findFirst({
            where: { slug: input.slug, ...PUBLIC, subscriptions: live },
            select: { id: true },
          })
        : await db.institution.findFirst({
            where: { slug: input.slug, ...PUBLIC, subscriptions: live },
            select: { id: true },
          });
    if (!target) throw new NotFoundException('This profile does not accept enquiries.');
    await db.enquiry.create({
      data: {
        ...subjectWhere({ kind: input.subjectType, id: target.id }),
        senderName: input.name,
        senderEmail: input.email,
        senderPhone: input.phone ?? null,
        message: input.message,
        consentAt: new Date(),
      },
    });
    return { status: 'received' as const };
  }

  // ── Staff: enquiries ──────────────────────────────────────────────────────

  async listEnquiriesForReview(
    status: 'PENDING_REVIEW' | 'DELIVERED' | 'DECLINED' = 'PENDING_REVIEW',
  ) {
    const rows = await this.prisma.db.enquiry.findMany({
      where: { status },
      orderBy: { createdAt: status === 'PENDING_REVIEW' ? 'asc' : 'desc' },
      take: 100,
      include: {
        professional: { select: { fullName: true, slug: true } },
        institution: { select: { name: true, slug: true, type: true } },
        reviewedBy: { select: { fullName: true, email: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      senderName: r.senderName,
      senderEmail: r.senderEmail,
      senderPhone: r.senderPhone,
      message: r.message,
      createdAt: r.createdAt,
      reviewedAt: r.reviewedAt,
      declineReason: r.declineReason,
      reviewedBy: r.reviewedBy?.fullName ?? r.reviewedBy?.email ?? null,
      subject: r.professional
        ? { kind: 'professional', name: r.professional.fullName, slug: r.professional.slug }
        : {
            kind: 'institution',
            name: r.institution!.name,
            slug: r.institution!.slug,
            type: r.institution!.type,
          },
    }));
  }

  async decideEnquiry(auth: AuthContext, id: string, input: EnquiryDecisionInput, client: Client) {
    const status = input.action === 'DELIVER' ? 'DELIVERED' : 'DECLINED';
    const enquiry = await this.prisma.db.$transaction(async (tx) => {
      // Conditional update: two reviewers cannot both decide the same enquiry.
      const { count } = await tx.enquiry.updateMany({
        where: { id, status: 'PENDING_REVIEW' },
        data: {
          status,
          reviewedById: auth.userId,
          reviewedAt: new Date(),
          declineReason: status === 'DECLINED' ? input.reason! : null,
        },
      });
      if (count === 0) {
        if (!(await tx.enquiry.findUnique({ where: { id }, select: { id: true } })))
          throw new NotFoundException('Enquiry not found.');
        throw new ConflictException('This enquiry has already been decided.');
      }
      const row = await tx.enquiry.findUniqueOrThrow({ where: { id } });
      // The message itself stays out of the audit trail: it is personal data.
      await this.audit.log(
        {
          actorId: auth.userId,
          action: `enquiry.${status.toLowerCase()}`,
          entityType: 'enquiry',
          entityId: id,
          before: { status: 'PENDING_REVIEW' },
          after: { status, reason: input.reason ?? null },
          ...client,
        },
        tx,
      );
      return row;
    });
    if (status === 'DELIVERED') await this.notifyEnquiry(enquiry);
    return { id, status };
  }

  // ── Staff: upgrade requests and subscriptions ─────────────────────────────

  async listUpgradeRequests(status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN' = 'PENDING') {
    const rows = await this.prisma.db.upgradeRequest.findMany({
      where: { status },
      orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
      take: 100,
      include: {
        plan: { select: { code: true, name: true } },
        professional: { select: { fullName: true, slug: true } },
        institution: { select: { name: true, slug: true, type: true } },
        requestedBy: { select: { fullName: true, email: true } },
        reviewedBy: { select: { fullName: true, email: true } },
        subscription: { select: { id: true, status: true, startsAt: true, endsAt: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      status: r.status,
      plan: r.plan,
      contactPhone: r.contactPhone,
      message: r.message,
      createdAt: r.createdAt,
      reviewedAt: r.reviewedAt,
      decisionNote: r.decisionNote,
      requestedBy: { name: r.requestedBy.fullName, email: r.requestedBy.email },
      reviewedBy: r.reviewedBy?.fullName ?? r.reviewedBy?.email ?? null,
      subscription: r.subscription,
      subject: r.professional
        ? { kind: 'professional', name: r.professional.fullName, slug: r.professional.slug }
        : {
            kind: 'institution',
            name: r.institution!.name,
            slug: r.institution!.slug,
            type: r.institution!.type,
          },
    }));
  }

  async decideUpgrade(auth: AuthContext, id: string, input: UpgradeDecisionInput, client: Client) {
    const result = await this.prisma.db.$transaction(async (tx) => {
      const request = await tx.upgradeRequest.findUnique({
        where: { id },
        include: { requestedBy: { select: { email: true } } },
      });
      if (!request) throw new NotFoundException('Upgrade request not found.');
      if (request.status !== 'PENDING')
        throw new ConflictException('This request has already been decided.');
      const subject = request.professionalId
        ? { professionalId: request.professionalId }
        : { institutionId: request.institutionId! };

      let subscriptionId: string | null = null;
      if (input.action === 'APPROVE') {
        const endsAt = input.endsAt ? new Date(`${input.endsAt}T23:59:59+05:30`) : null;
        if (endsAt && endsAt <= new Date())
          throw new ConflictException('The end date must be in the future.');
        // A subscription past its end date is still ACTIVE until expired; expire it first.
        await tx.subscription.updateMany({
          where: { ...subject, status: 'ACTIVE', endsAt: { lte: new Date() } },
          data: { status: 'EXPIRED' },
        });
        if (await tx.subscription.findFirst({ where: { ...subject, status: 'ACTIVE' } }))
          throw new ConflictException('This account already has an active subscription.');
        const sub = await tx.subscription.create({
          data: {
            ...subject,
            planId: request.planId,
            status: 'ACTIVE',
            source: 'MANUAL',
            endsAt,
            activatedById: auth.userId,
            notes: input.note ?? null,
          },
        });
        subscriptionId = sub.id;
        await this.audit.log(
          {
            actorId: auth.userId,
            action: 'subscription.activated',
            entityType: 'subscription',
            entityId: sub.id,
            after: {
              ...subject,
              status: sub.status,
              source: sub.source,
              endsAt: input.endsAt ?? null,
            },
            ...client,
          },
          tx,
        );
      }
      const status = input.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
      // Conditional on PENDING so a concurrent decision cannot overwrite this one.
      const { count } = await tx.upgradeRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status,
          reviewedById: auth.userId,
          reviewedAt: new Date(),
          decisionNote: input.note ?? null,
          subscriptionId,
        },
      });
      if (count === 0) throw new ConflictException('This request has already been decided.');
      await this.audit.log(
        {
          actorId: auth.userId,
          action: `upgrade_request.${status.toLowerCase()}`,
          entityType: 'upgrade_request',
          entityId: id,
          before: { status: 'PENDING' },
          after: { status, subscriptionId, note: input.note ?? null },
          ...client,
        },
        tx,
      );
      return { email: request.requestedBy.email, status, subscriptionId };
    });
    await this.mail.send({
      to: result.email,
      subject:
        result.status === 'APPROVED'
          ? 'Your DoctorDM Pro plan is active'
          : 'Your DoctorDM Pro request',
      text:
        result.status === 'APPROVED'
          ? `DoctorDM Pro is now active on your account. Log in to your dashboard to see your enquiries: ${loadEnv().WEB_ORIGIN}/account/`
          : `We could not activate DoctorDM Pro this time.${input.note ? ` Note from our team: ${input.note}` : ''}`,
    });
    return { id, status: result.status, subscriptionId: result.subscriptionId };
  }

  async cancelSubscription(
    auth: AuthContext,
    id: string,
    note: string | undefined,
    client: Client,
  ) {
    return this.prisma.db.$transaction(async (tx) => {
      const { count } = await tx.subscription.updateMany({
        where: { id, status: 'ACTIVE' },
        data: { status: 'CANCELLED', endsAt: new Date(), notes: note ?? undefined },
      });
      if (count === 0) {
        if (!(await tx.subscription.findUnique({ where: { id }, select: { id: true } })))
          throw new NotFoundException('Subscription not found.');
        throw new ConflictException('Only an active subscription can be cancelled.');
      }
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'subscription.cancelled',
          entityType: 'subscription',
          entityId: id,
          before: { status: 'ACTIVE' },
          after: { status: 'CANCELLED', note: note ?? null },
          ...client,
        },
        tx,
      );
      return { id, status: 'CANCELLED' as const };
    });
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  /**
   * Access comes only from an active account row (granted by an APPROVED claim). 404, not 403,
   * so accounts cannot be probed. Professionals: owners request upgrades, owners and managers
   * read enquiries. Institutions: listing-wide owners and admins do both.
   */
  private async requireAccess(
    auth: AuthContext,
    subject: Subject,
    opts: { forEnquiries?: boolean } = {},
  ): Promise<{ canUpgrade: boolean }> {
    if (subject.kind === 'professional') {
      const row = await this.prisma.db.professionalAccountUser.findFirst({
        where: { userId: auth.userId, professionalId: subject.id, revokedAt: null },
      });
      if (!row) throw new NotFoundException('Profile not found.');
      return { canUpgrade: row.role === 'OWNER' };
    }
    const row = await this.prisma.db.institutionAccountUser.findFirst({
      where: { userId: auth.userId, institutionId: subject.id, revokedAt: null },
    });
    if (!row) throw new NotFoundException('Listing not found.');
    const manager = (row.role === 'OWNER' || row.role === 'ADMIN') && row.branchId === null;
    if (opts.forEnquiries && !manager)
      throw new ForbiddenException('Only listing-wide owners and admins can read enquiries.');
    return { canUpgrade: manager };
  }

  /** Tell the people who manage the account that an enquiry arrived. No message text in email. */
  private async notifyEnquiry(e: { professionalId: string | null; institutionId: string | null }) {
    const db = this.prisma.db;
    const where: Prisma.UserWhereInput = e.professionalId
      ? { professionalAccess: { some: { professionalId: e.professionalId, revokedAt: null } } }
      : {
          institutionAccess: {
            some: {
              institutionId: e.institutionId!,
              revokedAt: null,
              branchId: null,
              role: { in: ['OWNER', 'ADMIN'] },
            },
          },
        };
    const users = await db.user.findMany({
      where: { ...where, deletedAt: null },
      select: { email: true },
    });
    const path = e.professionalId ? 'professional' : 'institution';
    for (const u of users) {
      await this.mail.send({
        to: u.email,
        subject: 'New enquiry on DoctorDM',
        text: `You have a new enquiry from your DoctorDM profile. Read it in your dashboard: ${loadEnv().WEB_ORIGIN}/dashboard/${path}/enquiries/`,
      });
    }
  }
}
