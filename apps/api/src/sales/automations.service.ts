import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { loadEnv } from '../common/config/env';
import type { AuthContext } from '../auth/auth.types';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { istStartOfDay, listingInclude, listingOf, ProspectsService } from './prospects.service';
import { SalesSettingsService } from './sales-settings.service';
import { SEQUENCES, type SequenceCode } from './sequences';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const LEASE_KEY = 'sales.automations.lease';
const STATE_KEY = 'sales.automations.state';
type State = { rescoredAt?: string; digestDay?: string };

/**
 * Background sales automations, every 10 minutes in the API process:
 * 1. a prospect for every new listing; 2. conversions recorded when a listing is claimed or
 * goes Pro; 3. scores refreshed hourly; 4. email sequences (when switched on); 5. a morning
 * digest for each salesperson. A lease row in system_settings makes sure only one process
 * runs them when the host briefly runs two copies of the app.
 */
@Injectable()
export class AutomationsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(AutomationsService.name);
  private readonly holder = randomUUID();
  private timers: NodeJS.Timeout[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly prospects: ProspectsService,
    private readonly settings: SalesSettingsService,
    private readonly mail: MailService,
  ) {}

  onApplicationBootstrap() {
    const env = loadEnv();
    if (env.NODE_ENV === 'test' || env.SALES_AUTOMATIONS === 'off' || !env.DATABASE_URL) return;
    const tick = () => void this.runOnce().catch((e: Error) => this.logger.error(e.message));
    const first = setTimeout(tick, 90_000);
    const every = setInterval(tick, 10 * MINUTE);
    first.unref();
    every.unref();
    this.timers = [first, every];
  }

  onApplicationShutdown() {
    this.timers.forEach((t) => clearTimeout(t));
  }

  /** One pass of every automation. Returns what it did (tests and the manual "run now"). */
  async runOnce(now = new Date(), opts: { force?: boolean } = {}) {
    if (!(await this.lease(now))) return { skipped: true as const };
    try {
      const state = await this.state();
      const created = await this.prospects.sync();
      const conversions = await this.recordConversions();
      let rescored = 0;
      const last = state.rescoredAt ? new Date(state.rescoredAt).getTime() : 0;
      if (opts.force || created > 0 || conversions > 0 || now.getTime() - last > HOUR) {
        rescored = await this.prospects.rescore();
        state.rescoredAt = now.toISOString();
      }
      const emails = await this.runSequences(now);
      let digests = 0;
      const istNow = new Date(now.getTime() + 5.5 * HOUR);
      const today = istNow.toISOString().slice(0, 10);
      if (istNow.getUTCHours() >= 9 && state.digestDay !== today) {
        digests = await this.sendDigests();
        state.digestDay = today;
      }
      await this.saveState(state);
      return { skipped: false as const, created, conversions, rescored, emails, digests };
    } finally {
      await this.release();
    }
  }

  // ── Lease ──────────────────────────────────────────────────────────────────────

  private async lease(now: Date): Promise<boolean> {
    const until = new Date(now.getTime() + 15 * MINUTE).toISOString();
    const rows = await this.prisma.db.$queryRawUnsafe<{ key: string }[]>(
      `INSERT INTO system_settings (key, value, updated_at)
       VALUES ($1, jsonb_build_object('until', $2::text, 'holder', $3::text), now())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
       WHERE (system_settings.value->>'until')::timestamptz < now()
          OR system_settings.value->>'holder' = $3::text
       RETURNING key`,
      LEASE_KEY,
      until,
      this.holder,
    );
    return rows.length > 0;
  }

  private async release() {
    await this.prisma.db.$executeRawUnsafe(
      `UPDATE system_settings SET value = jsonb_build_object('until', '1970-01-01T00:00:00Z', 'holder', '')
       WHERE key = $1 AND value->>'holder' = $2`,
      LEASE_KEY,
      this.holder,
    );
  }

  private async state(): Promise<State> {
    const row = await this.prisma.db.systemSetting.findUnique({ where: { key: STATE_KEY } });
    return (row?.value as State | undefined) ?? {};
  }

  private async saveState(state: State) {
    await this.prisma.db.systemSetting.upsert({
      where: { key: STATE_KEY },
      create: { key: STATE_KEY, value: state },
      update: { value: state },
    });
  }

  // ── Conversions ────────────────────────────────────────────────────────────────

  /**
   * A listing that claims its profile, or goes Pro, is a conversion. Recorded once per kind,
   * credited to the prospect's owner, with a system activity in the log.
   */
  async recordConversions(): Promise<number> {
    const db = this.prisma.db;
    const rows = await db.$queryRawUnsafe<{ id: string; type: 'CLAIMED' | 'PRO' }[]>(
      `SELECT p.id,
         CASE WHEN EXISTS (
           SELECT 1 FROM subscriptions s JOIN plans pl ON pl.id = s.plan_id
           WHERE COALESCE(s.institution_id, s.professional_id) = COALESCE(p.institution_id, p.professional_id)
             AND s.status = 'ACTIVE' AND s.starts_at <= now()
             AND (s.ends_at IS NULL OR s.ends_at > now()) AND pl.is_active
         ) THEN 'PRO' ELSE 'CLAIMED' END AS type
       FROM sales_prospects p
       LEFT JOIN institutions i ON i.id = p.institution_id
       LEFT JOIN professionals pr ON pr.id = p.professional_id
       WHERE COALESCE(i.is_claimed, pr.is_claimed) = true
         AND (p.conversion_type IS NULL
              OR (p.conversion_type <> 'PRO' AND EXISTS (
                SELECT 1 FROM subscriptions s JOIN plans pl ON pl.id = s.plan_id
                WHERE COALESCE(s.institution_id, s.professional_id) = COALESCE(p.institution_id, p.professional_id)
                  AND s.status = 'ACTIVE' AND s.starts_at <= now()
                  AND (s.ends_at IS NULL OR s.ends_at > now()) AND pl.is_active)))
       LIMIT 500`,
    );
    for (const r of rows) {
      await db.$transaction(async (tx) => {
        const p = await tx.salesProspect.findUniqueOrThrow({ where: { id: r.id } });
        await tx.salesProspect.update({
          where: { id: r.id },
          data: {
            stage: 'CONVERTED',
            convertedAt: new Date(),
            conversionType: r.type,
            nextFollowUpAt: null,
          },
        });
        await tx.salesActivity.create({
          data: {
            prospectId: r.id,
            type: 'SYSTEM',
            note:
              r.type === 'PRO'
                ? 'Converted: the listing is on DoctorDM Pro'
                : 'Converted: the listing claimed its profile',
            meta: {
              event: 'conversion',
              conversionType: r.type,
              from: p.stage,
              ownerId: p.ownerId,
            },
          },
        });
      });
    }
    return rows.length;
  }

  // ── Email sequences ────────────────────────────────────────────────────────────

  async runSequences(now: Date): Promise<number> {
    const settings = await this.settings.get();
    const enabled: SequenceCode[] = [];
    if (settings.claimInviteSequence) enabled.push('CLAIM_INVITE');
    if (settings.monthlyResultsSequence) enabled.push('MONTHLY_RESULTS');
    const db = this.prisma.db;
    const sentToday = await db.salesActivity.count({
      where: { type: 'EMAIL', userId: null, createdAt: { gte: istStartOfDay(now) } },
    });
    let budget = Math.max(0, settings.dailyEmailCap - sentToday);
    if (enabled.length === 0 || budget === 0) return 0;

    if (enabled.includes('CLAIM_INVITE')) await this.enrollClaimInvites(now);
    if (enabled.includes('MONTHLY_RESULTS')) await this.enrollMonthlyResults(now);

    const due = await db.salesSequenceEnrollment.findMany({
      where: { status: 'ACTIVE', nextRunAt: { lte: now }, sequence: { in: enabled } },
      orderBy: { nextRunAt: 'asc' },
      take: Math.min(budget, 200),
      include: { prospect: { include: listingInclude } },
    });
    let sent = 0;
    const origin = (loadEnv().SITE_URL ?? loadEnv().WEB_ORIGIN).replace(/\/+$/, '');
    for (const e of due) {
      if (budget <= 0) break;
      const p = e.prospect;
      const l = listingOf(p);
      const stop = async (reason: string) =>
        db.salesSequenceEnrollment.update({
          where: { id: e.id },
          data: { status: 'STOPPED', stopReason: reason },
        });
      if (
        p.emailOptOutAt ||
        (await db.emailOptOut.findUnique({
          where: { emailNormalized: e.toEmail.trim().toLowerCase() },
          select: { id: true },
        }))
      ) {
        await stop('unsubscribed');
        continue;
      }
      if (e.sequence === 'CLAIM_INVITE' && l.isClaimed) {
        await stop('claimed');
        continue;
      }
      if (
        ['DO_NOT_CONTACT', 'LOST'].includes(p.stage) ||
        (e.sequence === 'CLAIM_INVITE' && p.stage === 'CONVERTED')
      ) {
        await stop(`stage ${p.stage.toLowerCase()}`);
        continue;
      }
      const seq = SEQUENCES[e.sequence as SequenceCode];
      const step = seq.steps[seq.repeatEveryDays ? 0 : e.step];
      if (!step) {
        await db.salesSequenceEnrollment.update({ where: { id: e.id }, data: { status: 'DONE' } });
        continue;
      }
      const r = await this.prospects.results({ kind: l.kind, id: l.id });
      const name = l.name.replace(/^\[SAMPLE\]\s*/, '');
      const facts = {
        listingName: name,
        profileUrl:
          l.kind === 'professional'
            ? `${origin}/professional/${l.slug}/`
            : `${origin}/${l.type === 'HOSPITAL' ? 'hospital' : 'clinic'}/${l.slug}/`,
        claimUrl:
          l.kind === 'professional'
            ? `${origin}/claim-profile/${l.slug}/`
            : `${origin}/claim-profile/clinic/${l.slug}/`,
        unsubscribeUrl: `${origin}/email-preferences/?t=${await this.settings.sign('unsubscribe', p.id)}`,
        views30: r.views30,
        views90: r.views90,
        leads30: r.leads30,
        leadsAll: r.leadsAll,
        whatsappClicks30: r.whatsappClicks30,
      };
      const mail = step.build(facts);
      const nextStep = e.step + 1;
      const next = seq.repeatEveryDays
        ? new Date(now.getTime() + seq.repeatEveryDays * DAY)
        : seq.steps[nextStep]
          ? new Date(now.getTime() + seq.steps[nextStep]!.delayDays * DAY)
          : null;
      if (mail) {
        await this.mail.send({ to: e.toEmail, subject: mail.subject, text: mail.text });
        budget--;
        sent++;
      }
      await db.$transaction(async (tx) => {
        await tx.salesSequenceEnrollment.update({
          where: { id: e.id },
          data: {
            step: nextStep,
            ...(mail ? { lastSentAt: now } : {}),
            ...(next ? { nextRunAt: next } : { status: 'DONE' }),
          },
        });
        if (mail)
          await tx.salesActivity.create({
            data: {
              prospectId: p.id,
              type: 'EMAIL',
              note: `Automated email: ${mail.subject}`,
              meta: { sequence: e.sequence, step: e.step, to: e.toEmail },
            },
          });
      });
    }
    return sent;
  }

  /** Unclaimed listings with an email address and at least one patient enquiry. */
  private async enrollClaimInvites(now: Date) {
    await this.prisma.db.$executeRawUnsafe(
      `INSERT INTO sales_sequence_enrollments (id, prospect_id, sequence, to_email, next_run_at, updated_at)
       SELECT gen_random_uuid(), p.id, 'CLAIM_INVITE', e.email, $1, now()
       FROM sales_prospects p
       JOIN LATERAL (
         SELECT lower(b.email) AS email FROM institution_branches b
         WHERE b.institution_id = p.institution_id AND b.deleted_at IS NULL AND COALESCE(b.email, '') <> ''
         ORDER BY b.is_main DESC LIMIT 1
       ) e ON true
       JOIN institutions i ON i.id = p.institution_id
       WHERE i.is_claimed = false AND p.email_opt_out_at IS NULL
         AND p.stage NOT IN ('CONVERTED', 'LOST', 'DO_NOT_CONTACT')
         AND EXISTS (SELECT 1 FROM leads l WHERE l.institution_id = p.institution_id AND l.status = 'NEW')
       ON CONFLICT (prospect_id, sequence) DO NOTHING`,
      now,
    );
  }

  /** Claimed listings: the account owner's email, or the listing's own. */
  private async enrollMonthlyResults(now: Date) {
    await this.prisma.db.$executeRawUnsafe(
      `INSERT INTO sales_sequence_enrollments (id, prospect_id, sequence, to_email, next_run_at, updated_at)
       SELECT gen_random_uuid(), p.id, 'MONTHLY_RESULTS', e.email, $1, now()
       FROM sales_prospects p
       JOIN LATERAL (
         SELECT email FROM (
           SELECT u.email, 0 AS pri FROM institution_account_users a JOIN users u ON u.id = a.user_id
           WHERE a.institution_id = p.institution_id AND a.revoked_at IS NULL AND a.branch_id IS NULL
             AND a.role IN ('OWNER', 'ADMIN') AND u.deleted_at IS NULL
           UNION ALL
           SELECT u.email, 0 FROM professional_account_users a JOIN users u ON u.id = a.user_id
           WHERE a.professional_id = p.professional_id AND a.revoked_at IS NULL AND u.deleted_at IS NULL
           UNION ALL
           SELECT lower(b.email), 1 FROM institution_branches b
           WHERE b.institution_id = p.institution_id AND b.deleted_at IS NULL AND COALESCE(b.email, '') <> ''
         ) x ORDER BY pri LIMIT 1
       ) e ON true
       LEFT JOIN institutions i ON i.id = p.institution_id
       LEFT JOIN professionals pr ON pr.id = p.professional_id
       WHERE COALESCE(i.is_claimed, pr.is_claimed) = true AND p.email_opt_out_at IS NULL
         AND p.stage <> 'DO_NOT_CONTACT'
       ON CONFLICT (prospect_id, sequence) DO NOTHING`,
      now,
    );
  }

  // ── Morning digest ─────────────────────────────────────────────────────────────

  async sendDigests(): Promise<number> {
    const settings = await this.settings.get();
    if (!settings.dailyDigest) return 0;
    const db = this.prisma.db;
    const users = await db.user.findMany({
      where: {
        deletedAt: null,
        status: 'ACTIVE',
        roles: { some: { role: { code: { in: ['SALES_EXECUTIVE', 'SALES_MANAGER'] } } } },
      },
      include: {
        roles: {
          include: { role: { include: { permissions: { include: { permission: true } } } } },
        },
      },
    });
    const origin = loadEnv().WEB_ORIGIN;
    let sent = 0;
    for (const u of users) {
      const auth: AuthContext = {
        userId: u.id,
        email: u.email,
        fullName: u.fullName,
        emailVerified: true,
        roles: u.roles.map((r) => r.role.code),
        permissions: new Set(
          u.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.code)),
        ),
        sessionId: 'automation',
      };
      const [{ picks }, stats] = await Promise.all([
        this.prospects.nextCalls(auth, 5),
        this.prospects.myStats(auth),
      ]);
      if (picks.length === 0 && stats.followUpsDue === 0) continue;
      const lines = picks.map(
        (p, i) =>
          `${i + 1}. ${p.listing.name.replace(/^\[SAMPLE\]\s*/, '')}${p.city ? ` (${p.city})` : ''}${p.phone ? `, ${p.phone}` : ''}\n   Why: ${p.why}`,
      );
      await this.mail.send({
        to: u.email,
        subject: `Your calls for today: ${picks.length} picks, ${stats.followUpsDue} follow-ups due`,
        text: `Good morning ${u.fullName ?? ''}\n\nFollow-ups due today: ${stats.followUpsDue}\n\nYour next calls:\n${lines.join('\n') || 'None right now.'}\n\nOpen the CRM: ${origin}/admin/crm/`,
      });
      sent++;
    }
    return sent;
  }
}
