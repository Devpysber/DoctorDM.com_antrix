import { prohibitedClaimMessage } from './ad-claims';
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

/**
 * Version of the Terms of Use and Privacy Policy shown at sign-up. Stored with each consent record
 * (DPDP Act 2023 s.6: consent must be specific and provable). Bump it when either page changes in
 * a way that needs fresh acceptance.
 */
export const LEGAL_NOTICE_VERSION = '2026-12-31';

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(200),
  email: emailSchema,
  password: passwordSchema,
  /** Terms of Use accepted, and the user confirms they are 18 or older (DPDP Act s.9). */
  termsAccepted: z.literal(true, {
    message: 'Accept the Terms of Use and confirm you are 18 or older',
  }),
  /** Consent to the account privacy notice (DPDP Act s.5 and s.6). */
  privacyConsent: z.literal(true, { message: 'You must agree to the privacy notice' }),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Start an email change: the new address gets a code; the current password proves it is the owner. */
export const emailChangeSchema = z.object({
  newEmail: emailSchema,
  password: z.string().min(1).max(128),
});
export type EmailChangeInput = z.infer<typeof emailChangeSchema>;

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

/** What an authorised representative sends to start a clinic or hospital claim (PRD 8.4). */
export const startInstitutionClaimSchema = institutionClaimSchema.omit({ type: true });
export type StartInstitutionClaimInput = z.infer<typeof startInstitutionClaimSchema>;

/** What a reviewer may record as checked, per claim type. */
export const PROFESSIONAL_CLAIM_SCOPES = ['registration_number', 'name', 'authority'] as const;
export const INSTITUTION_CLAIM_SCOPES = [
  'establishment_registration',
  'institution_name',
  'address',
  'representative_authority',
] as const;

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

/** Kinds of establishment a clinic or hospital can register as. */
export const INSTITUTION_TYPES = [
  'CLINIC',
  'HOSPITAL',
  'DIAGNOSTIC_CENTRE',
  'DENTAL_CLINIC',
  'PHYSIOTHERAPY_CENTRE',
  'HEALTHCARE_CENTRE',
  'OTHER',
] as const;

/**
 * The legal registration an applicant gives for a new clinic or hospital listing. In India a
 * clinical establishment registers under the Clinical Establishments (Registration and
 * Regulation) Act 2010 or the state's own act (for example a nursing home or private medical
 * establishment act). The ABDM Health Facility Registry ID is accepted as an extra identifier.
 */
export const INSTITUTION_REGISTRATION_SCHEMES = [
  'CLINICAL_ESTABLISHMENT_REGISTRATION',
  'HFR_ID',
] as const;

/**
 * A clinic, hospital or centre that is not on DoctorDM yet applies for a listing (PRD 8.4).
 * The representative's details are the same as a claim; the rest describes the new record.
 */
export const newInstitutionListingSchema = startInstitutionClaimSchema
  .omit({ institutionId: true, registrationDetails: true })
  .extend({
    name: z.string().trim().min(3).max(160),
    type: z.enum(INSTITUTION_TYPES),
    addressLine: z.string().trim().min(5).max(200),
    stateId: uuidSchema,
    city: z.string().trim().min(2).max(80),
    postalCode: pinCodeSchema,
    /** Patients' contact number for the listing. Shown only to signed-in visitors. */
    publicPhone: z
      .string()
      .transform((v, ctx) => {
        const mobile = normalizeIndianMobile(v);
        if (mobile) return mobile;
        const digits = v.replace(/\D/g, '');
        // Landline with STD code, e.g. 020 2612 3456.
        if (/^0[1-9]\d{8,10}$/.test(digits)) return digits;
        ctx.addIssue({ code: 'custom', message: 'Enter a valid mobile or landline number' });
        return z.NEVER;
      })
      .optional(),
    website: z
      .url({ protocol: /^https?$/, message: 'Enter a full web address, like https://…' })
      .max(200)
      .optional(),
    registrationScheme: z.enum(INSTITUTION_REGISTRATION_SCHEMES),
    registrationNumber: z.string().trim().min(3).max(60),
    /** Who issued it, e.g. "District Registering Authority, Pune" or "State Health Department". */
    registrationAuthority: z.string().trim().min(3).max(200),
    /** Set after the applicant has seen similar listings and confirmed theirs is not one of them. */
    confirmNotListed: z.boolean().optional(),
  });
export type NewInstitutionListingInput = z.infer<typeof newInstitutionListingSchema>;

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
        scope: z.array(z.enum([...PROFESSIONAL_CLAIM_SCOPES, ...INSTITUTION_CLAIM_SCOPES])).min(1),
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

/** Free text owners publish without staff review: advertising claims are refused (ad-claims.ts). */
const factualText = (max: number) =>
  optionalText(max).superRefine((v, ctx) => {
    const message = prohibitedClaimMessage(v);
    if (message) ctx.addIssue({ code: 'custom', message });
  });

/** Details the profile owner may change directly: they are not verified fields. */
export const professionalDetailsSchema = z
  .object({
    professionalTitle: factualText(120).optional(),
    about: factualText(2000).optional(),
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

// ── Institution dashboard (PRD 8.5 and part 12) ──────────────────────────────

const HOURS_ROWS = consultationHoursSchema.shape.hours;

/** Institution details that are not verified: applied at once and logged. */
export const institutionDetailsSchema = z
  .object({
    about: factualText(2000).optional(),
    website: z
      .union([
        z.literal(''),
        z
          .url({ protocol: /^https?$/, message: 'Enter a full web address, like https://…' })
          .max(300),
      ])
      .transform((v) => (v === '' ? null : v))
      .nullable()
      .optional(),
  })
  .refine((d) => d.about !== undefined || d.website !== undefined, {
    message: 'Nothing to update',
  });
export type InstitutionDetailsInput = z.infer<typeof institutionDetailsSchema>;

/** Landline or mobile: digits, spaces, hyphens and an optional leading +. */
const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9 -]{5,18}[0-9]$/, 'Enter a phone number with area code, like 022 2345 6789')
  .transform((v) => v.replace(/[ -]/g, ''));

/** Official contact details for one branch (PRD 8.5 "Manage official contact information"). */
export const branchContactSchema = z.object({
  phone: z
    .union([z.literal(''), phoneSchema])
    .transform((v) => v || null)
    .nullable(),
  email: z
    .union([z.literal(''), emailSchema])
    .transform((v) => v || null)
    .nullable(),
});
export type BranchContactInput = z.infer<typeof branchContactSchema>;

/** Opening hours for one branch: either open round the clock, or day rows like consultation hours. */
export const operatingHoursSchema = z.object({
  open24x7: z.boolean().default(false),
  hours: HOURS_ROWS.default([]),
});
export type OperatingHoursInput = z.infer<typeof operatingHoursSchema>;

/** The departments and facilities a clinic lists, chosen from reference lists. Factual only. */
export const institutionServicesSchema = z.object({
  departmentIds: z.array(z.uuid()).max(60),
  facilityIds: z.array(z.uuid()).max(60),
});
export type InstitutionServicesInput = z.infer<typeof institutionServicesSchema>;

/** Changes to an institution's identity go to staff review first. */
export const institutionChangeRequestSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('NAME'),
    name: z.string().trim().min(3).max(200),
    reason: z.string().trim().min(10, 'Explain why the name should change').max(1000),
  }),
  z.object({
    kind: z.literal('IDENTIFIER_ADD'),
    scheme: z.enum(['HFR_ID', 'CLINICAL_ESTABLISHMENT_REGISTRATION', 'NABH', 'NABL', 'OTHER']),
    value: z.string().trim().min(3).max(60),
    issuedBy: z.string().trim().max(200).optional(),
    reason: z.string().trim().max(1000).optional(),
  }),
  z.object({
    kind: z.literal('ADDRESS'),
    branchId: z.uuid(),
    line1: z.string().trim().min(5).max(200),
    line2: z.string().trim().max(200).optional(),
    postalCode: pinCodeSchema,
    reason: z.string().trim().max(1000).optional(),
  }),
]);
export type InstitutionChangeRequestInput = z.infer<typeof institutionChangeRequestSchema>;

/** A clinic says a doctor practises there. The doctor (or staff) must confirm before it is public. */
export const institutionAffiliationProposalSchema = z.object({
  professionalId: z.uuid(),
  branchId: z.uuid().optional(),
  departmentId: z.uuid().optional(),
  role: z.string().trim().max(120).optional(),
});
export type InstitutionAffiliationProposalInput = z.infer<
  typeof institutionAffiliationProposalSchema
>;

// ── Plans and enquiries (PRD 14) ──────────────────────────────────────────────

const optionalNote = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);

/** "Request upgrade" from a dashboard. Staff call back; nothing is charged here. */
export const upgradeRequestSchema = z.object({
  contactPhone: z
    .union([z.literal(''), indianMobileSchema])
    .optional()
    .transform((v) => v || undefined),
  message: optionalNote(500),
});
export type UpgradeRequestInput = z.infer<typeof upgradeRequestSchema>;

export const upgradeDecisionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT']),
    note: z.string().trim().max(1000).optional(),
    /** End date for the subscription (ISO date). Open-ended when left out. */
    endsAt: z.iso.date().optional(),
  })
  .refine((d) => d.action === 'APPROVE' || (d.note && d.note.length >= 5), {
    message: 'Explain why the request is rejected',
    path: ['note'],
  });
export type UpgradeDecisionInput = z.infer<typeof upgradeDecisionSchema>;

/** Public enquiry form on a Pro profile. Short by design: no clinical histories (CLAUDE.md rule 6). */
export const enquirySchema = z.object({
  subjectType: z.enum(['professional', 'institution']),
  slug: z.string().trim().min(1).max(200),
  name: z.string().trim().min(2, 'Enter your name').max(120),
  email: emailSchema,
  phone: z
    .union([z.literal(''), indianMobileSchema])
    .optional()
    .transform((v) => v || undefined),
  message: z
    .string()
    .trim()
    .min(10, 'Write at least 10 characters')
    .max(1000, 'Keep it under 1000 characters'),
  consent: z.literal(true, { error: 'Please confirm to send your enquiry' }),
  /** Honeypot: real visitors never see or fill this field. */
  website: z.string().max(200).optional(),
});
export type EnquiryInput = z.infer<typeof enquirySchema>;

export const enquiryDecisionSchema = z
  .object({
    action: z.enum(['DELIVER', 'DECLINE']),
    reason: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.action === 'DELIVER' || (d.reason && d.reason.length >= 3), {
    message: 'Say why the enquiry is declined',
    path: ['reason'],
  });
export type EnquiryDecisionInput = z.infer<typeof enquiryDecisionSchema>;

// ── Patient callback leads ("Book / Get callback") ───────────────────────────

/** Step 1: send a one-time SMS code to the patient's mobile. */
export const leadOtpSchema = z.object({ phone: indianMobileSchema });
export type LeadOtpInput = z.infer<typeof leadOtpSchema>;

/** Step 2: the code plus the request. Short by design: no clinical histories (CLAUDE.md rule 6). */
export const leadSchema = z.object({
  subjectType: z.enum(['professional', 'institution']),
  slug: z.string().trim().min(1).max(200),
  name: z.string().trim().min(2, 'Enter your name').max(120),
  phone: indianMobileSchema,
  need: z
    .string()
    .trim()
    .max(300, 'Keep it under 300 characters')
    .optional()
    .transform((v) => v || undefined),
  /** Required only when SMS verification is on (LEAD_PHONE_VERIFICATION=sms). */
  code: z
    .union([
      z.literal(''),
      z
        .string()
        .trim()
        .regex(/^\d{6}$/, 'Enter the 6-digit code'),
    ])
    .optional()
    .transform((v) => v || undefined),
  consent: z.literal(true, { error: 'Please confirm to request a callback' }),
  /** Honeypot: real visitors never see or fill this field. */
  website: z.string().max(200).optional(),
});
export type LeadInput = z.infer<typeof leadSchema>;
