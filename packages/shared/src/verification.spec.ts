import { describe, expect, it } from 'vitest';
import { deriveProfessionalLabel, VerificationLabel, VerificationResult } from './verification';

const now = new Date('2026-12-08T00:00:00Z');
const base = {
  claimed: false,
  claimUnderReview: false,
  registrationChecks: [],
  hasUnverifiedSubmittedInfo: false,
  now,
};

describe('deriveProfessionalLabel', () => {
  it('defaults to unclaimed', () => {
    expect(deriveProfessionalLabel(base)).toBe(VerificationLabel.PROFILE_UNCLAIMED);
  });

  it('shows registration verified for a current confirmed check', () => {
    const label = deriveProfessionalLabel({
      ...base,
      registrationChecks: [
        { result: VerificationResult.CONFIRMED, expiresAt: new Date('2027-12-01') },
      ],
    });
    expect(label).toBe(VerificationLabel.REGISTRATION_VERIFIED);
  });

  it('shows partially verified when other submitted info is unchecked', () => {
    const label = deriveProfessionalLabel({
      ...base,
      hasUnverifiedSubmittedInfo: true,
      registrationChecks: [{ result: VerificationResult.CONFIRMED, expiresAt: null }],
    });
    expect(label).toBe(VerificationLabel.PARTIALLY_VERIFIED);
  });

  it('shows expired when the only confirmed check has lapsed', () => {
    const label = deriveProfessionalLabel({
      ...base,
      registrationChecks: [
        { result: VerificationResult.CONFIRMED, expiresAt: new Date('2026-01-01') },
      ],
    });
    expect(label).toBe(VerificationLabel.VERIFICATION_EXPIRED);
  });

  it('ignores mismatched checks', () => {
    const label = deriveProfessionalLabel({
      ...base,
      claimUnderReview: true,
      registrationChecks: [{ result: VerificationResult.MISMATCH, expiresAt: null }],
    });
    expect(label).toBe(VerificationLabel.CLAIM_UNDER_REVIEW);
  });
});
