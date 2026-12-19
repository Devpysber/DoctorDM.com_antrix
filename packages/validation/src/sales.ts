import { z } from 'zod';
import { emailSchema, indianMobileSchema, passwordSchema } from './schemas';

// ── Site-wide WhatsApp button ───────────────────────────────────────────────────

/** The patient's details before WhatsApp opens. Short by design: no clinical histories. */
export const whatsappLeadSchema = z.object({
  /** The listing the visitor was looking at, if any. */
  subjectType: z.enum(['professional', 'institution']).optional(),
  slug: z.string().trim().min(1).max(200).optional(),
  name: z.string().trim().min(2, 'Enter your name').max(120),
  phone: indianMobileSchema,
  email: z
    .union([z.literal(''), emailSchema])
    .optional()
    .transform((v) => v || undefined),
  need: z
    .string()
    .trim()
    .max(300, 'Keep it under 300 characters')
    .optional()
    .transform((v) => v || undefined),
  /** Path of the page the button was pressed on (no query string). */
  pagePath: z
    .string()
    .max(300)
    .regex(/^\/[^?#\s]*$/)
    .optional(),
  consent: z.literal(true, { error: 'Please confirm to continue to WhatsApp' }),
  /** Honeypot: real visitors never see or fill this field. */
  website: z.string().max(200).optional(),
});
export type WhatsAppLeadInput = z.infer<typeof whatsappLeadSchema>;

// ── First-party traffic beacon ─────────────────────────────────────────────────

export const trackSchema = z.object({
  path: z
    .string()
    .max(300)
    .regex(/^\/[^?#\s]*$/),
  event: z.enum(['view', 'whatsapp_open']).default('view'),
});
export type TrackInput = z.infer<typeof trackSchema>;

// ── Sales settings (system_settings: SALES_SETTINGS_KEY) ────────────────────────

/** WhatsApp number in international format, digits only (e.g. 919812345678). */
export const whatsappNumberSchema = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s()+-]/g, ''))
  .pipe(
    z.string().regex(/^(\d{10,15})?$/, 'Enter the number with country code, like 91 98123 45678'),
  )
  .transform((v) => (/^[6-9]\d{9}$/.test(v) ? `91${v}` : v));

export const salesSettingsSchema = z.object({
  /** The DoctorDM WhatsApp number patients chat with. Empty hides the button. */
  whatsappNumber: whatsappNumberSchema.default(''),
  /** Email the listing a claim invitation when patients enquire about an unclaimed listing. */
  claimInviteSequence: z.boolean().default(false),
  /** Monthly "what DoctorDM achieved for you" results email to claimed listings. */
  monthlyResultsSequence: z.boolean().default(false),
  /** Morning email to each salesperson with their next calls and follow-ups due. */
  dailyDigest: z.boolean().default(true),
  /** At most this many automated emails to listings per day, across all sequences. */
  dailyEmailCap: z.coerce.number().int().min(0).max(1000).default(50),
});
export type SalesSettings = z.infer<typeof salesSettingsSchema>;
export const DEFAULT_SALES_SETTINGS: SalesSettings = salesSettingsSchema.parse({});

/** Stored values may predate a field or be malformed: fall back field by field. */
export function parseSalesSettings(value: unknown): SalesSettings {
  const obj = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(salesSettingsSchema.shape)) {
    const field = salesSettingsSchema.shape[key as keyof SalesSettings];
    const r = field.safeParse(obj[key]);
    out[key] = r.success ? r.data : DEFAULT_SALES_SETTINGS[key as keyof SalesSettings];
  }
  return out as SalesSettings;
}

// ── CRM ─────────────────────────────────────────────────────────────────────────

export const SALES_STAGES = [
  'NEW',
  'CONTACTED',
  'INTERESTED',
  'CONVERTED',
  'LOST',
  'DO_NOT_CONTACT',
] as const;
export const CALL_OUTCOMES = [
  'CONNECTED',
  'NO_ANSWER',
  'BUSY',
  'SWITCHED_OFF',
  'WRONG_NUMBER',
  'CALL_BACK_LATER',
  'INTERESTED',
  'NOT_INTERESTED',
] as const;

export const prospectQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  cityId: z.uuid().optional(),
  stage: z.enum(SALES_STAGES).optional(),
  /** mine: owned by me; open: in my cities and owned by nobody; due: follow-up due; all. */
  view: z.enum(['mine', 'open', 'due', 'never_called', 'all']).default('all'),
  kind: z.enum(['institution', 'professional']).optional(),
  page: z.coerce.number().int().min(1).max(2000).default(1),
});
export type ProspectQuery = z.infer<typeof prospectQuerySchema>;

/** Log a call, WhatsApp, email, meeting or note, with optional stage and follow-up changes. */
export const salesActivitySchema = z
  .object({
    type: z.enum(['CALL', 'WHATSAPP', 'EMAIL', 'MEETING', 'NOTE']),
    outcome: z.enum(CALL_OUTCOMES).optional(),
    note: z
      .string()
      .trim()
      .max(2000, 'Keep notes under 2000 characters')
      .optional()
      .transform((v) => v || undefined),
    stage: z.enum(SALES_STAGES).optional(),
    /** ISO date-time; null clears the follow-up. */
    nextFollowUpAt: z.iso.datetime({ offset: true }).nullable().optional(),
  })
  .refine((d) => d.type !== 'CALL' || d.outcome, {
    message: 'Choose how the call went',
    path: ['outcome'],
  })
  .refine((d) => d.type !== 'NOTE' || d.note, { message: 'Write a note', path: ['note'] });
export type SalesActivityInput = z.infer<typeof salesActivitySchema>;

export const prospectAssignSchema = z.object({ ownerId: z.uuid().nullable() });

export const salesMemberSchema = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2).max(200),
  role: z.enum(['SALES_EXECUTIVE', 'SALES_MANAGER']).default('SALES_EXECUTIVE'),
});
export type SalesMemberInput = z.infer<typeof salesMemberSchema>;

export const salesTerritorySchema = z.object({
  cityIds: z.array(z.uuid()).max(200),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password').max(128),
  newPassword: passwordSchema,
});
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/** Public "stop emailing me" form (/unsubscribe/). Linked from DoctorDM's outreach emails. */
export const emailOptOutSchema = z.object({
  email: z.string().trim().pipe(emailSchema),
  /** Honeypot: hidden from people, filled by bots. */
  website: z.string().max(200).optional(),
});
export type EmailOptOutInput = z.infer<typeof emailOptOutSchema>;
