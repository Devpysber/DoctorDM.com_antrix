import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OCCASION_SETTINGS_KEY } from '@doctordm/database';
import {
  addDays,
  buildSchedule,
  getOccasion,
  indiaToday,
  missingMovingYears,
  OCCASIONS,
  publicTheme,
  resolveActiveOccasion,
} from '@doctordm/shared';
import {
  type OccasionDates,
  type OccasionText,
  type OccasionTrackInput,
  parseOccasionSettings,
  type OccasionSettings,
  occasionSettingsSchema,
} from '@doctordm/validation';
import { randomUUID } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';

const IST_TODAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;
/** How long "Apply now" lasts when the occasion has no window around today. */
const APPLY_DAYS = 7;

/**
 * Occasion themes: festive looks for the public site, switched on and off by an automatic
 * yearly schedule (India time) with staff overrides. Themes only change the look: never
 * listings, contact gating or the staff pages.
 */
@Injectable()
export class OccasionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async load(): Promise<OccasionSettings> {
    const row = await this.prisma.db.systemSetting.findUnique({
      where: { key: OCCASION_SETTINGS_KEY },
    });
    return parseOccasionSettings(row?.value);
  }

  /** Everything the admin page shows. */
  async overview(now = new Date()) {
    const s = await this.load();
    const today = indiaToday(now);
    const active = resolveActiveOccasion(s, today);
    const schedule = buildSchedule(s, today);
    const occasions = OCCASIONS.map((o) => {
      const next = schedule.find((r) => r.key === o.key) ?? null;
      return {
        key: o.key,
        name: o.name,
        emoji: o.emoji,
        from: o.from,
        to: o.to,
        primary: o.primary,
        accent: o.accent,
        datesKind: o.dates.kind,
        defaultText: { greeting: o.greeting, banner: o.banner },
        text: { greeting: s.texts[o.key]?.greeting ?? '', banner: s.texts[o.key]?.banner ?? '' },
        next: next ? { id: next.id, from: next.from, to: next.to, status: next.status } : null,
      };
    });
    return {
      today,
      settings: { autoSchedule: s.autoSchedule, parts: s.parts },
      active,
      pausedScheduled: s.override?.mode === 'off' && s.override.until >= today ? s.override : null,
      occasions,
      schedule,
      missingDates: missingMovingYears(today),
      stats: await this.stats(active?.key ?? null, today),
    };
  }

  /** Counts for "How it's doing": the live occasion, else the busiest one in the last 30 days. */
  private async stats(activeKey: string | null, today: string) {
    const from = addDays(today, -29);
    const rows = await this.prisma.db.$queryRawUnsafe<
      { occasion_key: string; metric: string; count: bigint | number }[]
    >(
      `SELECT occasion_key, metric, SUM(count) AS count FROM occasion_stats_daily
       WHERE day >= $1::date GROUP BY occasion_key, metric`,
      from,
    );
    const byKey = new Map<string, Record<string, number>>();
    for (const r of rows) {
      const m = byKey.get(r.occasion_key) ?? {};
      m[r.metric] = Number(r.count);
      byKey.set(r.occasion_key, m);
    }
    let key = activeKey;
    if (!key) {
      let best = 0;
      for (const [k, m] of byKey) if ((m.view ?? 0) > best) [key, best] = [k, m.view ?? 0];
    }
    const m = (key && byKey.get(key)) || {};
    const [leads, enquiries] = await Promise.all([
      this.prisma.db.$queryRawUnsafe<{ n: bigint | number }[]>(
        `SELECT COUNT(*) AS n FROM leads WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date >= $1::date`,
        from,
      ),
      this.prisma.db.$queryRawUnsafe<{ n: bigint | number }[]>(
        `SELECT COUNT(*) AS n FROM enquiries WHERE (created_at AT TIME ZONE 'Asia/Kolkata')::date >= $1::date`,
        from,
      ),
    ]);
    const taps = {
      greeting: m['tap:greeting'] ?? 0,
      banner: m['tap:banner'] ?? 0,
      badge: m['tap:badge'] ?? 0,
    };
    return {
      key,
      from,
      to: today,
      views: m.view ?? 0,
      taps,
      tapsTotal: taps.greeting + taps.banner + taps.badge,
      leadsAfterTap: m.lead ?? 0,
      leadsOnSite: Number(leads[0]?.n ?? 0) + Number(enquiries[0]?.n ?? 0),
    };
  }

  /** Reads, changes, validates and saves the settings in one transaction, with an audit row. */
  private async change(
    auth: AuthContext,
    action: string,
    fn: (s: OccasionSettings, today: string) => void,
  ) {
    const db = this.prisma.db;
    await db.$transaction(async (tx) => {
      const row = await tx.systemSetting.findUnique({ where: { key: OCCASION_SETTINGS_KEY } });
      const before = parseOccasionSettings(row?.value);
      const next = structuredClone(before);
      fn(next, indiaToday());
      const value = occasionSettingsSchema.parse(next);
      await tx.systemSetting.upsert({
        where: { key: OCCASION_SETTINGS_KEY },
        create: { key: OCCASION_SETTINGS_KEY, value, updatedById: auth.userId },
        update: { value, updatedById: auth.userId },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: `settings.occasion_${action}`,
          entityType: 'system_setting',
          entityId: null,
          before: before as object,
          after: value as object,
        },
        tx,
      );
    });
    return this.overview();
  }

  private occasion(key: string) {
    const o = getOccasion(key);
    if (!o) throw new NotFoundException('Unknown occasion.');
    return o;
  }

  saveOptions(auth: AuthContext, body: Pick<OccasionSettings, 'autoSchedule' | 'parts'>) {
    return this.change(auth, 'options_updated', (s) => {
      s.autoSchedule = body.autoSchedule;
      s.parts = body.parts;
    });
  }

  saveText(auth: AuthContext, key: string, text: OccasionText) {
    this.occasion(key);
    return this.change(auth, 'text_updated', (s) => {
      s.texts[key] = text;
    });
  }

  /**
   * Apply now: live for everyone until the end of this occasion's window around today, or for
   * a week when it has none. Wins over the schedule.
   */
  apply(auth: AuthContext, key: string) {
    const o = this.occasion(key);
    return this.change(auth, 'applied', (s, today) => {
      const current = buildSchedule({ ...s, override: null }, today, 0).find(
        (r) => r.key === o.key && r.status === 'now',
      );
      s.override = {
        mode: 'apply',
        key: o.key,
        since: today,
        until: current?.to ?? addDays(today, APPLY_DAYS - 1),
      };
    });
  }

  /** Back to normal look: ends Apply now, or pauses the scheduled theme until its window ends. */
  backToNormal(auth: AuthContext) {
    return this.change(auth, 'turned_off', (s, today) => {
      const active = resolveActiveOccasion(s, today);
      if (!active) {
        s.override = null;
        return;
      }
      if (active.source === 'apply') {
        s.override = null;
        // If the schedule would show the same or another theme now, keep the normal look anyway.
        const scheduled = resolveActiveOccasion(s, today);
        if (scheduled) s.override = { mode: 'off', key: scheduled.key, until: scheduled.until };
      } else {
        s.override = { mode: 'off', key: active.key, until: active.until };
      }
    });
  }

  addSchedule(auth: AuthContext, key: string, dates: OccasionDates) {
    this.occasion(key);
    return this.change(auth, 'scheduled', (s, today) => {
      if (dates.to < today) throw new BadRequestException('Those dates are already over.');
      s.manual.push({ id: randomUUID().slice(0, 8), key, from: dates.from, to: dates.to });
    });
  }

  changeDates(auth: AuthContext, id: string, dates: OccasionDates) {
    return this.change(auth, 'dates_changed', (s) => {
      const m = s.manual.find((r) => r.id === id);
      if (m) {
        m.from = dates.from;
        m.to = dates.to;
      } else {
        this.autoRow(id);
        s.changed[id] = dates;
        s.removed = s.removed.filter((r) => r !== id);
      }
      // A paused theme whose dates moved should follow the new dates.
      if (s.override?.mode === 'off') s.override = null;
    });
  }

  removeSchedule(auth: AuthContext, id: string) {
    return this.change(auth, 'schedule_removed', (s) => {
      if (s.manual.some((r) => r.id === id)) {
        s.manual = s.manual.filter((r) => r.id !== id);
        return;
      }
      this.autoRow(id);
      if (!s.removed.includes(id)) s.removed.push(id);
      delete s.changed[id];
    });
  }

  /** Checks an automatic row id (`key:year`). */
  private autoRow(id: string) {
    const [key, year] = id.split(':');
    const o = key ? getOccasion(key) : undefined;
    const y = Number(year);
    if (!o || o.dates.kind === 'manual' || !Number.isInteger(y) || y < 2000 || y > 2200)
      throw new NotFoundException('That schedule row does not exist.');
  }

  /** The theme a staff member previews (only they see it). */
  async preview(key: string) {
    this.occasion(key);
    const s = await this.load();
    return { ...publicTheme(s, key)!, preview: true };
  }

  /** Cookieless beacon. Only the occasion live right now is counted. */
  async track(input: OccasionTrackInput) {
    const s = await this.load();
    const active = resolveActiveOccasion(s, indiaToday());
    if (active?.key !== input.key) return;
    const metric = input.event === 'tap' ? `tap:${input.part ?? 'banner'}` : input.event;
    await this.prisma.db.$executeRawUnsafe(
      `INSERT INTO occasion_stats_daily (day, occasion_key, metric, count) VALUES (${IST_TODAY}, $1, $2, 1)
       ON CONFLICT (day, occasion_key, metric) DO UPDATE SET count = occasion_stats_daily.count + 1`,
      input.key,
      metric,
    );
  }
}
