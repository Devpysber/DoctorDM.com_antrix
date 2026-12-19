import {
  DEFAULT_REFERRAL_SETTINGS,
  INVITE_TARGETS,
  REFERRAL_CODE_RE,
  SHARE_CHANNELS,
} from '@doctordm/shared';
import { z } from 'zod';

/** Refer-a-friend settings (admin "Referrals" page), stored in system_settings. */
const message = z
  .string()
  .trim()
  .min(20)
  .max(600)
  .refine((v) => v.includes('{link}'), 'Keep {link} in the message, where the invite link goes');

export const referralSettingsSchema = z.object({
  enabled: z.boolean().default(DEFAULT_REFERRAL_SETTINGS.enabled),
  professionalMilestones: z
    .array(
      z.object({
        count: z.number().int().min(1).max(1000),
        proMonths: z.number().int().min(0).max(24),
      }),
    )
    .max(10)
    .refine(
      (m) => new Set(m.map((x) => x.count)).size === m.length,
      'Each milestone needs a different count',
    )
    .default(DEFAULT_REFERRAL_SETTINGS.professionalMilestones),
  patientPointsPerReferral: z
    .number()
    .int()
    .min(0)
    .max(10_000)
    .default(DEFAULT_REFERRAL_SETTINGS.patientPointsPerReferral),
  tiers: z
    .array(
      z.object({
        count: z.number().int().min(1).max(1000),
        name: z.string().trim().min(2).max(30),
      }),
    )
    .min(1)
    .max(8)
    .refine(
      (t) => new Set(t.map((x) => x.count)).size === t.length,
      'Each tier needs a different count',
    )
    .default(DEFAULT_REFERRAL_SETTINGS.tiers),
  leaderboardEnabled: z.boolean().default(DEFAULT_REFERRAL_SETTINGS.leaderboardEnabled),
  autoGrantRewards: z.boolean().default(DEFAULT_REFERRAL_SETTINGS.autoGrantRewards),
  maxQualifiedPerDay: z
    .number()
    .int()
    .min(1)
    .max(500)
    .default(DEFAULT_REFERRAL_SETTINGS.maxQualifiedPerDay),
  maxSignupsPerIpPerDay: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(DEFAULT_REFERRAL_SETTINGS.maxSignupsPerIpPerDay),
  messages: z
    .object({ doctor: message, clinic: message, patient: message })
    .default(DEFAULT_REFERRAL_SETTINGS.messages),
});
export type ReferralSettings = z.output<typeof referralSettingsSchema>;

/** Stored settings → effective settings. Bad or missing values fall back to the defaults. */
export function parseReferralSettings(raw: unknown): ReferralSettings {
  const r = referralSettingsSchema.safeParse(raw ?? {});
  return r.success ? r.data : referralSettingsSchema.parse({});
}

export const referralCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(REFERRAL_CODE_RE, 'Not a valid invite code');

/** An invite-link visit (counted per day and channel; no personal data). */
export const referralClickSchema = z.object({
  code: referralCodeSchema,
  channel: z.enum(SHARE_CHANNELS).catch('other'),
  to: z.enum(INVITE_TARGETS).optional(),
});
export type ReferralClickInput = z.infer<typeof referralClickSchema>;

/** The referrer tapped a share button: counted for their stats and the CRM. */
export const referralShareSchema = z.object({
  channel: z.enum(SHARE_CHANNELS),
  to: z.enum(INVITE_TARGETS),
});
export type ReferralShareInput = z.infer<typeof referralShareSchema>;

export const referralPrefsSchema = z.object({ leaderboardOptOut: z.boolean() });

export const referralDecisionSchema = z
  .object({
    action: z.enum(['QUALIFY', 'REJECT']),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.action !== 'REJECT' || (v.note && v.note.length >= 3), {
    message: 'Say why this referral is rejected',
    path: ['note'],
  });
export type ReferralDecisionInput = z.infer<typeof referralDecisionSchema>;

export const referralRewardDecisionSchema = z
  .object({
    action: z.enum(['GRANT', 'REVOKE']),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((v) => v.action !== 'REVOKE' || (v.note && v.note.length >= 3), {
    message: 'Say why this reward is revoked',
    path: ['note'],
  });
export type ReferralRewardDecisionInput = z.infer<typeof referralRewardDecisionSchema>;

export const referralListQuerySchema = z.object({
  status: z.enum(['SIGNED_UP', 'QUALIFIED', 'HELD', 'REJECTED', 'ALL']).default('ALL'),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
export type ReferralListQuery = z.infer<typeof referralListQuerySchema>;

export const rewardListQuerySchema = z.object({
  status: z.enum(['PENDING', 'GRANTED', 'REVOKED', 'ALL']).default('PENDING'),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
export type RewardListQuery = z.infer<typeof rewardListQuerySchema>;
