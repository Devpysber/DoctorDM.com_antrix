import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  REQUEST_DUE_HOURS,
  type PublicRequestInput,
  type RequestDecisionInput,
  type RequestType,
} from '@doctordm/validation';
import { randomInt } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { loadEnv } from '../common/config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

type Client = { ip?: string; userAgent?: string };

const PUBLIC = { recordStatus: 'ACTIVE', visibility: 'PUBLIC', deletedAt: null } as const;
// No 0/O/1/I so a code read out over the phone is unambiguous.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const newReference = () =>
  `DDM-REQ-${Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;

const LABELS: Record<RequestType, string> = {
  LISTING_CORRECTION: 'Wrong information on a listing',
  LISTING_REMOVAL: 'Remove a listing',
  CONTENT_COMPLAINT: 'Unlawful or misleading content',
  ACCESS: 'Copy of personal data',
  CORRECTION: 'Correct personal data',
  ERASURE: 'Erase personal data',
  WITHDRAW_CONSENT: 'Withdraw consent',
  GRIEVANCE: 'Complaint to the Grievance Officer',
};

/**
 * The public "Report or request" form and its staff queue: DPDP Act rights requests, listing
 * corrections and removals, content complaints and grievances (IT Rules 2021 rule 3(2)). The
 * requester gets a reference at once and the staff answer by email. Staff carry out the change
 * itself after checking who is asking: hiding the listing is a button here, other changes are made in
 * the relevant tool. Nothing changes on its own, and nothing is deleted.
 */
@Injectable()
export class RequestsService {
  private readonly logger = new Logger(RequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  async submit(input: PublicRequestInput, auth: AuthContext | null) {
    // Honeypot filled: answer as if it worked so bots learn nothing.
    if (input.website) return { status: 'received' as const, reference: newReference() };
    const db = this.prisma.db;
    const where = { slug: input.slug, ...PUBLIC };
    const listing = !input.slug
      ? null
      : input.subjectType === 'professional'
        ? await db.professional.findFirst({ where, select: { id: true } })
        : await db.institution.findFirst({ where, select: { id: true } });
    if (input.slug && !listing) throw new NotFoundException('Listing not found.');

    const row = await db.privacyRequest.create({
      data: {
        reference: newReference(),
        type: input.type,
        userId: auth?.userId ?? null,
        name: input.name,
        email: input.email,
        phone: input.phone ?? null,
        details: input.details,
        professionalId: input.subjectType === 'professional' ? listing!.id : null,
        institutionId: input.subjectType === 'institution' ? listing!.id : null,
        dueAt: new Date(Date.now() + REQUEST_DUE_HOURS[input.type] * 3_600_000),
      },
      select: { reference: true },
    });
    const env = loadEnv();
    await this.mail.send({
      to: input.email,
      subject: `We received your request (${row.reference})`,
      text: `Hello,\n\nWe have received your request to DoctorDM: ${LABELS[input.type]}.\nReference: ${row.reference}\n\nOur team will answer by email within ${dueText(input.type)}. We may first ask you to confirm who you are.\n\nIf you did not send this, you can ignore this email.\n\nDoctorDM, Psyber Technologies`,
    });
    if (env.MAIL_REPLY_TO)
      await this.mail.send({
        to: env.MAIL_REPLY_TO,
        subject: `New request ${row.reference}: ${LABELS[input.type]}`,
        text: `A new request is waiting and must be answered within ${dueText(input.type)}.\n\nOpen it: ${env.WEB_ORIGIN}/admin/requests/`,
      });
    else this.logger.warn('MAIL_REPLY_TO is not set: staff were not emailed about a new request');
    return { status: 'received' as const, reference: row.reference! };
  }

  // ── Staff ─────────────────────────────────────────────────────────────────

  async list(status: 'PENDING' | 'APPROVED' | 'REJECTED' = 'PENDING') {
    const rows = await this.prisma.db.privacyRequest.findMany({
      where: { status },
      orderBy: status === 'PENDING' ? { dueAt: 'asc' } : { resolvedAt: 'desc' },
      take: 100,
      include: {
        professional: { select: { fullName: true, slug: true, visibility: true } },
        institution: { select: { name: true, slug: true, type: true, visibility: true } },
        handledBy: { select: { fullName: true, email: true } },
      },
    });
    return rows.map((r) => ({
      id: r.id,
      reference: r.reference,
      type: r.type,
      status: r.status,
      name: r.name,
      email: r.email,
      phone: r.phone,
      /** Sent while signed in to the account with this same email. */
      signedIn: r.userId !== null,
      details: r.details,
      createdAt: r.createdAt,
      dueAt: r.dueAt,
      resolvedAt: r.resolvedAt,
      outcomeNote: r.outcomeNote,
      handledBy: r.handledBy?.fullName ?? r.handledBy?.email ?? null,
      listingHidden: (r.professional ?? r.institution)?.visibility === 'HIDDEN',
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
    }));
  }

  /** Hidden listings leave the site, search and sitemaps at once; the record is kept. */
  async setListingHidden(auth: AuthContext, id: string, hidden: boolean, client: Client) {
    const visibility = hidden ? ('HIDDEN' as const) : ('PUBLIC' as const);
    await this.prisma.db.$transaction(async (tx) => {
      const r = await tx.privacyRequest.findUnique({
        where: { id },
        include: {
          professional: { select: { id: true, visibility: true } },
          institution: { select: { id: true, visibility: true } },
        },
      });
      if (!r) throw new NotFoundException('Request not found.');
      const listing = r.professional ?? r.institution;
      if (!listing) throw new ConflictException('This request is not about a listing.');
      if (listing.visibility === visibility) return;
      const change = { where: { id: listing.id }, data: { visibility } };
      if (r.professional) await tx.professional.update(change);
      else await tx.institution.update(change);
      await this.audit.log(
        {
          actorId: auth.userId,
          action: hidden ? 'listing.hidden' : 'listing.shown',
          entityType: r.professional ? 'professional' : 'institution',
          entityId: listing.id,
          before: { visibility: listing.visibility },
          after: { visibility, requestId: id },
          ...client,
        },
        tx,
      );
    });
    return { id, listingHidden: hidden };
  }

  async decide(auth: AuthContext, id: string, input: RequestDecisionInput, client: Client) {
    const status = input.action === 'DONE' ? 'APPROVED' : 'REJECTED';
    const row = await this.prisma.db.$transaction(async (tx) => {
      // Conditional update: two people cannot both answer the same request.
      const { count } = await tx.privacyRequest.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status,
          handledById: auth.userId,
          resolvedAt: new Date(),
          outcomeNote: input.note,
        },
      });
      const r = await tx.privacyRequest.findUnique({ where: { id } });
      if (!r) throw new NotFoundException('Request not found.');
      if (count === 0) throw new ConflictException('This request has already been answered.');
      // The request and the answer stay out of the audit trail: they are personal data.
      await this.audit.log(
        {
          actorId: auth.userId,
          action: `request.${input.action.toLowerCase()}`,
          entityType: 'privacy_request',
          entityId: id,
          before: { status: 'PENDING' },
          after: { status, type: r.type },
          ...client,
        },
        tx,
      );
      return r;
    });
    await this.mail.send({
      to: row.email,
      subject: `Our answer to your request${row.reference ? ` (${row.reference})` : ''}`,
      text: `Hello,\n\nYour request to DoctorDM: ${LABELS[row.type as RequestType]}.\nOutcome: ${input.action === 'DONE' ? 'done' : 'not accepted'}\n\n${input.note}\n\nIf you are not satisfied, reply to this email and our Grievance Officer will look at it. For personal data you may also complain to the Data Protection Board of India.\n\nDoctorDM, Psyber Technologies`,
    });
    return { id, status };
  }
}

const dueText = (type: RequestType) => {
  const h = REQUEST_DUE_HOURS[type];
  return h < 48 ? `${h} hours` : `${h / 24} days`;
};
