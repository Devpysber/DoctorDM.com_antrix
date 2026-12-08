import { z } from 'zod';
import { ClaimType } from '@doctordm/shared';
import { normalizeEmail, normalizeIndianMobile } from './normalize';

export const uuidSchema = z.uuid();

export const pinCodeSchema = z.string().regex(/^[1-9]\d{5}$/, 'Enter a 6-digit PIN code');

export const indianMobileSchema = z.string().transform((v, ctx) => {
  const e164 = normalizeIndianMobile(v);
  if (!e164) {
    ctx.addIssue({ code: 'custom', message: 'Enter a valid Indian mobile number' });
    return z.NEVER;
  }
  return e164;
});

export const emailSchema = z.email().max(254).transform(normalizeEmail);

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

/** Public directory search (PRD 9). Ordering is neutral: no paid or sponsored sorts exist. */
export const directorySearchSchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  specialty: z.string().trim().max(80).optional(),
  city: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  sort: z.enum(['relevance', 'distance', 'name']).default('relevance'),
});

/** Professional claim submission (PRD 7.4). Documents are uploaded separately. */
export const professionalClaimSchema = z.object({
  type: z.literal(ClaimType.PROFESSIONAL),
  professionalId: uuidSchema,
  fullName: z.string().trim().min(2).max(200),
  categoryId: uuidSchema,
  email: emailSchema,
  mobile: indianMobileSchema,
  city: z.string().trim().min(2).max(80),
  registrationAuthorityId: uuidSchema,
  registrationNumber: z.string().trim().min(2).max(40),
  declarationAccepted: z.literal(true, { message: 'You must confirm the declaration' }),
  privacyNoticeAccepted: z.literal(true, { message: 'You must accept the privacy notice' }),
});
export type ProfessionalClaimInput = z.infer<typeof professionalClaimSchema>;

/** Institution claim by an authorised representative (PRD 8.4). */
export const institutionClaimSchema = z.object({
  type: z.literal(ClaimType.INSTITUTION),
  institutionId: uuidSchema,
  fullName: z.string().trim().min(2).max(200),
  designation: z.string().trim().min(2).max(120),
  officialEmail: emailSchema,
  mobile: indianMobileSchema,
  registrationDetails: z.string().trim().min(2).max(500),
  declarationOfAuthority: z.literal(true, { message: 'You must confirm your authority' }),
  privacyNoticeAccepted: z.literal(true, { message: 'You must accept the privacy notice' }),
});
export type InstitutionClaimInput = z.infer<typeof institutionClaimSchema>;

/** Allowed upload types for verification documents (PRD 7.8). */
export const CLAIM_DOCUMENT_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'] as const;
export const CLAIM_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

// ── Accounts (PRD 10.2) ─────────────────────────────────────────────────────────────

/** 10+ characters; length matters more than character classes (NIST SP 800-63B). */
export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128, 'Use at most 128 characters');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(200),
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const oneTimeCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit code'),
});

// ── Claims (PRD 7) ───────────────────────────────────────────────────────────────────

/** What the claimant sends to start a professional claim. Category and type come from the record. */
export const startProfessionalClaimSchema = professionalClaimSchema.omit({
  type: true,
  categoryId: true,
});
export type StartProfessionalClaimInput = z.infer<typeof startProfessionalClaimSchema>;

/**
 * A doctor who is not yet listed applies for a new listing (the Practo-style sign-up path).
 * Same contact and registration fields as a claim, plus what a new record needs.
 */
export const newListingApplicationSchema = startProfessionalClaimSchema
  .omit({ professionalId: true })
  .extend({
    categoryId: uuidSchema,
    specialtyId: uuidSchema.optional(),
    /** Qualifications as the professional writes them, e.g. "MBBS, MD (Medicine)". */
    professionalTitle: z.string().trim().min(2).max(120),
  });
export type NewListingApplicationInput = z.infer<typeof newListingApplicationSchema>;

/** Documents every claim needs; a new listing also needs the degree certificate. */
export const CLAIM_REQUIRED_DOCUMENTS = ['REGISTRATION_CERTIFICATE', 'GOVERNMENT_ID'] as const;
export const NEW_LISTING_REQUIRED_DOCUMENTS = [
  ...CLAIM_REQUIRED_DOCUMENTS,
  'DEGREE_CERTIFICATE',
] as const;

export const ClaimDecisionAction = {
  APPROVE: 'APPROVE',
  REJECT: 'REJECT',
  REQUEST_INFORMATION: 'REQUEST_INFORMATION',
  SUSPEND: 'SUSPEND',
} as const;

/** Staff decision on a claim (PRD 7.7). A reason is always required and is logged. */
export const claimDecisionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT', 'REQUEST_INFORMATION', 'SUSPEND']),
    reason: z.string().trim().min(5).max(2000),
    /** Required on APPROVE: the register the reviewer checked, and what matched. */
    verification: z
      .object({
        sourceCode: z.string().trim().min(2).max(40),
        sourceReference: z.string().trim().max(500).optional(),
        scope: z.array(z.enum(['registration_number', 'name', 'authority'])).min(1),
      })
      .optional(),
  })
  .refine((d) => d.action !== 'APPROVE' || d.verification, {
    message: 'Record which register was checked before approving',
    path: ['verification'],
  });
export type ClaimDecisionInput = z.infer<typeof claimDecisionSchema>;

// ── Professional dashboard (PRD part 11) ─────────────────────────────────────

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))
    .nullable();

/** Details the profile owner may change directly: they are not verified fields. */
export const professionalDetailsSchema = z
  .object({
    professionalTitle: optionalText(120).optional(),
    about: optionalText(2000).optional(),
  })
  .refine((d) => d.professionalTitle !== undefined || d.about !== undefined, {
    message: 'Nothing to update',
  });
export type ProfessionalDetailsInput = z.infer<typeof professionalDetailsSchema>;

export const ONLINE_CONSULT_MODES = ['VIDEO', 'PHONE', 'CHAT'] as const;

/**
 * Online consultation, as a fact on the profile (not a DoctorDM service). The professional
 * links their own booking page; DoctorDM never hosts, arranges or charges for consultations.
 */
export const onlineConsultationSchema = z
  .object({
    modes: z.array(z.enum(ONLINE_CONSULT_MODES)).max(3),
    bookingUrl: z
      .string()
      .trim()
      .max(300)
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional()
      .refine(
        // https only, a dotted host, no user:password@ part, no spaces.
        (v) => v == null || /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?([/?#]\S*)?$/i.test(v),
        'Enter a full https:// link to your booking page',
      ),
  })
  .transform((d) => ({
    modes: [...new Set(d.modes)],
    // A link without any mode means nothing, so it is dropped.
    bookingUrl: d.modes.length ? (d.bookingUrl ?? null) : null,
  }));
export type OnlineConsultationInput = z.infer<typeof onlineConsultationSchema>;

const DAY = '(mon|tue|wed|thu|fri|sat|sun)';
/** Consultation hours at one practice location, e.g. { days: "mon-fri", hours: "10:00-14:00" }. */
export const consultationHoursSchema = z.object({
  hours: z
    .array(
      z.object({
        days: z
          .string()
          .trim()
          .toLowerCase()
          .regex(new RegExp(`^${DAY}(-${DAY})?$`), 'Use a day or range, like mon or mon-fri'),
        hours: z
          .string()
          .trim()
          .toLowerCase()
          .regex(
            /^(closed|([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d)$/,
            'Use 24-hour times like 10:00-14:00, or closed',
          ),
      }),
    )
    .max(7),
});
export type ConsultationHoursInput = z.infer<typeof consultationHoursSchema>;

/** Changes to verified or public-trust fields go to staff review (PRD 11.3). */
export const profileChangeRequestSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('NAME'),
    fullName: z.string().trim().min(3).max(150),
    reason: z.string().trim().min(10, 'Explain why the name should change').max(1000),
  }),
  z.object({
    kind: z.literal('QUALIFICATION_ADD'),
    qualificationId: z.uuid(),
    awardingInstitution: z.string().trim().max(200).optional(),
    completionYear: z.coerce.number().int().min(1950).max(new Date().getFullYear()).optional(),
    reason: z.string().trim().max(1000).optional(),
  }),
  z.object({
    kind: z.literal('AFFILIATION_ADD'),
    institutionId: z.uuid(),
    role: z.string().trim().max(120).optional(),
    reason: z.string().trim().max(1000).optional(),
  }),
]);
export type ProfileChangeRequestInput = z.infer<typeof profileChangeRequestSchema>;

/** Staff decision on a profile change request. A note is required when rejecting. */
export const profileChangeDecisionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT']),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((d) => d.action === 'APPROVE' || (d.note && d.note.length >= 5), {
    message: 'Explain why the change is rejected',
    path: ['note'],
  });
export type ProfileChangeDecisionInput = z.infer<typeof profileChangeDecisionSchema>;
