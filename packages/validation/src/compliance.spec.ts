import { describe, expect, it } from 'vitest';
import { findProhibitedClaims } from './ad-claims';
import { publicRequestSchema } from './compliance';
import { institutionDetailsSchema, professionalDetailsSchema } from './schemas';

describe('findProhibitedClaims', () => {
  it.each([
    'Best dermatologist in Bandra',
    'The No.1 clinic in Pune',
    'Leading heart surgeon with 20 years of practice',
    'Guaranteed results in 7 days',
    'Permanent cure for piles',
    'Flat 50% off on implants',
    'Free consultation this week',
    'We offer gender determination',
  ])('flags %s', (text) => expect(findProhibitedClaims(text)).toHaveLength(1));

  it.each([
    'We do our best to see patients on time.',
    'We follow best practices for infection control.',
    'Results cannot be guaranteed and vary by patient.',
    'No guarantee of any outcome is given.',
    'Treats conditions leading to hearing loss.',
    'MBBS, MD (Medicine). Practising in Thane since 2004.',
    null,
  ])('allows %s', (text) => expect(findProhibitedClaims(text)).toEqual([]));

  it('stops owners publishing them on a profile', () => {
    for (const s of [professionalDetailsSchema, institutionDetailsSchema]) {
      expect(s.safeParse({ about: 'The best clinic in town' }).success).toBe(false);
      expect(s.safeParse({ about: 'General practice, open six days a week.' }).success).toBe(true);
    }
  });
});

describe('publicRequestSchema', () => {
  const base = {
    type: 'ERASURE',
    name: 'Asha',
    email: 'A@example.test',
    details: 'Delete my data.',
  };
  it('accepts a request without a listing, and needs both halves of a listing', () => {
    expect(publicRequestSchema.parse(base).email).toBe('a@example.test');
    expect(publicRequestSchema.safeParse({ ...base, slug: 'x' }).success).toBe(false);
    expect(publicRequestSchema.safeParse({ ...base, type: 'OTHER' }).success).toBe(false);
  });
});
