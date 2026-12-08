import { describe, expect, it } from 'vitest';
import {
  ClaimStatus,
  canTransitionClaim,
  formatClaimReference,
  CLAIM_REFERENCE_PATTERN,
  CLAIM_TRANSITIONS,
} from './claims';

describe('claim state machine', () => {
  it('allows the happy path from draft to approved', () => {
    const path = [
      ClaimStatus.DRAFT,
      ClaimStatus.SUBMITTED,
      ClaimStatus.PENDING_CONTACT_VERIFICATION,
      ClaimStatus.AWAITING_DOCUMENTS,
      ClaimStatus.UNDER_REVIEW,
      ClaimStatus.APPROVED,
    ];
    for (let i = 0; i < path.length - 1; i++) {
      expect(canTransitionClaim(path[i]!, path[i + 1]!)).toBe(true);
    }
  });

  it('never allows approval without review', () => {
    for (const from of Object.keys(CLAIM_TRANSITIONS) as ClaimStatus[]) {
      if (from === ClaimStatus.UNDER_REVIEW || from === ClaimStatus.SUSPENDED) continue;
      expect(canTransitionClaim(from, ClaimStatus.APPROVED)).toBe(false);
    }
  });

  it('treats rejected and withdrawn as final', () => {
    expect(CLAIM_TRANSITIONS[ClaimStatus.REJECTED]).toHaveLength(0);
    expect(CLAIM_TRANSITIONS[ClaimStatus.WITHDRAWN]).toHaveLength(0);
  });
});

describe('claim reference', () => {
  it('formats DDM-CLM-YYYY-NNNNNN', () => {
    expect(formatClaimReference(2026, 1)).toBe('DDM-CLM-2026-000001');
    expect(CLAIM_REFERENCE_PATTERN.test(formatClaimReference(2026, 123456))).toBe(true);
  });

  it('rejects out-of-range sequences', () => {
    expect(() => formatClaimReference(2026, 0)).toThrow(RangeError);
    expect(() => formatClaimReference(2026, 1_000_000)).toThrow(RangeError);
  });
});
