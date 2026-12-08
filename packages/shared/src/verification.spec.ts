import { describe, expect, it } from 'vitest';
import {
  deriveInstitutionLabel,
  deriveProfessionalLabel,
  VerificationLabel,
  VerificationResult,
} from './verification';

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

describe('deriveInstitutionLabel', () => {
  const now = new Date('2026-12-01T00:00:00Z');
  const later = new Date('2027-12-01T00:00:00Z');
  const earlier = new Date('2026-01-01T00:00:00Z');
  const check = (scope: string[], institutionLevel: boolean, expiresAt: Date | null = later) => ({
    result: 'CONFIRMED' as const,
    scope,
    institutionLevel,
    expiresAt,
  });

  it('is unclaimed with no checks', () => {
    expect(
      deriveInstitutionLabel({ claimed: false, claimUnderReview: false, checks: [], now }),
    ).toBe('PROFILE_UNCLAIMED');
  });

  it('shows a claim under review over a location-only check', () => {
    expect(
      deriveInstitutionLabel({
        claimed: false,
        claimUnderReview: true,
        checks: [check(['name', 'address'], false)],
        now,
      }),
    ).toBe('CLAIM_UNDER_REVIEW');
  });

  it('is partially verified from a location check alone', () => {
    expect(
      deriveInstitutionLabel({
        claimed: false,
        claimUnderReview: false,
        checks: [check(['name', 'address'], false)],
        now,
      }),
    ).toBe('PARTIALLY_VERIFIED');
  });

  it('is registration verified only when the establishment registration was checked', () => {
    expect(
      deriveInstitutionLabel({
        claimed: true,
        claimUnderReview: false,
        checks: [check(['establishment_registration', 'institution_name'], true)],
        now,
      }),
    ).toBe('REGISTRATION_VERIFIED');
    expect(
      deriveInstitutionLabel({
        claimed: true,
        claimUnderReview: false,
        checks: [check(['institution_name'], true)],
        now,
      }),
    ).toBe('PARTIALLY_VERIFIED');
  });

  it('expires', () => {
    expect(
      deriveInstitutionLabel({
        claimed: true,
        claimUnderReview: false,
        checks: [check(['establishment_registration'], true, earlier)],
        now,
      }),
    ).toBe('VERIFICATION_EXPIRED');
  });
});
