/**
 * Refer-a-friend programme: invite links, tiers and non-cash rewards.
 *
 * Compliance (docs/compliance-matrix.md):
 * - Professionals and institutions earn platform credit (free Pro months) only for inviting
 *   PEERS (other professionals, clinics and hospitals) who are then verified. Patients they
 *   bring in earn them nothing: NMC conduct rules bar inducements for patient referrals.
 * - Patients earn points and badges only. Points have no cash value, cannot be exchanged for
 *   money and are never tied to booking or buying medical care.
 * - Nothing here touches search ordering or verification labels (CLAUDE.md rule 4).
 * - A referral only counts once the invited account is verified (email for patients, an
 *   approved claim or listing for professionals and institutions).
 */

export const REFERRAL_SETTINGS_KEY = 'referrals.settings';
/** Cookie that carries the invite code from the invite link to sign-up (30 days). */
export const REFERRAL_COOKIE = 'ddm_ref';
export const REFERRAL_COOKIE_DAYS = 30;

/** Who a referrer or an invited account is. */
export type ReferralAudience = 'PROFESSIONAL' | 'INSTITUTION' | 'PATIENT';
/** Who an invite link is for: it picks the landing page and the prewritten message. */
export type InviteTarget = 'doctor' | 'clinic' | 'patient';
export const INVITE_TARGETS = [
  'doctor',
  'clinic',
  'patient',
] as const satisfies readonly InviteTarget[];
export const SHARE_CHANNELS = ['whatsapp', 'share', 'sms', 'email', 'copy', 'qr', 'other'] as const;
export type ShareChannel = (typeof SHARE_CHANNELS)[number];

/** Where an invite link lands, by target. */
export const INVITE_LANDING: Record<InviteTarget, string> = {
  doctor: '/professionals/',
  clinic: '/institutions/',
  patient: '/signup/?invited=1',
};

export type ReferralMilestone = {
  /** Verified peer sign-ups needed. */
  count: number;
  /** Free Pro months granted at this milestone (0 = badge only). */
  proMonths: number;
};
export type ReferralTier = { count: number; name: string };

export type ReferralSettingsShape = {
  enabled: boolean;
  /** Professional and institution referrers: peers verified → free Pro months. */
  professionalMilestones: ReferralMilestone[];
  /** Patient referrers: points per verified friend (platform-only, no cash value). */
  patientPointsPerReferral: number;
  /** Tiers shown as badges, by verified referrals (everyone). */
  tiers: ReferralTier[];
  leaderboardEnabled: boolean;
  /** Grant Pro months without a staff check. Off by default: staff confirm each reward. */
  autoGrantRewards: boolean;
  /** Anti-abuse: more verified referrals than this in one day go to staff review. */
  maxQualifiedPerDay: number;
  /** Anti-abuse: more sign-ups than this from one network on one code in a day go to review. */
  maxSignupsPerIpPerDay: number;
  /** Prewritten share messages. {link} is replaced with the invite link, {name} with the sender. */
  messages: Record<InviteTarget, string>;
};

export const DEFAULT_REFERRAL_SETTINGS: ReferralSettingsShape = {
  enabled: true,
  professionalMilestones: [
    { count: 1, proMonths: 1 },
    { count: 3, proMonths: 3 },
    { count: 10, proMonths: 12 },
  ],
  patientPointsPerReferral: 100,
  tiers: [
    { count: 1, name: 'Bronze' },
    { count: 3, name: 'Silver' },
    { count: 5, name: 'Gold' },
    { count: 10, name: 'Platinum' },
  ],
  leaderboardEnabled: true,
  autoGrantRewards: false,
  maxQualifiedPerDay: 10,
  maxSignupsPerIpPerDay: 3,
  messages: {
    doctor:
      "Hi, I'm on DoctorDM, India's verified directory of doctors and clinics. Listing is free and your profile is verified against your registration. Claim or create yours here: {link}",
    clinic:
      'Hi, our clinic is listed on DoctorDM, a free verified directory where patients find clinics and hospitals near them. Add or claim your clinic or hospital here: {link}',
    patient:
      'I use DoctorDM to find verified doctors, clinics and hospitals near me. It is free. Join here: {link}',
  },
};

/** Fill a share message template. */
export function fillInviteMessage(template: string, link: string, name?: string | null): string {
  const filled = template.replaceAll('{name}', name?.trim() || 'I');
  return filled.includes('{link}') ? filled.replaceAll('{link}', link) : `${filled} ${link}`;
}

/** The invite link for a code. `base` is the public origin, e.g. https://doctordm.com. */
export function inviteLink(base: string, code: string, target: InviteTarget): string {
  return `${base.replace(/\/$/, '')}/r/${code}/${target === 'patient' ? '' : `?to=${target}`}`;
}

/** Share URLs for one message. Opened by the browser; nothing is sent by DoctorDM. */
export function shareUrls(message: string, subject = 'Join me on DoctorDM') {
  const m = encodeURIComponent(message);
  return {
    whatsapp: `https://wa.me/?text=${m}`,
    sms: `sms:?&body=${m}`,
    email: `mailto:?subject=${encodeURIComponent(subject)}&body=${m}`,
  };
}

/** Invite codes: 8 characters without look-alikes (0/O, 1/I/L). */
export const REFERRAL_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const REFERRAL_CODE_RE = /^[A-HJKMNP-Z2-9]{8}$/;
export function isReferralCode(v: unknown): v is string {
  return typeof v === 'string' && REFERRAL_CODE_RE.test(v);
}

export type TierProgress = {
  current: ReferralTier | null;
  next: ReferralTier | null;
  /** 0-100, progress from the current tier to the next. 100 when the top tier is reached. */
  percent: number;
  /** Verified referrals still needed for the next tier. */
  remaining: number;
};

export function tierProgress(qualified: number, tiers: readonly ReferralTier[]): TierProgress {
  const sorted = [...tiers].sort((a, b) => a.count - b.count);
  let current: ReferralTier | null = null;
  for (const t of sorted) if (qualified >= t.count) current = t;
  const next = sorted.find((t) => t.count > qualified) ?? null;
  if (!next) return { current, next, percent: 100, remaining: 0 };
  const from = current?.count ?? 0;
  const percent = Math.max(
    0,
    Math.min(100, Math.round(((qualified - from) / (next.count - from)) * 100)),
  );
  return { current, next, percent, remaining: next.count - qualified };
}

/** Milestones reached at `qualified` verified peers, with the next one still to come. */
export function milestonesReached(qualified: number, milestones: readonly ReferralMilestone[]) {
  const sorted = [...milestones].sort((a, b) => a.count - b.count);
  return {
    reached: sorted.filter((m) => qualified >= m.count),
    next: sorted.find((m) => m.count > qualified) ?? null,
  };
}

/**
 * Collapses an email to the mailbox it reaches, so "a.b+x@gmail.com" and "ab@gmail.com" count
 * once. Gmail ignores dots and "+tags"; most providers ignore "+tags".
 */
export function referralEmailKey(email: string): string {
  const e = email.trim().toLowerCase();
  const at = e.lastIndexOf('@');
  if (at < 1) return e;
  let local = e.slice(0, at);
  let domain = e.slice(at + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  local = local.split('+')[0]!;
  if (domain === 'gmail.com') local = local.replaceAll('.', '');
  return `${local}@${domain}`;
}

/** "Anil Sharma" → "Anil S." for the leaderboard; titles like "Dr." are kept. */
export function leaderboardName(fullName: string | null | undefined): string {
  const parts = (fullName ?? '')
    .replace(/\[SAMPLE\]\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'A DoctorDM member';
  const title = /^(dr|prof)\.?$/i.test(parts[0]!) ? `${parts.shift()!.replace(/\.?$/, '.')} ` : '';
  const first = parts[0] ?? '';
  const last = parts.length > 1 ? ` ${parts[parts.length - 1]![0]!.toUpperCase()}.` : '';
  return `${title}${first}${last}`.trim() || 'A DoctorDM member';
}
