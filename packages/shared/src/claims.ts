/**
 * Claim lifecycle (PRD 7.5). The allowed transitions are the single source of
 * truth for both the API state machine and the UI.
 */
export const ClaimStatus = {
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  PENDING_CONTACT_VERIFICATION: 'PENDING_CONTACT_VERIFICATION',
  AWAITING_DOCUMENTS: 'AWAITING_DOCUMENTS',
  UNDER_REVIEW: 'UNDER_REVIEW',
  ADDITIONAL_INFORMATION_REQUIRED: 'ADDITIONAL_INFORMATION_REQUIRED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  WITHDRAWN: 'WITHDRAWN',
  SUSPENDED: 'SUSPENDED',
} as const;
export type ClaimStatus = (typeof ClaimStatus)[keyof typeof ClaimStatus];

const S = ClaimStatus;

export const CLAIM_TRANSITIONS: Readonly<Record<ClaimStatus, readonly ClaimStatus[]>> = {
  [S.DRAFT]: [S.SUBMITTED, S.WITHDRAWN],
  [S.SUBMITTED]: [S.PENDING_CONTACT_VERIFICATION, S.WITHDRAWN],
  [S.PENDING_CONTACT_VERIFICATION]: [S.AWAITING_DOCUMENTS, S.WITHDRAWN],
  [S.AWAITING_DOCUMENTS]: [S.UNDER_REVIEW, S.WITHDRAWN],
  [S.UNDER_REVIEW]: [S.ADDITIONAL_INFORMATION_REQUIRED, S.APPROVED, S.REJECTED],
  [S.ADDITIONAL_INFORMATION_REQUIRED]: [S.UNDER_REVIEW, S.WITHDRAWN, S.REJECTED],
  [S.APPROVED]: [S.SUSPENDED],
  [S.SUSPENDED]: [S.APPROVED, S.REJECTED],
  [S.REJECTED]: [],
  [S.WITHDRAWN]: [],
};

export function canTransitionClaim(from: ClaimStatus, to: ClaimStatus): boolean {
  return CLAIM_TRANSITIONS[from].includes(to);
}

export const ClaimType = { PROFESSIONAL: 'PROFESSIONAL', INSTITUTION: 'INSTITUTION' } as const;
export type ClaimType = (typeof ClaimType)[keyof typeof ClaimType];

/** Claim reference, e.g. DDM-CLM-2026-000001 (PRD 7.6). Generated server-side only. */
export function formatClaimReference(year: number, sequence: number): string {
  if (!Number.isInteger(year) || year < 2000 || year > 9999) throw new RangeError('Invalid year');
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999_999) {
    throw new RangeError('Claim sequence out of range');
  }
  return `DDM-CLM-${year}-${String(sequence).padStart(6, '0')}`;
}

export const CLAIM_REFERENCE_PATTERN = /^DDM-CLM-\d{4}-\d{6}$/;
