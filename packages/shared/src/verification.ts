/** Public verification labels (PRD 6.4). Derived from verification records, never set by hand. */
export const VerificationLabel = {
  PROFILE_UNCLAIMED: 'PROFILE_UNCLAIMED',
  INFORMATION_SUBMITTED: 'INFORMATION_SUBMITTED',
  CLAIM_UNDER_REVIEW: 'CLAIM_UNDER_REVIEW',
  REGISTRATION_VERIFIED: 'REGISTRATION_VERIFIED',
  PARTIALLY_VERIFIED: 'PARTIALLY_VERIFIED',
  VERIFICATION_EXPIRED: 'VERIFICATION_EXPIRED',
  VERIFICATION_NOT_COMPLETED: 'VERIFICATION_NOT_COMPLETED',
} as const;
export type VerificationLabel = (typeof VerificationLabel)[keyof typeof VerificationLabel];

export const VERIFICATION_LABEL_TEXT: Readonly<Record<VerificationLabel, string>> = {
  PROFILE_UNCLAIMED: 'Profile Unclaimed',
  INFORMATION_SUBMITTED: 'Information Submitted',
  CLAIM_UNDER_REVIEW: 'Claim Under Review',
  REGISTRATION_VERIFIED: 'Registration Verified',
  PARTIALLY_VERIFIED: 'Partially Verified',
  VERIFICATION_EXPIRED: 'Verification Expired',
  VERIFICATION_NOT_COMPLETED: 'Verification Not Completed',
};

/** Statement shown with every verified indicator (PRD 6.4). */
export const VERIFICATION_DISCLAIMER =
  'Verification confirms only the information listed. It is not an endorsement of clinical competence, outcomes or treatment quality.';

export const VerificationResult = {
  CONFIRMED: 'CONFIRMED',
  NOT_FOUND: 'NOT_FOUND',
  MISMATCH: 'MISMATCH',
  INCONCLUSIVE: 'INCONCLUSIVE',
} as const;
export type VerificationResult = (typeof VerificationResult)[keyof typeof VerificationResult];

export interface RegistrationCheckSummary {
  result: VerificationResult;
  expiresAt: Date | null;
}

/**
 * Derive a professional's public label from the state of their claim and
 * registration checks. Pure function so it can be tested and reused.
 */
export function deriveProfessionalLabel(input: {
  claimed: boolean;
  claimUnderReview: boolean;
  registrationChecks: RegistrationCheckSummary[];
  hasUnverifiedSubmittedInfo: boolean;
  now?: Date;
}): VerificationLabel {
  const now = input.now ?? new Date();
  const confirmed = input.registrationChecks.filter(
    (c) => c.result === VerificationResult.CONFIRMED,
  );
  const current = confirmed.filter((c) => c.expiresAt === null || c.expiresAt > now);

  if (current.length > 0) {
    return input.hasUnverifiedSubmittedInfo
      ? VerificationLabel.PARTIALLY_VERIFIED
      : VerificationLabel.REGISTRATION_VERIFIED;
  }
  if (confirmed.length > 0) return VerificationLabel.VERIFICATION_EXPIRED;
  if (input.claimUnderReview) return VerificationLabel.CLAIM_UNDER_REVIEW;
  if (input.claimed) return VerificationLabel.VERIFICATION_NOT_COMPLETED;
  if (input.hasUnverifiedSubmittedInfo) return VerificationLabel.INFORMATION_SUBMITTED;
  return VerificationLabel.PROFILE_UNCLAIMED;
}
