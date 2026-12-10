import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { CallOutcome, Prisma, SalesStage } from '@doctordm/database';
import type { ProspectQuery, SalesActivityInput } from '@doctordm/validation';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { loadEnv } from '../common/config/env';
import { PrismaService } from '../prisma/prisma.service';
import { AiService, type AiCandidate } from './ai.service';
import { scoreProspect, type ProspectFeatures } from './scoring';

export type ListingRef = { kind: 'institution' | 'professional'; id: string };

const PAGE_SIZE = 25;
const CLOSED: SalesStage[] = ['CONVERTED', 'DO_NOT_CONTACT'];
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const AI_CACHE_MS = 30 * 60_000;

type FeatureRow = {
  id: string;
  kind: 'institution' | 'professional';
  institution_type: string | null;
  is_claimed: boolean;
  has_pro: boolean;
  has_phone: boolean;
  has_email: boolean;
  has_website: boolean;
  leads30: number;
  leads_all: number;
  views30: number;
  wa30: number;
  stage: SalesStage;
  last_outcome: CallOutcome | null;
  contact_attempts: number;
  last_contacted_at: Date | null;
  next_follow_up_at: Date | null;
};

/**
 * Listing features for scoring, for every prospect (ids = null) or some. One query: lead
 * counts, 30-day traffic, contact details and live Pro subscriptions are aggregated in CTEs.
 */
const FEATURES_SQL = `
WITH lead_counts AS (
  SELECT COALESCE(institution_id, professional_id) AS sid,
         count(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS l30,
         count(*)::int AS lall
  FROM leads
  WHERE status = 'NEW' AND COALESCE(institution_id, professional_id) IS NOT NULL
  GROUP BY 1
), stats AS (
  SELECT subject_id AS sid, sum(views)::int AS v30, sum(whatsapp_opens)::int AS w30
  FROM listing_stats_daily
  WHERE day > (now() AT TIME ZONE 'Asia/Kolkata')::date - 30
  GROUP BY 1
), inst_contact AS (
  SELECT institution_id AS iid,
         bool_or(COALESCE(phone, '') <> '') AS has_phone,
         bool_or(COALESCE(email, '') <> '') AS has_email,
         bool_or(COALESCE(website, '') <> '') AS has_web
  FROM institution_branches WHERE deleted_at IS NULL GROUP BY 1
), pro_contact AS (
  SELECT pi.professional_id AS pid,
         bool_or(COALESCE(b.phone, '') <> '') AS has_phone,
         bool_or(COALESCE(b.email, '') <> '') AS has_email,
         bool_or(COALESCE(b.website, '') <> '') AS has_web
  FROM professional_institutions pi
  JOIN institution_branches b ON b.institution_id = pi.institution_id
    AND (pi.branch_id IS NULL OR b.id = pi.branch_id) AND b.deleted_at IS NULL
  WHERE pi.end_date IS NULL
  GROUP BY 1
), live_subs AS (
  SELECT DISTINCT COALESCE(s.institution_id, s.professional_id) AS sid
  FROM subscriptions s JOIN plans pl ON pl.id = s.plan_id
  WHERE s.status = 'ACTIVE' AND s.starts_at <= now()
    AND (s.ends_at IS NULL OR s.ends_at > now()) AND pl.is_active
)
SELECT p.id,
  CASE WHEN p.institution_id IS NOT NULL THEN 'institution' ELSE 'professional' END AS kind,
  i.type::text AS institution_type,
  COALESCE(i.is_claimed, pr.is_claimed, false) AS is_claimed,
  (ls.sid IS NOT NULL) AS has_pro,
  COALESCE(ic.has_phone, pc.has_phone, false) AS has_phone,
  COALESCE(ic.has_email, pc.has_email, false) AS has_email,
  (COALESCE(i.website, '') <> '' OR COALESCE(ic.has_web, pc.has_web, false)) AS has_website,
  COALESCE(lc.l30, 0) AS leads30, COALESCE(lc.lall, 0) AS leads_all,
  COALESCE(st.v30, 0) AS views30, COALESCE(st.w30, 0) AS wa30,
  p.stage, p.last_outcome, p.contact_attempts, p.last_contacted_at, p.next_follow_up_at
FROM sales_prospects p
LEFT JOIN institutions i ON i.id = p.institution_id
LEFT JOIN professionals pr ON pr.id = p.professional_id
LEFT JOIN lead_counts lc ON lc.sid = COALESCE(p.institution_id, p.professional_id)
LEFT JOIN stats st ON st.sid = COALESCE(p.institution_id, p.professional_id)
LEFT JOIN inst_contact ic ON ic.iid = p.institution_id
LEFT JOIN pro_contact pc ON pc.pid = p.professional_id
LEFT JOIN live_subs ls ON ls.sid = COALESCE(p.institution_id, p.professional_id)
WHERE ($1::uuid[] IS NULL OR p.id = ANY($1::uuid[]))`;

export function toFeatures(r: FeatureRow, now = Date.now()): ProspectFeatures {
  return {
    kind: r.kind,
    institutionType: r.institution_type,
    isClaimed: r.is_claimed,
    hasPro: r.has_pro,
    hasPhone: r.has_phone,
    hasEmail: r.has_email,
    hasWebsite: r.has_website,
    leads30: r.leads30,
    leadsAll: r.leads_all,
    views30: r.views30,
    waOpens30: r.wa30,
    stage: r.stage,
    lastOutcome: r.last_outcome,
    contactAttempts: r.contact_attempts,
    daysSinceContact: r.last_contacted_at
      ? Math.floor((now - r.last_contacted_at.getTime()) / DAY)
      : null,
    followUpInHours: r.next_follow_up_at
      ? Math.round((r.next_follow_up_at.getTime() - now) / HOUR)
      : null,
  };
}

const listingInclude = {
  institution: {
    select: {
      id: true,
      name: true,
      slug: true,
      type: true,
      isClaimed: true,
      website: true,
      branches: {
        where: { deletedAt: null },
        orderBy: [{ isMain: 'desc' }, { createdAt: 'asc' }],
        take: 3,
        select: {
          name: true,
          phone: true,
          email: true,
          address: { select: { line1: true, postalCode: true } },
        },
      },
    },
  },
  professional: {
    select: {
      id: true,
      fullName: true,
      slug: true,
      isClaimed: true,
      affiliations: {
        where: { endDate: null },
        take: 3,
        select: {
          institution: {
            select: {
              name: true,
              branches: {
                where: { deletedAt: null },
                orderBy: { isMain: 'desc' },
                take: 1,
                select: {
                  name: true,
                  phone: true,
                  email: true,
                  address: { select: { line1: true, postalCode: true } },
                },
              },
            },
          },
        },
      },
    },
  },
  city: { select: { id: true, name: true } },
  owner: { select: { id: true, fullName: true, email: true } },
} satisfies Prisma.SalesProspectInclude;

type ProspectWithListing = Prisma.SalesProspectGetPayload<{ include: typeof listingInclude }>;

/** Name, links and contact points of the listing behind a prospect. */
export function listingOf(p: ProspectWithListing) {
  if (p.institution) {
    const i = p.institution;
    return {
      kind: 'institution' as const,
      id: i.id,
      name: i.name,
      slug: i.slug,
      type: i.type as string,
      isClaimed: i.isClaimed,
      website: i.website ?? null,
      contacts: i.branches.map((b) => ({
        label: b.name,
        phone: b.phone,
        email: b.email,
        address: b.address ? `${b.address.line1}, ${b.address.postalCode}` : null,
      })),
    };
  }
  const pr = p.professional!;
  return {
    kind: 'professional' as const,
    id: pr.id,
    name: pr.fullName,
    slug: pr.slug,
    type: 'PROFESSIONAL',
    isClaimed: pr.isClaimed,
    website: null,
    contacts: pr.affiliations.flatMap((a) =>
      a.institution.branches.map((b) => ({
        label: `${a.institution.name}${b.name && b.name !== a.institution.name ? `, ${b.name}` : ''}`,
        phone: b.phone,
        email: b.email,
        address: b.address ? `${b.address.line1}, ${b.address.postalCode}` : null,
      })),
    ),
  };
}

const userName = (u: { fullName: string | null; email: string } | null) =>
  u ? (u.fullName ?? u.email) : null;

/** Digits for a wa.me link: Indian 10-digit mobiles get the 91 prefix; landlines return null. */
export function whatsappDigits(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let d = phone.replace(/\D/g, '');
  if (d.startsWith('0')) d = d.slice(1);
  if (/^[6-9]\d{9}$/.test(d)) return `91${d}`;
  if (/^91[6-9]\d{9}$/.test(d)) return d;
  return null;
}

/**
 * The sales CRM: every listing is a prospect for DoctorDM's own team (claim invitations, Pro
 * upgrades). Salespeople see the cities assigned to them (sales_territories) and prospects they
 * own; managers (sales.manage) see everything. Every action is written to sales_activities, and
 * stage or owner changes also to audit_logs.
 *
 * Nothing here changes public search ordering, labels or profiles (CLAUDE.md rule 4).
 */
@Injectable()
export class ProspectsService {
  private readonly aiCache = new Map<string, { at: number; key: string; picks: unknown }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly ai: AiService,
  ) {}

  // ── Keeping prospects in step with the directory ───────────────────────────────

  /** Create a prospect for every active listing that has none, and fill in missing cities. */
  async sync(): Promise<number> {
    const db = this.prisma.db;
    const inst = await db.$executeRawUnsafe(`
      INSERT INTO sales_prospects (id, institution_id, city_id, updated_at)
      SELECT gen_random_uuid(), i.id,
        (SELECT a.city_id FROM institution_branches b JOIN addresses a ON a.id = b.address_id
         WHERE b.institution_id = i.id AND b.deleted_at IS NULL
         ORDER BY b.is_main DESC, b.created_at LIMIT 1),
        now()
      FROM institutions i
      WHERE i.deleted_at IS NULL AND i.record_status = 'ACTIVE'
        AND NOT EXISTS (SELECT 1 FROM sales_prospects p WHERE p.institution_id = i.id)
      ON CONFLICT DO NOTHING`);
    const pro = await db.$executeRawUnsafe(`
      INSERT INTO sales_prospects (id, professional_id, city_id, updated_at)
      SELECT gen_random_uuid(), pr.id,
        (SELECT a.city_id FROM professional_institutions pi
         JOIN institution_branches b ON b.institution_id = pi.institution_id
           AND (pi.branch_id IS NULL OR b.id = pi.branch_id) AND b.deleted_at IS NULL
         JOIN addresses a ON a.id = b.address_id
         WHERE pi.professional_id = pr.id
         ORDER BY pi.is_primary DESC, b.is_main DESC LIMIT 1),
        now()
      FROM professionals pr
      WHERE pr.deleted_at IS NULL AND pr.record_status = 'ACTIVE'
        AND NOT EXISTS (SELECT 1 FROM sales_prospects p WHERE p.professional_id = pr.id)
      ON CONFLICT DO NOTHING`);
    return inst + pro;
  }

  /** The prospect for a listing, created if missing. */
  async ensure(ref: ListingRef): Promise<string> {
    const where =
      ref.kind === 'institution' ? { institutionId: ref.id } : { professionalId: ref.id };
    const found = await this.prisma.db.salesProspect.findFirst({ where, select: { id: true } });
    if (found) return found.id;
    await this.sync();
    const made = await this.prisma.db.salesProspect.findFirst({ where, select: { id: true } });
    if (!made) throw new NotFoundException('Listing not found.');
    return made.id;
  }

  /** Recompute scores: all prospects, or the given ids. Returns how many were scored. */
  async rescore(ids: string[] | null = null): Promise<number> {
    const db = this.prisma.db;
    const rows = await db.$queryRawUnsafe<FeatureRow[]>(FEATURES_SQL, ids);
    const now = Date.now();
    for (let i = 0; i < rows.length; i += 1000) {
      const chunk = rows.slice(i, i + 1000);
      const results = chunk.map((r) => scoreProspect(toFeatures(r, now)));
      await db.$executeRawUnsafe(
        `UPDATE sales_prospects p
         SET score = v.score, score_reasons = v.reasons::jsonb, scored_at = now()
         FROM (SELECT unnest($1::uuid[]) AS id, unnest($2::int[]) AS score,
                      unnest($3::text[]) AS reasons) v
         WHERE p.id = v.id`,
        chunk.map((r) => r.id),
        results.map((s) => s.score),
        results.map((s) => JSON.stringify({ reasons: s.reasons, callable: s.callable })),
      );
    }
    return rows.length;
  }

  // ── Access ─────────────────────────────────────────────────────────────────────

  private isManager(auth: AuthContext) {
    return auth.permissions.has('sales.manage');
  }

  async territoryCityIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.db.salesTerritory.findMany({
      where: { userId },
      select: { cityId: true },
    });
    return rows.map((r) => r.cityId);
  }

  /** Prospects this user may see: managers all; others their cities and their own. */
  private async scope(auth: AuthContext): Promise<Prisma.SalesProspectWhereInput> {
    if (this.isManager(auth)) return {};
    const cities = await this.territoryCityIds(auth.userId);
    return { OR: [{ cityId: { in: cities } }, { ownerId: auth.userId }] };
  }

  private async load(auth: AuthContext, id: string) {
    const p = await this.prisma.db.salesProspect.findFirst({
      where: { AND: [{ id }, await this.scope(auth)] },
      include: listingInclude,
    });
    if (!p) throw new NotFoundException('Prospect not found, or not in your cities.');
    return p;
  }

  // ── Lists ──────────────────────────────────────────────────────────────────────

  async list(auth: AuthContext, q: ProspectQuery) {
    const db = this.prisma.db;
    const now = new Date();
    const endOfToday = new Date(now.getTime() + 4 * HOUR);
    const and: Prisma.SalesProspectWhereInput[] = [await this.scope(auth)];
    if (q.cityId) and.push({ cityId: q.cityId });
    if (q.stage) and.push({ stage: q.stage });
    if (q.kind === 'institution') and.push({ institutionId: { not: null } });
    if (q.kind === 'professional') and.push({ professionalId: { not: null } });
    if (q.q)
      and.push({
        OR: [
          { institution: { name: { contains: q.q, mode: 'insensitive' } } },
          { professional: { fullName: { contains: q.q, mode: 'insensitive' } } },
        ],
      });
    if (q.view === 'mine') and.push({ ownerId: auth.userId });
    if (q.view === 'open') and.push({ ownerId: null, stage: { notIn: CLOSED } });
    if (q.view === 'never_called') and.push({ contactAttempts: 0, stage: 'NEW' });
    if (q.view === 'due')
      and.push({
        nextFollowUpAt: { lte: endOfToday },
        stage: { notIn: CLOSED },
        ...(this.isManager(auth) ? {} : { ownerId: auth.userId }),
      });
    const where: Prisma.SalesProspectWhereInput = { AND: and };
    const [total, rows] = await Promise.all([
      db.salesProspect.count({ where }),
      db.salesProspect.findMany({
        where,
        orderBy:
          q.view === 'due'
            ? [{ nextFollowUpAt: 'asc' }]
            : [{ score: 'desc' }, { updatedAt: 'desc' }, { id: 'asc' }],
        skip: (q.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: listingInclude,
      }),
    ]);
    const metrics = await this.metrics(rows.map((r) => r.institutionId ?? r.professionalId!));
    return {
      total,
      page: q.page,
      pageSize: PAGE_SIZE,
      rows: rows.map((p) => this.row(p, metrics)),
    };
  }

  private row(p: ProspectWithListing, metrics: Map<string, { leads30: number; views30: number }>) {
    const l = listingOf(p);
    const reasons = (p.scoreReasons as { reasons?: string[] } | null)?.reasons ?? [];
    return {
      id: p.id,
      listing: { kind: l.kind, name: l.name, slug: l.slug, type: l.type, isClaimed: l.isClaimed },
      phone: l.contacts.find((c) => c.phone)?.phone ?? null,
      city: p.city?.name ?? null,
      stage: p.stage,
      owner: p.owner ? { id: p.owner.id, name: userName(p.owner) } : null,
      score: p.score,
      reasons,
      nextFollowUpAt: p.nextFollowUpAt,
      lastContactedAt: p.lastContactedAt,
      lastOutcome: p.lastOutcome,
      contactAttempts: p.contactAttempts,
      ...(metrics.get(l.id) ?? { leads30: 0, views30: 0 }),
    };
  }

  /** 30-day leads and views per listing id. */
  private async metrics(ids: string[]) {
    const out = new Map<string, { leads30: number; views30: number }>();
    if (!ids.length) return out;
    const rows = await this.prisma.db.$queryRawUnsafe<
      { sid: string; leads30: number; views30: number }[]
    >(
      `SELECT x.sid,
         (SELECT count(*)::int FROM leads l WHERE l.status = 'NEW'
            AND COALESCE(l.institution_id, l.professional_id) = x.sid
            AND l.created_at > now() - interval '30 days') AS leads30,
         (SELECT COALESCE(sum(views), 0)::int FROM listing_stats_daily s
            WHERE s.subject_id = x.sid
            AND s.day > (now() AT TIME ZONE 'Asia/Kolkata')::date - 30) AS views30
       FROM unnest($1::uuid[]) AS x(sid)`,
      ids,
    );
    for (const r of rows) out.set(r.sid, { leads30: r.leads30, views30: r.views30 });
    return out;
  }

  // ── Detail ─────────────────────────────────────────────────────────────────────

  async detail(auth: AuthContext, id: string) {
    const p = await this.load(auth, id);
    const l = listingOf(p);
    const db = this.prisma.db;
    const [activities, results, enrollments] = await Promise.all([
      db.salesActivity.findMany({
        where: { prospectId: id },
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: { user: { select: { fullName: true, email: true } } },
      }),
      this.results({ kind: l.kind, id: l.id }),
      db.salesSequenceEnrollment.findMany({
        where: { prospectId: id },
        select: {
          sequence: true,
          step: true,
          status: true,
          nextRunAt: true,
          lastSentAt: true,
          stopReason: true,
        },
      }),
    ]);
    const reasons = (p.scoreReasons as { reasons?: string[] } | null)?.reasons ?? [];
    return {
      id: p.id,
      listing: l,
      city: p.city?.name ?? null,
      stage: p.stage,
      owner: p.owner ? { id: p.owner.id, name: userName(p.owner) } : null,
      score: p.score,
      reasons,
      nextFollowUpAt: p.nextFollowUpAt,
      lastContactedAt: p.lastContactedAt,
      lastOutcome: p.lastOutcome,
      contactAttempts: p.contactAttempts,
      convertedAt: p.convertedAt,
      conversionType: p.conversionType,
      emailOptOut: p.emailOptOutAt !== null,
      results,
      enrollments,
      activities: activities.map((a) => ({
        id: a.id,
        type: a.type,
        outcome: a.outcome,
        note: a.note,
        meta: a.meta,
        createdAt: a.createdAt,
        by: a.user ? userName(a.user) : 'DoctorDM automation',
      })),
    };
  }

  /**
   * What DoctorDM delivered to a listing: profile views, WhatsApp clicks and patient enquiries
   * (counts and dates only; the CRM never shows patients' names or numbers).
   */
  async results(ref: ListingRef) {
    const db = this.prisma.db;
    const [stats] = await db.$queryRawUnsafe<
      { v30: number; v90: number; vall: number; w30: number; wall: number }[]
    >(
      `SELECT
         COALESCE(sum(views) FILTER (WHERE day > d - 30), 0)::int AS v30,
         COALESCE(sum(views) FILTER (WHERE day > d - 90), 0)::int AS v90,
         COALESCE(sum(views), 0)::int AS vall,
         COALESCE(sum(whatsapp_opens) FILTER (WHERE day > d - 30), 0)::int AS w30,
         COALESCE(sum(whatsapp_opens), 0)::int AS wall
       FROM listing_stats_daily, (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date AS d) t
       WHERE subject_id = $1::uuid`,
      ref.id,
    );
    const subject =
      ref.kind === 'institution' ? { institutionId: ref.id } : { professionalId: ref.id };
    const leads = await db.lead.findMany({
      where: { ...subject, status: 'NEW' },
      orderBy: { createdAt: 'desc' },
      select: { source: true, createdAt: true },
    });
    const since = (days: number) => Date.now() - days * DAY;
    const count = (days: number | null, source?: 'CALLBACK' | 'WHATSAPP') =>
      leads.filter(
        (l) =>
          (days === null || l.createdAt.getTime() > since(days)) &&
          (!source || l.source === source),
      ).length;
    return {
      views30: stats?.v30 ?? 0,
      views90: stats?.v90 ?? 0,
      viewsAll: stats?.vall ?? 0,
      whatsappClicks30: stats?.w30 ?? 0,
      whatsappClicksAll: stats?.wall ?? 0,
      leads30: count(30),
      leads90: count(90),
      leadsAll: count(null),
      whatsappLeadsAll: count(null, 'WHATSAPP'),
      callbackLeadsAll: count(null, 'CALLBACK'),
      lastLeadAt: leads[0]?.createdAt ?? null,
    };
  }

  // ── Working a prospect ─────────────────────────────────────────────────────────

  async logActivity(auth: AuthContext, id: string, input: SalesActivityInput) {
    const p = await this.load(auth, id);
    const now = new Date();
    const contact = ['CALL', 'WHATSAPP', 'EMAIL', 'MEETING'].includes(input.type);
    let stage: SalesStage = input.stage ?? p.stage;
    // Sensible defaults the salesperson can override by choosing a stage.
    if (!input.stage) {
      if (input.outcome === 'INTERESTED' && ['NEW', 'CONTACTED', 'LOST'].includes(p.stage))
        stage = 'INTERESTED';
      else if (input.outcome === 'NOT_INTERESTED' && p.stage !== 'CONVERTED') stage = 'LOST';
      else if (contact && p.stage === 'NEW') stage = 'CONTACTED';
    }
    if (stage === 'CONVERTED' && p.stage !== 'CONVERTED' && !this.isManager(auth) && !input.note)
      throw new BadRequestException('Add a note saying what they signed up for.');
    let nextFollowUpAt: Date | null | undefined =
      input.nextFollowUpAt === undefined
        ? undefined
        : input.nextFollowUpAt === null
          ? null
          : new Date(input.nextFollowUpAt);
    if (nextFollowUpAt && nextFollowUpAt.getTime() < now.getTime() - HOUR)
      throw new BadRequestException('Pick a follow-up time in the future.');
    // Asked to call back but no time given: tomorrow, same time.
    if (nextFollowUpAt === undefined && input.outcome === 'CALL_BACK_LATER')
      nextFollowUpAt = new Date(now.getTime() + DAY);
    // A finished conversation needs no follow-up.
    if (['CONVERTED', 'LOST', 'DO_NOT_CONTACT'].includes(stage) && nextFollowUpAt === undefined)
      nextFollowUpAt = null;
    // Contact made and no new follow-up chosen: the old one is done.
    if (contact && nextFollowUpAt === undefined && p.nextFollowUpAt && p.nextFollowUpAt <= now)
      nextFollowUpAt = null;

    await this.prisma.db.$transaction(async (tx) => {
      await tx.salesActivity.create({
        data: {
          prospectId: id,
          userId: auth.userId,
          type: input.type,
          outcome: input.outcome ?? null,
          note: input.note ?? null,
          meta:
            nextFollowUpAt !== undefined
              ? { nextFollowUpAt: nextFollowUpAt?.toISOString() ?? null }
              : undefined,
        },
      });
      const data: Prisma.SalesProspectUpdateInput = {};
      if (contact) data.lastContactedAt = now;
      if (input.type === 'CALL') {
        data.contactAttempts = { increment: 1 };
        data.lastOutcome = input.outcome ?? null;
      }
      if (nextFollowUpAt !== undefined) data.nextFollowUpAt = nextFollowUpAt;
      // Whoever works an unowned prospect first owns it.
      if (!p.ownerId) data.owner = { connect: { id: auth.userId } };
      if (stage !== p.stage) {
        data.stage = stage;
        if (stage === 'CONVERTED') {
          data.convertedAt = now;
          data.conversionType = 'SALES';
        }
        await tx.salesActivity.create({
          data: {
            prospectId: id,
            userId: auth.userId,
            type: 'STAGE_CHANGE',
            meta: { from: p.stage, to: stage },
          },
        });
        await this.audit.log(
          {
            actorId: auth.userId,
            action: 'sales.stage_changed',
            entityType: 'sales_prospect',
            entityId: id,
            before: { stage: p.stage },
            after: { stage },
          },
          tx,
        );
      }
      if (!p.ownerId)
        await this.audit.log(
          {
            actorId: auth.userId,
            action: 'sales.prospect_owned',
            entityType: 'sales_prospect',
            entityId: id,
            after: { ownerId: auth.userId },
          },
          tx,
        );
      await tx.salesProspect.update({ where: { id }, data });
    });
    await this.rescore([id]);
    this.aiCache.delete(auth.userId);
    return this.detail(auth, id);
  }

  async assign(auth: AuthContext, id: string, ownerId: string | null) {
    const p = await this.load(auth, id);
    if (ownerId) {
      const ok = await this.prisma.db.user.findFirst({
        where: {
          id: ownerId,
          deletedAt: null,
          roles: {
            some: { role: { permissions: { some: { permission: { code: 'sales.work' } } } } },
          },
        },
        select: { id: true },
      });
      if (!ok) throw new BadRequestException('That person is not on the sales team.');
    }
    if (p.ownerId === ownerId) return this.detail(auth, id);
    await this.prisma.db.$transaction(async (tx) => {
      await tx.salesProspect.update({ where: { id }, data: { ownerId } });
      await tx.salesActivity.create({
        data: {
          prospectId: id,
          userId: auth.userId,
          type: 'ASSIGNED',
          meta: { from: p.ownerId, to: ownerId },
        },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'sales.prospect_assigned',
          entityType: 'sales_prospect',
          entityId: id,
          before: { ownerId: p.ownerId },
          after: { ownerId },
        },
        tx,
      );
    });
    this.aiCache.clear();
    return this.detail(auth, id);
  }

  // ── Next calls ─────────────────────────────────────────────────────────────────

  /**
   * The next `n` calls for this salesperson, best first: open or own prospects in their cities
   * that can be called now, ranked by score; the AI (if configured) chooses among the top 20
   * and explains each pick. Cached for 30 minutes per person, refreshed after they log work.
   */
  async nextCalls(auth: AuthContext, n = 5, opts: { useAi?: boolean } = {}) {
    const db = this.prisma.db;
    const now = new Date();
    const scope = await this.scope(auth);
    const candidates = await db.salesProspect.findMany({
      where: {
        AND: [
          scope,
          { OR: [{ ownerId: null }, { ownerId: auth.userId }] },
          { stage: { notIn: [...CLOSED, 'LOST'] } },
          { score: { gt: 0 } },
          {
            OR: [
              { nextFollowUpAt: null },
              { nextFollowUpAt: { lte: new Date(now.getTime() + 4 * HOUR) } },
            ],
          },
        ],
      },
      orderBy: [{ score: 'desc' }, { id: 'asc' }],
      take: 20,
      include: listingInclude,
    });
    const metrics = await this.metrics(candidates.map((c) => c.institutionId ?? c.professionalId!));
    const rows = candidates.map((c) => this.row(c, metrics));
    const rule = rows.slice(0, n).map((r) => ({
      ...r,
      why: r.reasons.join(' · '),
      opener: null as string | null,
    }));
    if (opts.useAi === false || !this.ai.configured || rows.length === 0)
      return { picks: rule, source: 'rules' as const };

    const key = rows.map((r) => `${r.id}:${r.score}`).join(',');
    const cached = this.aiCache.get(auth.userId);
    if (cached && cached.key === key && Date.now() - cached.at < AI_CACHE_MS)
      return cached.picks as { picks: typeof rule; source: 'ai' };

    const aiInput: AiCandidate[] = rows.map((r) => ({
      id: r.id,
      name: r.listing.name.replace(/^\[SAMPLE\]\s*/, ''),
      type: r.listing.type,
      city: r.city,
      score: r.score,
      reasons: r.reasons,
      stage: r.stage,
      lastOutcome: r.lastOutcome,
      daysSinceContact: r.lastContactedAt
        ? Math.floor((now.getTime() - r.lastContactedAt.getTime()) / DAY)
        : null,
      leads30: r.leads30,
      views30: r.views30,
      claimed: r.listing.isClaimed,
    }));
    const picks = await this.ai.pickNextCalls(aiInput, n);
    if (!picks) return { picks: rule, source: 'rules' as const };
    const byId = new Map(rows.map((r) => [r.id, r]));
    const out = picks.map((p) => ({ ...byId.get(p.id)!, why: p.why, opener: p.opener || null }));
    // Top up from the rule-based order if the AI returned fewer than asked.
    for (const r of rule) if (out.length < n && !out.some((o) => o.id === r.id)) out.push(r);
    const result = { picks: out, source: 'ai' as const };
    this.aiCache.set(auth.userId, { at: Date.now(), key, picks: result });
    return result;
  }

  /** Today's numbers for the salesperson's home screen. */
  async myStats(auth: AuthContext) {
    const db = this.prisma.db;
    const startOfDay = istStartOfDay();
    const monthAgo = new Date(Date.now() - 30 * DAY);
    const [callsToday, connectedToday, due, owned, conversions30, cities] = await Promise.all([
      db.salesActivity.count({
        where: { userId: auth.userId, type: 'CALL', createdAt: { gte: startOfDay } },
      }),
      db.salesActivity.count({
        where: {
          userId: auth.userId,
          type: 'CALL',
          createdAt: { gte: startOfDay },
          outcome: { in: ['CONNECTED', 'INTERESTED', 'NOT_INTERESTED', 'CALL_BACK_LATER'] },
        },
      }),
      db.salesProspect.count({
        where: {
          ownerId: auth.userId,
          stage: { notIn: CLOSED },
          nextFollowUpAt: { lte: new Date(Date.now() + 4 * HOUR) },
        },
      }),
      db.salesProspect.count({ where: { ownerId: auth.userId, stage: { notIn: CLOSED } } }),
      db.salesProspect.count({
        where: { ownerId: auth.userId, stage: 'CONVERTED', convertedAt: { gte: monthAgo } },
      }),
      db.salesTerritory.findMany({
        where: { userId: auth.userId },
        include: { city: { select: { id: true, name: true } } },
      }),
    ]);
    return {
      callsToday,
      connectedToday,
      followUpsDue: due,
      ownedOpen: owned,
      conversions30,
      cities: cities.map((c) => c.city),
      isManager: this.isManager(auth),
      aiEnabled: this.ai.configured,
    };
  }

  // ── Outreach drafts ────────────────────────────────────────────────────────────

  /** A ready-to-send WhatsApp message quoting the listing's results, and its wa.me link. */
  async pitch(auth: AuthContext, id: string, opts: { useAi?: boolean } = {}) {
    const p = await this.load(auth, id);
    const l = listingOf(p);
    const r = await this.results({ kind: l.kind, id: l.id });
    const me = await this.prisma.db.user.findUnique({
      where: { id: auth.userId },
      select: { fullName: true },
    });
    const origin = (loadEnv().SITE_URL ?? loadEnv().WEB_ORIGIN).replace(/\/+$/, '');
    const name = l.name.replace(/^\[SAMPLE\]\s*/, '');
    const profile =
      l.kind === 'professional'
        ? `${origin}/professional/${l.slug}/`
        : `${origin}/${l.type === 'HOSPITAL' ? 'hospital' : 'clinic'}/${l.slug}/`;
    const claim =
      l.kind === 'professional'
        ? `${origin}/claim-profile/${l.slug}/`
        : `${origin}/claim-profile/clinic/${l.slug}/`;
    const facts: string[] = [];
    if (r.views90 > 0)
      facts.push(`${r.views90} people viewed your DoctorDM profile in the last 90 days`);
    if (r.leadsAll > 0)
      facts.push(
        `${r.leadsAll} patient${r.leadsAll === 1 ? '' : 's'} asked to be contacted by you`,
      );
    const intro = `Hello ${name}, this is ${me?.fullName ?? 'the team'} from DoctorDM.`;
    const body = facts.length
      ? `${facts.join(', and ')}.`
      : `Your listing is live on DoctorDM: ${profile}`;
    const ask = l.isClaimed
      ? `With DoctorDM Pro you can receive and reply to these enquiries directly from your dashboard. Can I share the details?`
      : `Claim your free profile to see ${r.leadsAll > 0 ? 'these requests and ' : ''}keep your details correct: ${claim}`;
    const draft = `${intro} ${body} ${ask}`;
    const polished = opts.useAi === false ? null : await this.ai.polishMessage(draft, 'whatsapp');
    const text = polished ?? draft;
    const digits = l.contacts.map((c) => whatsappDigits(c.phone)).find(Boolean) ?? null;
    return {
      text,
      ai: polished !== null,
      whatsappUrl: digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null,
      results: r,
    };
  }
}

/** Midnight in India today, as a UTC instant. */
export function istStartOfDay(now = new Date()): Date {
  const IST = 5.5 * HOUR;
  const local = new Date(now.getTime() + IST);
  local.setUTCHours(0, 0, 0, 0);
  return new Date(local.getTime() - IST);
}

export const PROSPECT_CLOSED_STAGES = CLOSED;
export { listingInclude };
