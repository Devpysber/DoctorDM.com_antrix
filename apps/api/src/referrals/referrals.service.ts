import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type {
  Prisma,
  ReferralAudience,
  ReferralRewardStatus,
  ReferralStatus,
} from '@doctordm/database';
import {
  DEFAULT_REFERRAL_SETTINGS,
  fillInviteMessage,
  INVITE_TARGETS,
  inviteLink,
  isReferralCode,
  leaderboardName,
  milestonesReached,
  REFERRAL_CODE_ALPHABET,
  REFERRAL_SETTINGS_KEY,
  referralEmailKey,
  tierProgress,
  type InviteTarget,
} from '@doctordm/shared';
import {
  normalizeIndianMobile,
  parseReferralSettings,
  type ReferralClickInput,
  type ReferralDecisionInput,
  type ReferralListQuery,
  type ReferralRewardDecisionInput,
  type ReferralSettings,
  type ReferralShareInput,
  type RewardListQuery,
} from '@doctordm/validation';
import { createHmac, randomBytes, randomInt } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { loadEnv } from '../common/config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import type { ListingRef } from '../sales/prospects.service';
import { SalesHooksService } from '../sales/sales-hooks.service';

type Tx = Prisma.TransactionClient;
const SALT_KEY = 'referrals.ip_salt';
const PAGE_SIZE = 25;
const DAY = 86_400_000;
const IST_TODAY = `(now() AT TIME ZONE 'Asia/Kolkata')::date`;
const PEERS: ReferralAudience[] = ['PROFESSIONAL', 'INSTITUTION'];

export const HOLD_REASONS: Record<string, string> = {
  self_referral: 'Looks like the same person (same mailbox as the referrer)',
  self_referral_phone: 'Same phone number as the referrer',
  same_network_as_referrer: 'Signed up from the same network as the referrer',
  many_signups_same_network: 'Several sign-ups from one network on this invite in a day',
  duplicate_phone: 'This phone number already counted for another referral',
  daily_limit: "Over the referrer's daily limit of verified referrals",
};

/** Six random characters from the invite alphabet, plus two more: 8 in all. */
export function newReferralCode(): string {
  let s = '';
  for (let i = 0; i < 8; i++) s += REFERRAL_CODE_ALPHABET[randomInt(REFERRAL_CODE_ALPHABET.length)];
  return s;
}

/** Calendar-month arithmetic that keeps the time of day; 31 Jan + 1 month = 28/29 Feb. */
export function addMonths(d: Date, months: number): Date {
  const r = new Date(d);
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + months);
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, last));
  return r;
}

/**
 * Refer-a-friend: invite codes, attribution at sign-up, qualification once the invited account
 * is verified, anti-abuse holds, and non-cash rewards. See docs/referrals.md.
 * Hooks called from sign-up, email verification and claim approval never throw.
 */
@Injectable()
export class ReferralsService {
  private readonly logger = new Logger(ReferralsService.name);
  private salt?: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly sales: SalesHooksService,
  ) {}

  // ── Settings ──────────────────────────────────────────────────────────────────

  async settings(): Promise<ReferralSettings> {
    const row = await this.prisma.db.systemSetting.findUnique({
      where: { key: REFERRAL_SETTINGS_KEY },
    });
    return parseReferralSettings(row?.value);
  }

  async saveSettings(auth: AuthContext, input: ReferralSettings) {
    const before = await this.settings();
    await this.prisma.db.$transaction(async (tx) => {
      await tx.systemSetting.upsert({
        where: { key: REFERRAL_SETTINGS_KEY },
        create: { key: REFERRAL_SETTINGS_KEY, value: input, updatedById: auth.userId },
        update: { value: input, updatedById: auth.userId },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'referrals.settings_updated',
          entityType: 'system_setting',
          before: before as unknown as Prisma.InputJsonValue,
          after: input as unknown as Prisma.InputJsonValue,
        },
        tx,
      );
    });
    return { settings: await this.settings(), defaults: DEFAULT_REFERRAL_SETTINGS };
  }

  // ── The referrer's own page ─────────────────────────────────────────────────────

  /** The user's invite code, created on first use. */
  async codeFor(userId: string): Promise<{ code: string; leaderboardOptOut: boolean }> {
    const db = this.prisma.db;
    const found = await db.referralCode.findUnique({ where: { userId } });
    if (found) return found;
    for (let i = 0; i < 5; i++) {
      try {
        return await db.referralCode.create({ data: { userId, code: newReferralCode() } });
      } catch (e) {
        if ((e as { code?: string }).code !== 'P2002') throw e;
        // Either the code was taken (try another) or a parallel request made ours.
        const again = await db.referralCode.findUnique({ where: { userId } });
        if (again) return again;
      }
    }
    throw new ConflictException('Could not create an invite code. Try again.');
  }

  /** Who this user refers as: their listing access decides. */
  async audienceOf(userId: string, tx: Tx = this.prisma.db): Promise<ReferralAudience> {
    const [pro, inst] = await Promise.all([
      tx.professionalAccountUser.count({ where: { userId, revokedAt: null } }),
      tx.institutionAccountUser.count({ where: { userId, revokedAt: null } }),
    ]);
    return pro ? 'PROFESSIONAL' : inst ? 'INSTITUTION' : 'PATIENT';
  }

  async summary(auth: AuthContext) {
    const db = this.prisma.db;
    const s = await this.settings();
    const { code, leaderboardOptOut } = await this.codeFor(auth.userId);
    const audience = await this.audienceOf(auth.userId);
    const isPeer = audience !== 'PATIENT';
    const base = loadEnv().SITE_URL ?? loadEnv().WEB_ORIGIN;

    const [byStatus, peers, clicks, rewards, recent] = await Promise.all([
      db.referral.groupBy({
        by: ['status'],
        where: { referrerUserId: auth.userId },
        _count: { _all: true },
      }),
      db.referral.count({
        where: { referrerUserId: auth.userId, status: 'QUALIFIED', audience: { in: PEERS } },
      }),
      db.referralClickDaily.aggregate({
        where: { referrerUserId: auth.userId },
        _sum: { clicks: true, shares: true },
      }),
      db.referralReward.findMany({
        where: { userId: auth.userId },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: {
          id: true,
          kind: true,
          amount: true,
          status: true,
          ruleKey: true,
          createdAt: true,
        },
      }),
      db.referral.findMany({
        where: { referrerUserId: auth.userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          status: true,
          audience: true,
          createdAt: true,
          qualifiedAt: true,
          referred: { select: { fullName: true } },
        },
      }),
    ]);
    const count = (st: ReferralStatus) => byStatus.find((b) => b.status === st)?._count._all ?? 0;
    const qualified = count('QUALIFIED');
    // Professionals and institutions are ranked on the peers they bring in, never on patients.
    const basis = isPeer ? peers : qualified;
    const tier = tierProgress(basis, s.tiers);
    const shares = clicks._sum.shares ?? 0;
    const visits = clicks._sum.clicks ?? 0;
    const signedUp = count('SIGNED_UP') + count('HELD') + qualified;
    const points = rewards
      .filter((r) => r.kind === 'POINTS' && r.status === 'GRANTED')
      .reduce((n, r) => n + r.amount, 0);
    const proMonths = rewards
      .filter((r) => r.kind === 'PRO_MONTHS' && r.status === 'GRANTED')
      .reduce((n, r) => n + r.amount, 0);
    const links = Object.fromEntries(
      INVITE_TARGETS.map((t) => [t, inviteLink(base, code, t)]),
    ) as Record<InviteTarget, string>;
    const messages = Object.fromEntries(
      INVITE_TARGETS.map((t) => [t, fillInviteMessage(s.messages[t], links[t], auth.fullName)]),
    ) as Record<InviteTarget, string>;
    const sortedTiers = [...s.tiers].sort((a, b) => a.count - b.count);

    return {
      enabled: s.enabled,
      code,
      audience,
      links,
      messages,
      stats: { visits, shares, signedUp, qualified, peersQualified: peers, held: count('HELD') },
      countBasis: isPeer ? ('peers' as const) : ('all' as const),
      tier,
      tiers: sortedTiers,
      milestones: isPeer
        ? [...s.professionalMilestones]
            .sort((a, b) => a.count - b.count)
            .map((m) => ({ ...m, reached: peers >= m.count }))
        : [],
      nextMilestone: isPeer ? milestonesReached(peers, s.professionalMilestones).next : null,
      pointsPerReferral: isPeer ? 0 : s.patientPointsPerReferral,
      points,
      proMonths,
      badges: [
        { key: 'first_share', name: 'Spread the word', earned: shares + visits > 0 },
        { key: 'first_signup', name: 'First friend joined', earned: signedUp > 0 },
        { key: 'first_verified', name: 'First verified invite', earned: basis > 0 },
        ...sortedTiers.map((t) => ({
          key: `tier_${t.count}`,
          name: t.name,
          earned: basis >= t.count,
        })),
      ],
      rewards,
      recent: recent.map((r) => ({
        id: r.id,
        name: leaderboardName(r.referred?.fullName),
        status: r.status,
        audience: r.audience,
        createdAt: r.createdAt,
        qualifiedAt: r.qualifiedAt,
      })),
      leaderboardEnabled: s.leaderboardEnabled,
      leaderboardOptOut,
    };
  }

  async setPrefs(userId: string, leaderboardOptOut: boolean) {
    await this.codeFor(userId);
    await this.prisma.db.referralCode.update({ where: { userId }, data: { leaderboardOptOut } });
    return { ok: true, leaderboardOptOut };
  }

  /**
   * This month's top referrers (India time). "peers" counts verified doctors, clinics and
   * hospitals invited; "members" counts all verified friends invited by patient members.
   * Shows "Dr. Anil S." style names only, and never users who opted out.
   */
  async leaderboard(group: 'peers' | 'members', viewerId?: string) {
    const s = await this.settings();
    if (!s.enabled || !s.leaderboardEnabled) return { enabled: false, rows: [], me: null };
    const rows = await this.prisma.db.$queryRawUnsafe<
      { user_id: string; full_name: string | null; n: number }[]
    >(
      `SELECT r.referrer_user_id AS user_id, u.full_name, count(*)::int AS n
         FROM referrals r
         JOIN users u ON u.id = r.referrer_user_id AND u.deleted_at IS NULL
         LEFT JOIN referral_codes c ON c.user_id = r.referrer_user_id
        WHERE r.status = 'QUALIFIED'
          AND r.qualified_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'
          AND COALESCE(c.leaderboard_opt_out, false) = false
          AND ${
            group === 'peers'
              ? `r.audience IN ('PROFESSIONAL', 'INSTITUTION')`
              : `NOT EXISTS (SELECT 1 FROM professional_account_users p WHERE p.user_id = r.referrer_user_id AND p.revoked_at IS NULL)
                 AND NOT EXISTS (SELECT 1 FROM institution_account_users i WHERE i.user_id = r.referrer_user_id AND i.revoked_at IS NULL)`
          }
        GROUP BY 1, 2
        ORDER BY n DESC, min(r.qualified_at) ASC
        LIMIT 10`,
    );
    return {
      enabled: true,
      rows: rows.map((r, i) => ({
        rank: i + 1,
        name: leaderboardName(r.full_name),
        count: r.n,
        isMe: r.user_id === viewerId,
      })),
    };
  }

  // ── Tracking ────────────────────────────────────────────────────────────────────

  /** An invite link was opened. Returns the code to keep in the attribution cookie, or null. */
  async recordClick(input: ReferralClickInput, count = true): Promise<string | null> {
    const db = this.prisma.db;
    const s = await this.settings();
    if (!s.enabled) return null;
    const owner = await db.referralCode.findUnique({
      where: { code: input.code },
      select: { userId: true },
    });
    if (!owner) return null;
    if (count) await this.bump(owner.userId, input.channel, 'clicks');
    return input.code;
  }

  /** The referrer tapped a share button. */
  async recordShare(auth: AuthContext, input: ReferralShareInput) {
    await this.codeFor(auth.userId);
    const firstShare = !(await this.prisma.db.referralClickDaily.findFirst({
      where: { referrerUserId: auth.userId, shares: { gt: 0 } },
      select: { day: true },
    }));
    await this.bump(auth.userId, input.channel, 'shares');
    if (firstShare) {
      const listing = await this.listingOf(auth.userId);
      await this.sales.onReferral(
        listing,
        `Started inviting peers to DoctorDM (first share via ${input.channel}). A good advocate to call.`,
        { event: 'referral_first_share', channel: input.channel },
      );
    }
    return { ok: true };
  }

  private async bump(userId: string, channel: string, col: 'clicks' | 'shares') {
    await this.prisma.db.$executeRawUnsafe(
      `INSERT INTO referral_clicks_daily (day, referrer_user_id, channel, ${col})
       VALUES (${IST_TODAY}, $1::uuid, $2, 1)
       ON CONFLICT (day, referrer_user_id, channel)
       DO UPDATE SET ${col} = referral_clicks_daily.${col} + 1`,
      userId,
      channel,
    );
  }

  private async ipHash(ip: string | undefined): Promise<string | null> {
    if (!ip) return null;
    if (!this.salt) {
      const db = this.prisma.db;
      await db.systemSetting.upsert({
        where: { key: SALT_KEY },
        create: { key: SALT_KEY, value: { salt: randomBytes(32).toString('base64url') } },
        update: {},
      });
      const row = await db.systemSetting.findUniqueOrThrow({ where: { key: SALT_KEY } });
      this.salt = (row.value as { salt: string }).salt;
    }
    // IPv4 networks share a /24 at home and at work; IPv6 a /64.
    const v4 = ip.replace(/^::ffff:/, '');
    const net = /^\d+\.\d+\.\d+\.\d+$/.test(v4)
      ? v4.split('.').slice(0, 3).join('.')
      : ip.split(':').slice(0, 4).join(':');
    return createHmac('sha256', this.salt).update(net).digest('hex').slice(0, 32);
  }

  /**
   * Sign-up through an invite. Records the referral (once per mailbox) and holds it for staff
   * review when an anti-abuse rule fires. Never throws: sign-up must not fail because of this.
   */
  async attachOnSignup(
    user: { id: string; email: string },
    code: string | undefined,
    client: { ip?: string; channel?: string },
  ) {
    try {
      if (!isReferralCode(code)) return;
      const db = this.prisma.db;
      const s = await this.settings();
      if (!s.enabled) return;
      const owner = await db.referralCode.findUnique({
        where: { code },
        include: { user: { select: { id: true, email: true, deletedAt: true, status: true } } },
      });
      if (!owner || owner.user.id === user.id || owner.user.deletedAt) return;
      if (owner.user.status !== 'ACTIVE') return;
      const emailKey = referralEmailKey(user.email);
      // The same mailbox counts once, ever.
      if (await db.referral.findUnique({ where: { emailKey }, select: { id: true } })) return;

      const ipHash = await this.ipHash(client.ip);
      let holdReason: string | null = null;
      if (referralEmailKey(owner.user.email) === emailKey) holdReason = 'self_referral';
      if (!holdReason && ipHash) {
        const lastLogin = await db.loginEvent.findFirst({
          where: { userId: owner.userId, success: true },
          orderBy: { createdAt: 'desc' },
          select: { ip: true },
        });
        if (lastLogin?.ip && (await this.ipHash(lastLogin.ip)) === ipHash)
          holdReason = 'same_network_as_referrer';
      }
      if (!holdReason && ipHash) {
        const recent = await db.referral.count({
          where: {
            referrerUserId: owner.userId,
            signupIpHash: ipHash,
            createdAt: { gte: new Date(Date.now() - DAY) },
          },
        });
        if (recent >= s.maxSignupsPerIpPerDay) holdReason = 'many_signups_same_network';
      }
      const ref = await db.referral.create({
        data: {
          referrerUserId: owner.userId,
          referredUserId: user.id,
          emailKey,
          signupIpHash: ipHash,
          channel: client.channel?.slice(0, 20) ?? null,
          status: holdReason ? 'HELD' : 'SIGNED_UP',
          holdReason,
        },
      });
      await this.audit.log({
        actorId: user.id,
        action: 'referral.signed_up',
        entityType: 'referral',
        entityId: ref.id,
        after: { referrerUserId: owner.userId, status: ref.status, holdReason },
      });
    } catch (e) {
      this.logger.error(`Referral attach failed: ${(e as Error).message}`);
    }
  }

  /** Patients qualify once their email is verified. Never throws. */
  async onEmailVerified(userId: string) {
    try {
      const ref = await this.prisma.db.referral.findUnique({ where: { referredUserId: userId } });
      if (!ref || ref.status !== 'SIGNED_UP') return;
      await this.qualify(ref.id, 'PATIENT', null, null);
    } catch (e) {
      this.logger.error(`Referral email hook failed: ${(e as Error).message}`);
    }
  }

  /**
   * A claim or new-listing application was approved: the invited account is now a verified
   * professional or institution. Upgrades a patient-level referral to a peer referral. Never throws.
   */
  async onClaimApproved(claimId: string) {
    try {
      const db = this.prisma.db;
      const claim = await db.claim.findUnique({
        where: { id: claimId },
        select: {
          type: true,
          status: true,
          claimantUserId: true,
          submittedMobile: true,
          professionalId: true,
          institutionId: true,
          professional: { select: { fullName: true } },
          institution: { select: { name: true } },
        },
      });
      if (!claim || claim.status !== 'APPROVED') return;
      const ref = await db.referral.findUnique({
        where: { referredUserId: claim.claimantUserId },
        include: { referrer: { select: { fullName: true, email: true } } },
      });
      if (!ref || ref.status === 'REJECTED') return;
      const audience: ReferralAudience =
        claim.type === 'INSTITUTION' ? 'INSTITUTION' : 'PROFESSIONAL';
      const phone = claim.submittedMobile ? normalizeIndianMobile(claim.submittedMobile) : null;
      await this.qualify(ref.id, audience, phone, null);

      // CRM: the new listing joined through a referral; the referrer is an advocate.
      const listing: ListingRef | null = claim.institutionId
        ? { kind: 'institution', id: claim.institutionId }
        : claim.professionalId
          ? { kind: 'professional', id: claim.professionalId }
          : null;
      const referrerListing = await this.listingOf(ref.referrerUserId);
      const listingName = claim.institution?.name ?? claim.professional?.fullName ?? 'A listing';
      await this.sales.onReferral(
        listing,
        `Joined DoctorDM through a referral from ${ref.referrer.fullName ?? ref.referrer.email}. New verified account: a good moment to offer ads and marketing services.`,
        { event: 'referral_joined', referralId: ref.id, referrerListing },
      );
      await this.sales.onReferral(
        referrerListing,
        `Referred ${listingName}, now verified on DoctorDM.`,
        { event: 'referral_made', referralId: ref.id, referredListing: listing },
      );
    } catch (e) {
      this.logger.error(`Referral claim hook failed: ${(e as Error).message}`);
    }
  }

  /** The user's first listing: their professional profile, else an institution they own or run. */
  private async listingOf(userId: string): Promise<ListingRef | null> {
    const db = this.prisma.db;
    const p = await db.professionalAccountUser.findFirst({
      where: { userId, revokedAt: null },
      select: { professionalId: true },
    });
    if (p) return { kind: 'professional', id: p.professionalId };
    const i = await db.institutionAccountUser.findFirst({
      where: { userId, revokedAt: null, branchId: null, role: { in: ['OWNER', 'ADMIN'] } },
      select: { institutionId: true },
    });
    return i ? { kind: 'institution', id: i.institutionId } : null;
  }

  /**
   * Moves a referral to QUALIFIED (or HELD when an anti-abuse rule fires), then works out the
   * referrer's rewards. `staffId` set = a staff decision, which skips the automatic holds.
   */
  private async qualify(
    referralId: string,
    audience: ReferralAudience,
    phone: string | null,
    staffId: string | null,
    note?: string,
  ) {
    const db = this.prisma.db;
    const s = await this.settings();
    const ref = await db.referral.findUniqueOrThrow({ where: { id: referralId } });
    // Peer beats patient: a referral upgraded by claim approval keeps the peer audience.
    const newAudience =
      ref.audience && PEERS.includes(ref.audience) && audience === 'PATIENT'
        ? ref.audience
        : audience;
    let hold: string | null = null;
    if (!staffId) {
      if (ref.status === 'HELD') hold = ref.holdReason ?? 'held';
      if (!hold && phone) {
        const dupe = await db.referral.findFirst({
          where: { phoneNormalized: phone, status: 'QUALIFIED', id: { not: ref.id } },
          select: { id: true },
        });
        if (dupe) hold = 'duplicate_phone';
        const own = await db.claim.findFirst({
          where: { claimantUserId: ref.referrerUserId, submittedMobile: { not: null } },
          select: { submittedMobile: true },
          orderBy: { createdAt: 'desc' },
        });
        if (!hold && own?.submittedMobile && normalizeIndianMobile(own.submittedMobile) === phone)
          hold = 'self_referral_phone';
      }
      if (!hold && ref.status !== 'QUALIFIED') {
        const today = await db.referral.count({
          where: {
            referrerUserId: ref.referrerUserId,
            status: 'QUALIFIED',
            qualifiedAt: { gte: new Date(Date.now() - DAY) },
          },
        });
        if (today >= s.maxQualifiedPerDay) hold = 'daily_limit';
      }
    }
    const status: ReferralStatus = hold ? 'HELD' : 'QUALIFIED';
    try {
      await db.$transaction(async (tx) => {
        await tx.referral.update({
          where: { id: ref.id },
          data: {
            status,
            audience: newAudience,
            phoneNormalized: phone ?? ref.phoneNormalized,
            holdReason: hold,
            qualifiedAt: status === 'QUALIFIED' ? (ref.qualifiedAt ?? new Date()) : ref.qualifiedAt,
            ...(staffId && { decidedById: staffId, decidedAt: new Date(), decisionNote: note }),
          },
        });
        await this.audit.log(
          {
            actorId: staffId,
            action: staffId ? 'referral.qualified_by_staff' : `referral.${status.toLowerCase()}`,
            entityType: 'referral',
            entityId: ref.id,
            before: { status: ref.status, audience: ref.audience },
            after: { status, audience: newAudience, holdReason: hold, note: note ?? null },
          },
          tx,
        );
      });
    } catch (e) {
      // The phone counted for another referral at the same moment (partial unique index).
      if ((e as { code?: string }).code !== 'P2002') throw e;
      await db.referral.update({
        where: { id: ref.id },
        data: { status: 'HELD', holdReason: 'duplicate_phone', audience: newAudience },
      });
      return;
    }
    if (status === 'QUALIFIED') await this.evaluate(ref.referrerUserId);
  }

  // ── Rewards ─────────────────────────────────────────────────────────────────────

  /**
   * Creates the rewards the referrer has earned and not yet received. Professionals and
   * institutions: Pro months at peer milestones. Patients: points per verified friend.
   */
  async evaluate(referrerUserId: string) {
    const db = this.prisma.db;
    const s = await this.settings();
    if (!s.enabled) return;
    const audience = await this.audienceOf(referrerUserId);
    if (audience !== 'PATIENT') {
      const peers = await db.referral.findMany({
        where: { referrerUserId, status: 'QUALIFIED', audience: { in: PEERS } },
        orderBy: { qualifiedAt: 'asc' },
        select: { id: true },
      });
      const { reached } = milestonesReached(peers.length, s.professionalMilestones);
      for (const m of reached.filter((x) => x.proMonths > 0)) {
        await this.createReward(referrerUserId, {
          ruleKey: `pro:${m.count}`,
          kind: 'PRO_MONTHS',
          amount: m.proMonths,
          referralId: peers[m.count - 1]?.id ?? null,
          autoGrant: s.autoGrantRewards,
        });
      }
      return;
    }
    if (s.patientPointsPerReferral <= 0) return;
    const qualified = await db.referral.findMany({
      where: { referrerUserId, status: 'QUALIFIED' },
      select: { id: true },
    });
    for (const r of qualified) {
      await this.createReward(referrerUserId, {
        ruleKey: `points:${r.id}`,
        kind: 'POINTS',
        amount: s.patientPointsPerReferral,
        referralId: r.id,
        // Points are platform-only with no cash value, so they need no staff check.
        autoGrant: true,
      });
    }
  }

  private async createReward(
    userId: string,
    r: {
      ruleKey: string;
      kind: 'PRO_MONTHS' | 'POINTS';
      amount: number;
      referralId: string | null;
      autoGrant: boolean;
    },
  ) {
    const db = this.prisma.db;
    const { count } = await db.referralReward.createMany({
      data: [
        {
          userId,
          ruleKey: r.ruleKey,
          kind: r.kind,
          amount: r.amount,
          referralId: r.referralId,
          status: r.kind === 'POINTS' ? 'GRANTED' : 'PENDING',
          decidedAt: r.kind === 'POINTS' ? new Date() : null,
        },
      ],
      skipDuplicates: true,
    });
    if (!count) return;
    const reward = await db.referralReward.findUniqueOrThrow({
      where: { userId_ruleKey: { userId, ruleKey: r.ruleKey } },
      include: { user: { select: { email: true } } },
    });
    await this.audit.log({
      action: 'referral_reward.created',
      entityType: 'referral_reward',
      entityId: reward.id,
      after: { userId, ruleKey: r.ruleKey, kind: r.kind, amount: r.amount, status: reward.status },
    });
    if (r.kind === 'PRO_MONTHS') {
      if (r.autoGrant) {
        try {
          await this.grant(reward.id, null);
          return;
        } catch (e) {
          this.logger.warn(`Auto-grant left for staff: ${(e as Error).message}`);
        }
      }
      await this.mail.send({
        to: reward.user.email,
        subject: 'You earned free DoctorDM Pro months',
        text: `Thank you for inviting colleagues to DoctorDM. You have earned ${r.amount} free month${r.amount === 1 ? '' : 's'} of DoctorDM Pro. Our team will switch it on shortly.\n\nSee your invites: ${loadEnv().WEB_ORIGIN}/account/invite/`,
      });
    }
  }

  /** Grants a pending Pro-months reward: creates or extends the account's Pro subscription. */
  private async grant(rewardId: string, staffId: string | null, note?: string) {
    const db = this.prisma.db;
    const result = await db.$transaction(async (tx) => {
      const reward = await tx.referralReward.findUnique({
        where: { id: rewardId },
        include: { user: { select: { email: true } } },
      });
      if (!reward) throw new NotFoundException('Reward not found.');
      if (reward.status !== 'PENDING')
        throw new ConflictException('This reward has already been decided.');
      let subscriptionId: string | null = null;
      if (reward.kind === 'PRO_MONTHS') {
        const listing = await this.listingOfTx(tx, reward.userId);
        if (!listing)
          throw new ConflictException(
            'This member has no verified listing to put Pro on. Grant it once their claim is approved.',
          );
        const subject =
          listing.kind === 'professional'
            ? { professionalId: listing.id }
            : { institutionId: listing.id };
        const plan = await tx.plan.findUnique({ where: { code: 'PRO' } });
        if (!plan) throw new ConflictException('The Pro plan is missing.');
        const now = new Date();
        await tx.subscription.updateMany({
          where: { ...subject, status: 'ACTIVE', endsAt: { lte: now } },
          data: { status: 'EXPIRED' },
        });
        const live = await tx.subscription.findFirst({ where: { ...subject, status: 'ACTIVE' } });
        if (live && !live.endsAt)
          throw new ConflictException(
            'This account already has Pro with no end date. Agree another reward with them and revoke this one.',
          );
        if (live) {
          await tx.subscription.update({
            where: { id: live.id },
            data: {
              endsAt: addMonths(live.endsAt!, reward.amount),
              notes: `${live.notes ? `${live.notes}\n` : ''}+${reward.amount} month(s) referral reward`,
            },
          });
          subscriptionId = live.id;
        } else {
          const sub = await tx.subscription.create({
            data: {
              ...subject,
              planId: plan.id,
              status: 'ACTIVE',
              source: 'MANUAL',
              endsAt: addMonths(now, reward.amount),
              activatedById: staffId,
              notes: `Referral reward: ${reward.amount} free month(s)`,
            },
          });
          subscriptionId = sub.id;
        }
      }
      // Conditional on PENDING so a concurrent decision cannot grant twice.
      const { count } = await tx.referralReward.updateMany({
        where: { id: reward.id, status: 'PENDING' },
        data: {
          status: 'GRANTED',
          subscriptionId,
          decidedById: staffId,
          decidedAt: new Date(),
          note: note ?? null,
        },
      });
      if (!count) throw new ConflictException('This reward has already been decided.');
      await this.audit.log(
        {
          actorId: staffId,
          action: 'referral_reward.granted',
          entityType: 'referral_reward',
          entityId: reward.id,
          before: { status: 'PENDING' },
          after: { status: 'GRANTED', subscriptionId, note: note ?? null },
        },
        tx,
      );
      return { email: reward.user.email, amount: reward.amount, kind: reward.kind };
    });
    if (result.kind === 'PRO_MONTHS') {
      await this.mail.send({
        to: result.email,
        subject: 'Your free DoctorDM Pro months are on',
        text: `Thank you for inviting colleagues to DoctorDM. ${result.amount} free month${result.amount === 1 ? '' : 's'} of DoctorDM Pro ${result.amount === 1 ? 'has' : 'have'} been added to your account. Pro gives you software tools; it never changes your place in search results.\n\nInvite more colleagues: ${loadEnv().WEB_ORIGIN}/account/invite/`,
      });
    }
  }

  private async listingOfTx(tx: Tx, userId: string): Promise<ListingRef | null> {
    const p = await tx.professionalAccountUser.findFirst({
      where: { userId, revokedAt: null, role: 'OWNER' },
      select: { professionalId: true },
    });
    if (p) return { kind: 'professional', id: p.professionalId };
    const i = await tx.institutionAccountUser.findFirst({
      where: { userId, revokedAt: null, branchId: null, role: { in: ['OWNER', 'ADMIN'] } },
      select: { institutionId: true },
    });
    return i ? { kind: 'institution', id: i.institutionId } : null;
  }

  private async revoke(rewardId: string, staffId: string, note: string) {
    await this.prisma.db.$transaction(async (tx) => {
      const reward = await tx.referralReward.findUnique({ where: { id: rewardId } });
      if (!reward) throw new NotFoundException('Reward not found.');
      if (reward.status === 'REVOKED') throw new ConflictException('Already revoked.');
      if (reward.status === 'GRANTED' && reward.kind === 'PRO_MONTHS' && reward.subscriptionId) {
        const sub = await tx.subscription.findUnique({ where: { id: reward.subscriptionId } });
        if (sub?.status === 'ACTIVE' && sub.endsAt) {
          const endsAt = addMonths(sub.endsAt, -reward.amount);
          await tx.subscription.update({
            where: { id: sub.id },
            data: endsAt <= new Date() ? { status: 'CANCELLED', endsAt: new Date() } : { endsAt },
          });
        }
      }
      await tx.referralReward.update({
        where: { id: reward.id },
        data: { status: 'REVOKED', decidedById: staffId, decidedAt: new Date(), note },
      });
      await this.audit.log(
        {
          actorId: staffId,
          action: 'referral_reward.revoked',
          entityType: 'referral_reward',
          entityId: reward.id,
          before: { status: reward.status },
          after: { status: 'REVOKED', note },
        },
        tx,
      );
    });
  }

  // ── Staff ───────────────────────────────────────────────────────────────────────

  async adminList(q: ReferralListQuery) {
    const db = this.prisma.db;
    const where: Prisma.ReferralWhereInput = {
      ...(q.status !== 'ALL' && { status: q.status }),
      ...(q.q && {
        OR: [
          { referrer: { email: { contains: q.q.toLowerCase() } } },
          { referrer: { fullName: { contains: q.q, mode: 'insensitive' } } },
          { referred: { email: { contains: q.q.toLowerCase() } } },
          { referred: { fullName: { contains: q.q, mode: 'insensitive' } } },
        ],
      }),
    };
    const user = {
      select: {
        id: true,
        fullName: true,
        email: true,
        emailVerifiedAt: true,
        professionalAccess: {
          where: { revokedAt: null },
          select: { professional: { select: { id: true, fullName: true, slug: true } } },
          take: 1,
        },
        institutionAccess: {
          where: { revokedAt: null },
          select: { institution: { select: { id: true, name: true, slug: true, type: true } } },
          take: 1,
        },
      },
    } as const;
    const [total, rows, counts] = await Promise.all([
      db.referral.count({ where }),
      db.referral.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          referrer: user,
          referred: user,
          decidedBy: { select: { fullName: true, email: true } },
        },
      }),
      db.referral.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const listingIds = rows.flatMap((r) =>
      [r.referrer, r.referred].flatMap((u) =>
        u
          ? [
              ...u.professionalAccess.map((a) => a.professional.id),
              ...u.institutionAccess.map((a) => a.institution.id),
            ]
          : [],
      ),
    );
    const prospects = listingIds.length
      ? await db.salesProspect.findMany({
          where: {
            OR: [{ professionalId: { in: listingIds } }, { institutionId: { in: listingIds } }],
          },
          select: { id: true, professionalId: true, institutionId: true, stage: true },
        })
      : [];
    const person = (u: (typeof rows)[number]['referrer'] | null) => {
      if (!u) return null;
      const pro = u.professionalAccess[0]?.professional;
      const inst = u.institutionAccess[0]?.institution;
      const lid = pro?.id ?? inst?.id;
      const prospect = lid
        ? prospects.find((p) => p.professionalId === lid || p.institutionId === lid)
        : undefined;
      return {
        id: u.id,
        name: u.fullName,
        email: u.email,
        emailVerified: Boolean(u.emailVerifiedAt),
        listing: pro
          ? { kind: 'professional' as const, name: pro.fullName, slug: pro.slug }
          : inst
            ? { kind: 'institution' as const, name: inst.name, slug: inst.slug, type: inst.type }
            : null,
        prospect: prospect ? { id: prospect.id, stage: prospect.stage } : null,
      };
    };
    return {
      total,
      page: q.page,
      pageSize: PAGE_SIZE,
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
      holdReasons: HOLD_REASONS,
      rows: rows.map((r) => ({
        id: r.id,
        status: r.status,
        audience: r.audience,
        channel: r.channel,
        holdReason: r.holdReason,
        decisionNote: r.decisionNote,
        decidedBy: r.decidedBy?.fullName ?? r.decidedBy?.email ?? null,
        createdAt: r.createdAt,
        qualifiedAt: r.qualifiedAt,
        referrer: person(r.referrer),
        referred: person(r.referred),
      })),
    };
  }

  async decide(auth: AuthContext, id: string, input: ReferralDecisionInput) {
    const db = this.prisma.db;
    const ref = await db.referral.findUnique({ where: { id } });
    if (!ref) throw new NotFoundException('Referral not found.');
    if (ref.referrerUserId === auth.userId || ref.referredUserId === auth.userId)
      throw new BadRequestException('You cannot decide a referral you are part of.');
    if (input.action === 'QUALIFY') {
      if (ref.status === 'QUALIFIED') throw new ConflictException('Already counted.');
      if (!ref.referredUserId)
        throw new ConflictException('The invited account was deleted, so it cannot count.');
      const audience = ref.audience ?? (await this.audienceOf(ref.referredUserId));
      await this.qualify(ref.id, audience, ref.phoneNormalized, auth.userId, input.note);
      return { ok: true };
    }
    if (ref.status === 'REJECTED') throw new ConflictException('Already rejected.');
    await db.$transaction(async (tx) => {
      await tx.referral.update({
        where: { id },
        data: {
          status: 'REJECTED',
          decidedById: auth.userId,
          decidedAt: new Date(),
          decisionNote: input.note,
        },
      });
      // Points that this referral earned go with it. Pro milestones stay for staff to review.
      await tx.referralReward.updateMany({
        where: { referralId: id, kind: 'POINTS', status: { not: 'REVOKED' } },
        data: {
          status: 'REVOKED',
          decidedById: auth.userId,
          decidedAt: new Date(),
          note: 'Referral rejected',
        },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'referral.rejected',
          entityType: 'referral',
          entityId: id,
          before: { status: ref.status },
          after: { status: 'REJECTED', note: input.note ?? null },
        },
        tx,
      );
    });
    return { ok: true };
  }

  async rewardList(q: RewardListQuery) {
    const db = this.prisma.db;
    const where: Prisma.ReferralRewardWhereInput =
      q.status === 'ALL' ? {} : { status: q.status as ReferralRewardStatus };
    const [total, rows] = await Promise.all([
      db.referralReward.count({ where }),
      db.referralReward.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          user: { select: { id: true, fullName: true, email: true } },
          decidedBy: { select: { fullName: true, email: true } },
          subscription: { select: { id: true, status: true, endsAt: true } },
        },
      }),
    ]);
    const stats = await db.referralReward.groupBy({
      by: ['kind', 'status'],
      _sum: { amount: true },
      _count: { _all: true },
    });
    return {
      total,
      page: q.page,
      pageSize: PAGE_SIZE,
      stats: stats.map((s) => ({
        kind: s.kind,
        status: s.status,
        count: s._count._all,
        amount: s._sum.amount ?? 0,
      })),
      rows: rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        amount: r.amount,
        status: r.status,
        ruleKey: r.ruleKey,
        note: r.note,
        createdAt: r.createdAt,
        decidedAt: r.decidedAt,
        decidedBy: r.decidedBy?.fullName ?? r.decidedBy?.email ?? null,
        user: { id: r.user.id, name: r.user.fullName, email: r.user.email },
        subscription: r.subscription,
      })),
    };
  }

  async decideReward(auth: AuthContext, id: string, input: ReferralRewardDecisionInput) {
    const reward = await this.prisma.db.referralReward.findUnique({ where: { id } });
    if (!reward) throw new NotFoundException('Reward not found.');
    if (reward.userId === auth.userId)
      throw new BadRequestException('You cannot decide your own reward.');
    if (input.action === 'GRANT') await this.grant(id, auth.userId, input.note);
    else await this.revoke(id, auth.userId, input.note!);
    return { ok: true };
  }

  /** Programme totals and the funnel for the admin page. */
  async stats() {
    const db = this.prisma.db;
    const [codes, clicks, byStatus, byAudience, top] = await Promise.all([
      db.referralCode.count(),
      db.referralClickDaily.aggregate({ _sum: { clicks: true, shares: true } }),
      db.referral.groupBy({ by: ['status'], _count: { _all: true } }),
      db.referral.groupBy({
        by: ['audience'],
        where: { status: 'QUALIFIED' },
        _count: { _all: true },
      }),
      db.$queryRawUnsafe<{ user_id: string; full_name: string | null; email: string; n: number }[]>(
        `SELECT r.referrer_user_id AS user_id, u.full_name, u.email, count(*)::int AS n
           FROM referrals r JOIN users u ON u.id = r.referrer_user_id
          WHERE r.status = 'QUALIFIED'
          GROUP BY 1, 2, 3 ORDER BY n DESC LIMIT 10`,
      ),
    ]);
    const count = (st: ReferralStatus) => byStatus.find((b) => b.status === st)?._count._all ?? 0;
    return {
      inviters: codes,
      shares: clicks._sum.shares ?? 0,
      visits: clicks._sum.clicks ?? 0,
      signedUp: count('SIGNED_UP') + count('HELD') + count('QUALIFIED') + count('REJECTED'),
      qualified: count('QUALIFIED'),
      held: count('HELD'),
      rejected: count('REJECTED'),
      qualifiedByAudience: Object.fromEntries(
        byAudience.map((a) => [a.audience ?? 'UNKNOWN', a._count._all]),
      ),
      topReferrers: top.map((t) => ({
        userId: t.user_id,
        name: t.full_name,
        email: t.email,
        count: t.n,
      })),
    };
  }
}
