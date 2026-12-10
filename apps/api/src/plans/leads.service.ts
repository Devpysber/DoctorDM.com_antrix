import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '@doctordm/database';
import type { LeadInput } from '@doctordm/validation';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { loadEnv } from '../common/config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { upsertPatientContact } from '../sales/contacts';
import { SalesHooksService } from '../sales/sales-hooks.service';
import { SmsService } from '../sms/sms.service';
import { PlansService, type Subject } from './plans.service';

type Client = { ip?: string; userAgent?: string };

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
/** At most this many codes per phone number in OTP_WINDOW_MS. */
const MAX_CODES_PER_WINDOW = 3;
const OTP_WINDOW_MS = 15 * 60 * 1000;
/** Without SMS verification: at most this many leads per number per day. */
const MAX_UNVERIFIED_PER_DAY = 3;
const PUBLIC = { recordStatus: 'ACTIVE', visibility: 'PUBLIC', deletedAt: null } as const;

const hash = (id: string, code: string) =>
  createHash('sha256').update(`${id}:${code}`).digest('hex');
const subjectWhere = (s: Subject) =>
  s.kind === 'professional' ? { professionalId: s.id } : { institutionId: s.id };

/**
 * "Book / Get callback" leads from public profiles (every listing, free).
 *
 * With LEAD_PHONE_VERIFICATION=sms the patient's mobile is verified with a one-time SMS code
 * before a lead exists; with `off` (no SMS provider yet) leads are saved unverified, limited per
 * number, and staff confirm them by phone. Leads on
 * unclaimed listings stay with DoctorDM staff and are used to invite the listing to claim;
 * once a claim is APPROVED the account sees every lead for its listing that is not spam.
 * Leads never affect search ordering or labels (CLAUDE.md rule 4).
 */
@Injectable()
export class LeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly sms: SmsService,
    private readonly plans: PlansService,
    private readonly hooks: SalesHooksService,
  ) {}

  // ── Public ────────────────────────────────────────────────────────────────

  /** `skipped` when SMS verification is off: the client then sends the lead without a code. */
  async sendCode(phone: string) {
    if (loadEnv().LEAD_PHONE_VERIFICATION === 'off') return { status: 'skipped' as const };
    const db = this.prisma.db;
    const recent = await db.phoneOtp.count({
      where: { phone, createdAt: { gt: new Date(Date.now() - OTP_WINDOW_MS) } },
    });
    if (recent >= MAX_CODES_PER_WINDOW)
      throw new HttpException(
        'Too many codes sent to this number. Please try again in 15 minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    // Earlier unused codes for this number stop working.
    await db.phoneOtp.updateMany({
      where: { phone, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    const row = await db.phoneOtp.create({
      data: { phone, codeHash: 'pending', expiresAt: new Date(Date.now() + CODE_TTL_MS) },
    });
    await db.phoneOtp.update({ where: { id: row.id }, data: { codeHash: hash(row.id, code) } });
    await this.sms.send({
      to: phone,
      text: `${code} is your DoctorDM code to request a callback. It expires in 10 minutes. Do not share it.`,
    });
    return { status: 'sent' as const };
  }

  async submit(input: LeadInput) {
    // Honeypot filled: answer as if it worked so bots learn nothing.
    if (input.website) return { status: 'received' as const };
    const db = this.prisma.db;
    const target =
      input.subjectType === 'professional'
        ? await db.professional.findFirst({
            where: { slug: input.slug, ...PUBLIC },
            select: { id: true },
          })
        : await db.institution.findFirst({
            where: { slug: input.slug, ...PUBLIC },
            select: { id: true },
          });
    if (!target) throw new NotFoundException('Listing not found.');
    const subject: Subject = { kind: input.subjectType, id: target.id };

    const verify = loadEnv().LEAD_PHONE_VERIFICATION === 'sms';
    if (verify && !input.code)
      throw new BadRequestException('Enter the 6-digit code we sent by SMS.');
    if (!verify) {
      const today = await db.lead.count({
        where: {
          patientPhone: input.phone,
          createdAt: { gt: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      });
      if (today >= MAX_UNVERIFIED_PER_DAY)
        throw new HttpException(
          'You have already sent several requests today. We will call you soon.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
    }

    const lead = await db.$transaction(async (tx) => {
      if (verify) await this.consumeCode(tx, input.phone, input.code!);
      const now = new Date();
      const contact = await upsertPatientContact(tx, {
        phone: input.phone,
        name: input.name,
        source: 'CALLBACK',
      });
      return tx.lead.create({
        data: {
          ...subjectWhere(subject),
          source: 'CALLBACK',
          contactId: contact.id,
          patientName: input.name,
          patientPhone: input.phone,
          need: input.need ?? null,
          phoneVerifiedAt: verify ? now : null,
          consentAt: now,
        },
        select: { id: true },
      });
    });
    await this.notifyManagers(subject);
    await this.hooks.onPatientLead(subject, 'CALLBACK', { notifyManagers: false });
    return { status: 'received' as const, id: lead.id };
  }

  // ── Dashboard ─────────────────────────────────────────────────────────────

  async forAccount(auth: AuthContext, subject: Subject) {
    await this.plans.requireAccess(auth, subject, { forEnquiries: true });
    const rows = await this.prisma.db.lead.findMany({
      where: { ...subjectWhere(subject), status: 'NEW' },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        patientName: true,
        patientPhone: true,
        need: true,
        source: true,
        phoneVerifiedAt: true,
        createdAt: true,
      },
    });
    return { leads: rows };
  }

  // ── Staff ─────────────────────────────────────────────────────────────────

  async listForStaff(filter: 'unclaimed' | 'claimed' | 'general' | 'spam' | 'all' = 'unclaimed') {
    const db = this.prisma.db;
    const where: Prisma.LeadWhereInput =
      filter === 'spam'
        ? { status: 'SPAM' }
        : filter === 'all'
          ? { status: 'NEW' }
          : filter === 'general'
            ? { status: 'NEW', institutionId: null, professionalId: null }
            : {
                status: 'NEW',
                OR: [
                  { professional: { isClaimed: filter === 'claimed' } },
                  { institution: { isClaimed: filter === 'claimed' } },
                ],
              };
    const rows = await db.lead.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        professional: { select: { id: true, fullName: true, slug: true, isClaimed: true } },
        institution: { select: { id: true, name: true, slug: true, type: true, isClaimed: true } },
        markedBy: { select: { fullName: true, email: true } },
      },
    });
    // How many live leads each listing has: the number quoted in claim outreach.
    const [byPro, byInst] = await Promise.all([
      db.lead.groupBy({
        by: ['professionalId'],
        where: {
          status: 'NEW',
          professionalId: { in: rows.flatMap((r) => r.professionalId ?? []) },
        },
        _count: { _all: true },
      }),
      db.lead.groupBy({
        by: ['institutionId'],
        where: {
          status: 'NEW',
          institutionId: { in: rows.flatMap((r) => r.institutionId ?? []) },
        },
        _count: { _all: true },
      }),
    ]);
    const counts = new Map<string, number>([
      ...byPro.map((g) => [g.professionalId!, g._count._all] as const),
      ...byInst.map((g) => [g.institutionId!, g._count._all] as const),
    ]);
    return rows.map((r) => {
      // A WhatsApp enquiry from a page that is not a listing has no listing.
      const s = r.professional ?? r.institution;
      return {
        id: r.id,
        status: r.status,
        source: r.source,
        refCode: r.refCode,
        pagePath: r.pagePath,
        patientName: r.patientName,
        patientPhone: r.patientPhone,
        need: r.need,
        phoneVerified: r.phoneVerifiedAt !== null,
        createdAt: r.createdAt,
        markedAt: r.markedAt,
        markedBy: r.markedBy?.fullName ?? r.markedBy?.email ?? null,
        isClaimed: s?.isClaimed ?? false,
        listingLeadCount: s ? (counts.get(s.id) ?? 0) : 0,
        subject: r.professional
          ? { kind: 'professional', name: r.professional.fullName, slug: r.professional.slug }
          : r.institution
            ? {
                kind: 'institution',
                name: r.institution.name,
                slug: r.institution.slug,
                type: r.institution.type,
              }
            : null,
      };
    });
  }

  async markSpam(auth: AuthContext, id: string, client: Client) {
    await this.prisma.db.$transaction(async (tx) => {
      const { count } = await tx.lead.updateMany({
        where: { id, status: 'NEW' },
        data: { status: 'SPAM', markedById: auth.userId, markedAt: new Date() },
      });
      if (count === 0) {
        if (!(await tx.lead.findUnique({ where: { id }, select: { id: true } })))
          throw new NotFoundException('Lead not found.');
        throw new ConflictException('This lead is already marked as spam.');
      }
      // Patient details stay out of the audit trail: they are personal data.
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'lead.spam',
          entityType: 'lead',
          entityId: id,
          before: { status: 'NEW' },
          after: { status: 'SPAM' },
          ...client,
        },
        tx,
      );
    });
    return { id, status: 'SPAM' as const };
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private async consumeCode(tx: Prisma.TransactionClient, phone: string, code: string) {
    const row = await tx.phoneOtp.findFirst({
      where: { phone, consumedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    if (!row || row.expiresAt < new Date() || row.attempts >= MAX_ATTEMPTS)
      throw new BadRequestException('This code has expired. Request a new one.');
    if (!timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(hash(row.id, code)))) {
      // Counted outside the transaction so a wrong guess is never rolled back.
      await this.prisma.db.phoneOtp.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('That code is not correct.');
    }
    const { count } = await tx.phoneOtp.updateMany({
      where: { id: row.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (count === 0) throw new BadRequestException('This code has expired. Request a new one.');
  }

  /** Email the listing's managers, if it has any. No patient details in email. */
  private async notifyManagers(s: Subject) {
    const where: Prisma.UserWhereInput =
      s.kind === 'professional'
        ? { professionalAccess: { some: { professionalId: s.id, revokedAt: null } } }
        : {
            institutionAccess: {
              some: {
                institutionId: s.id,
                revokedAt: null,
                branchId: null,
                role: { in: ['OWNER', 'ADMIN'] },
              },
            },
          };
    const users = await this.prisma.db.user.findMany({
      where: { ...where, deletedAt: null },
      select: { email: true },
    });
    for (const u of users) {
      await this.mail.send({
        to: u.email,
        subject: 'A patient asked for a callback on DoctorDM',
        text: `A patient asked for a callback from your DoctorDM profile. See their name and number in your dashboard: ${loadEnv().WEB_ORIGIN}/dashboard/${s.kind}/enquiries/`,
      });
    }
  }
}
