import { z } from 'zod';
import { emailSchema, indianMobileSchema } from './schemas';

// ── "Report or request" form (/report/) ──────────────────────────────────────

export const REQUEST_TYPES = [
  'LISTING_CORRECTION',
  'LISTING_REMOVAL',
  'CONTENT_COMPLAINT',
  'ACCESS',
  'CORRECTION',
  'ERASURE',
  'WITHDRAW_CONSENT',
  'GRIEVANCE',
] as const;
export type RequestType = (typeof REQUEST_TYPES)[number];

/**
 * Hours staff have to answer. IT Rules 2021 rule 3(2)(a) as amended from 20 February 2026: seven
 * days for a grievance, 36 hours for most requests to remove unlawful content. The DPDP Rules
 * allow up to 90 days for rights requests; DoctorDM uses seven days for all of them.
 */
export const REQUEST_DUE_HOURS: Record<RequestType, number> = {
  LISTING_CORRECTION: 7 * 24,
  LISTING_REMOVAL: 7 * 24,
  CONTENT_COMPLAINT: 36,
  ACCESS: 7 * 24,
  CORRECTION: 7 * 24,
  ERASURE: 7 * 24,
  WITHDRAW_CONSENT: 7 * 24,
  GRIEVANCE: 7 * 24,
};

export const publicRequestSchema = z
  .object({
    type: z.enum(REQUEST_TYPES, { error: 'Choose what this is about' }),
    subjectType: z.enum(['professional', 'institution']).optional(),
    slug: z.string().trim().min(1).max(200).optional(),
    name: z.string().trim().min(2, 'Enter your name').max(120),
    email: emailSchema,
    phone: z
      .union([z.literal(''), indianMobileSchema])
      .optional()
      .transform((v) => v || undefined),
    details: z
      .string()
      .trim()
      .min(10, 'Write at least 10 characters')
      .max(2000, 'Keep it under 2000 characters'),
    /** Honeypot: real visitors never see or fill this field. */
    website: z.string().max(200).optional(),
  })
  .refine((d) => Boolean(d.subjectType) === Boolean(d.slug), {
    message: 'Unknown listing',
    path: ['slug'],
  });
export type PublicRequestInput = z.infer<typeof publicRequestSchema>;

/** Take the listing a request is about off the site, or put it back. */
export const requestVisibilitySchema = z.object({ hidden: z.boolean() });

export const requestDecisionSchema = z.object({
  action: z.enum(['DONE', 'DECLINE']),
  /** Emailed to the requester, so it is always required. */
  note: z.string().trim().min(3, 'Write the answer to send').max(1000),
});
export type RequestDecisionInput = z.infer<typeof requestDecisionSchema>;
