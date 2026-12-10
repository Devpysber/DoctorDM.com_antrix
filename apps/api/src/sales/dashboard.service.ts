import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TeamService } from './team.service';

const DAY = 24 * 3_600_000;
const IST_DAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;

/**
 * The sales and admin dashboard: site traffic, what DoctorDM delivered to each listing
 * (views, WhatsApp clicks, patient enquiries), the pipeline, conversions and the team.
 * Aggregates only: no patient names or numbers.
 */
@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly team: TeamService,
  ) {}

  async overview(days: number) {
    const db = this.prisma.db;
    const since = new Date(Date.now() - days * DAY);
    const q = <T>(sql: string, ...params: unknown[]) => db.$queryRawUnsafe<T[]>(sql, ...params);

    const [
      traffic,
      pageTypes,
      leadsDaily,
      leadTotals,
      topListings,
      cities,
      stages,
      conversions,
      emails,
      team,
      contacts,
    ] = await Promise.all([
      q<{ day: Date; views: number }>(
        `SELECT day, sum(views)::int AS views FROM site_traffic_daily
           WHERE day > ${IST_DAY} - $1::int GROUP BY day ORDER BY day`,
        days,
      ),
      q<{ page_type: string; views: number }>(
        `SELECT page_type, sum(views)::int AS views FROM site_traffic_daily
           WHERE day > ${IST_DAY} - $1::int GROUP BY page_type ORDER BY views DESC`,
        days,
      ),
      q<{ day: Date; callback: number; whatsapp: number }>(
        `SELECT (created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
             count(*) FILTER (WHERE source = 'CALLBACK')::int AS callback,
             count(*) FILTER (WHERE source = 'WHATSAPP')::int AS whatsapp
           FROM leads WHERE status = 'NEW' AND created_at > $1 GROUP BY 1 ORDER BY 1`,
        since,
      ),
      q<{ callback: number; whatsapp: number; general: number; unclaimed: number }>(
        `SELECT count(*) FILTER (WHERE l.source = 'CALLBACK')::int AS callback,
             count(*) FILTER (WHERE l.source = 'WHATSAPP')::int AS whatsapp,
             count(*) FILTER (WHERE l.institution_id IS NULL AND l.professional_id IS NULL)::int AS general,
             count(*) FILTER (WHERE COALESCE(i.is_claimed, p.is_claimed) = false)::int AS unclaimed
           FROM leads l LEFT JOIN institutions i ON i.id = l.institution_id
           LEFT JOIN professionals p ON p.id = l.professional_id
           WHERE l.status = 'NEW' AND l.created_at > $1`,
        since,
      ),
      // Results per listing: what DoctorDM achieved for each hospital, clinic and doctor.
      q<{
        prospect_id: string | null;
        kind: string;
        name: string;
        slug: string;
        type: string | null;
        is_claimed: boolean;
        city: string | null;
        views: number;
        wa_clicks: number;
        leads: number;
        stage: string | null;
        owner: string | null;
      }>(
        `WITH s AS (
             SELECT subject_id, sum(views)::int AS views, sum(whatsapp_opens)::int AS wa
             FROM listing_stats_daily WHERE day > ${IST_DAY} - $1::int GROUP BY 1
           ), l AS (
             SELECT COALESCE(institution_id, professional_id) AS subject_id, count(*)::int AS leads
             FROM leads WHERE status = 'NEW' AND created_at > $2
               AND COALESCE(institution_id, professional_id) IS NOT NULL GROUP BY 1
           ), x AS (
             SELECT COALESCE(s.subject_id, l.subject_id) AS subject_id,
               COALESCE(s.views, 0) AS views, COALESCE(s.wa, 0) AS wa, COALESCE(l.leads, 0) AS leads
             FROM s FULL JOIN l ON l.subject_id = s.subject_id
           )
           SELECT sp.id AS prospect_id,
             CASE WHEN i.id IS NOT NULL THEN 'institution' ELSE 'professional' END AS kind,
             COALESCE(i.name, p.full_name) AS name, COALESCE(i.slug, p.slug) AS slug,
             i.type::text AS type, COALESCE(i.is_claimed, p.is_claimed) AS is_claimed,
             c.name AS city, x.views, x.wa AS wa_clicks, x.leads, sp.stage::text AS stage,
             COALESCE(u.full_name, u.email) AS owner
           FROM x
           LEFT JOIN institutions i ON i.id = x.subject_id
           LEFT JOIN professionals p ON p.id = x.subject_id
           LEFT JOIN sales_prospects sp ON sp.institution_id = x.subject_id OR sp.professional_id = x.subject_id
           LEFT JOIN cities c ON c.id = sp.city_id
           LEFT JOIN users u ON u.id = sp.owner_id
           WHERE COALESCE(i.id, p.id) IS NOT NULL
           ORDER BY x.leads DESC, x.views DESC
           LIMIT 25`,
        days,
        since,
      ),
      q<{ city: string; leads: number; views: number }>(
        `WITH sp AS (
             SELECT city_id, COALESCE(institution_id, professional_id) AS sid
             FROM sales_prospects WHERE city_id IS NOT NULL
           ), l AS (
             SELECT sp.city_id, count(*)::int AS leads FROM leads
             JOIN sp ON sp.sid = COALESCE(leads.institution_id, leads.professional_id)
             WHERE leads.status = 'NEW' AND leads.created_at > $2 GROUP BY 1
           ), v AS (
             SELECT sp.city_id, sum(s.views)::int AS views FROM listing_stats_daily s
             JOIN sp ON sp.sid = s.subject_id
             WHERE s.day > ${IST_DAY} - $1::int GROUP BY 1
           )
           SELECT c.name AS city, COALESCE(l.leads, 0) AS leads, COALESCE(v.views, 0) AS views
           FROM cities c LEFT JOIN l ON l.city_id = c.id LEFT JOIN v ON v.city_id = c.id
           WHERE l.city_id IS NOT NULL OR v.city_id IS NOT NULL
           ORDER BY leads DESC, views DESC LIMIT 12`,
        days,
        since,
      ),
      db.salesProspect.groupBy({ by: ['stage'], _count: { _all: true } }),
      q<{ month: string; type: string; n: number }>(
        `SELECT to_char(converted_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month,
             COALESCE(conversion_type, 'SALES') AS type, count(*)::int AS n
           FROM sales_prospects WHERE stage = 'CONVERTED' AND converted_at > now() - interval '6 months'
           GROUP BY 1, 2 ORDER BY 1`,
      ),
      db.salesActivity.count({ where: { type: 'EMAIL', userId: null, createdAt: { gte: since } } }),
      this.team.list(),
      db.patientContact.count({ where: { createdAt: { gte: since } } }),
    ]);

    const views = traffic.reduce((s, r) => s + r.views, 0);
    const [listingViews] = await q<{ views: number; wa: number }>(
      `SELECT COALESCE(sum(views), 0)::int AS views, COALESCE(sum(whatsapp_opens), 0)::int AS wa
       FROM listing_stats_daily WHERE day > ${IST_DAY} - $1::int`,
      days,
    );
    const lt = leadTotals[0] ?? { callback: 0, whatsapp: 0, general: 0, unclaimed: 0 };
    const stageCounts = Object.fromEntries(stages.map((s) => [s.stage, s._count._all]));
    return {
      days,
      totals: {
        pageViews: views,
        profileViews: listingViews?.views ?? 0,
        whatsappClicks: listingViews?.wa ?? 0,
        leads: lt.callback + lt.whatsapp,
        callbackLeads: lt.callback,
        whatsappLeads: lt.whatsapp,
        generalLeads: lt.general,
        leadsOnUnclaimed: lt.unclaimed,
        newPatientContacts: contacts,
        automatedEmails: emails,
      },
      traffic: fillDays(days, traffic, (r) => ({ views: r?.views ?? 0 })),
      leadsDaily: fillDays(days, leadsDaily, (r) => ({
        callback: r?.callback ?? 0,
        whatsapp: r?.whatsapp ?? 0,
      })),
      pageTypes: pageTypes.map((r) => ({ pageType: r.page_type, views: r.views })),
      topListings: topListings.map((r) => ({
        prospectId: r.prospect_id,
        kind: r.kind,
        name: r.name,
        slug: r.slug,
        type: r.type,
        isClaimed: r.is_claimed,
        city: r.city,
        views: r.views,
        whatsappClicks: r.wa_clicks,
        leads: r.leads,
        stage: r.stage,
        owner: r.owner,
      })),
      cities,
      pipeline: ['NEW', 'CONTACTED', 'INTERESTED', 'CONVERTED', 'LOST', 'DO_NOT_CONTACT'].map(
        (stage) => ({ stage, count: stageCounts[stage] ?? 0 }),
      ),
      conversions,
      team,
    };
  }
}

/** One entry per IST day in the window, zero where nothing happened. */
function fillDays<R extends { day: Date }, T>(
  days: number,
  rows: R[],
  pick: (r: R | undefined) => T,
) {
  const key = (d: Date) => d.toISOString().slice(0, 10);
  const byDay = new Map(rows.map((r) => [key(r.day), r]));
  const todayIst = new Date(Date.now() + 5.5 * 3_600_000);
  const out: ({ day: string } & T)[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(
      Date.UTC(todayIst.getUTCFullYear(), todayIst.getUTCMonth(), todayIst.getUTCDate() - i),
    );
    const k = key(d);
    out.push({ day: k, ...pick(byDay.get(k)) });
  }
  return out;
}
