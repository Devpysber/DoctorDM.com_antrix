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
