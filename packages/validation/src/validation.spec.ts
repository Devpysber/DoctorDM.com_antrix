import { describe, expect, it } from 'vitest';
import { normalizeIndianMobile, normalizeRegistrationNumber, slugify } from './normalize';
import {
  directorySearchSchema,
  onlineConsultationSchema,
  professionalClaimSchema,
} from './schemas';

describe('normalisers', () => {
  it('normalises registration numbers for matching', () => {
    expect(normalizeRegistrationNumber(' mmc-2004/12 345 ')).toBe('MMC200412345');
  });

  it('normalises Indian mobiles to E.164', () => {
    expect(normalizeIndianMobile('098200 12345')).toBe('+919820012345');
    expect(normalizeIndianMobile('+91 98200-12345')).toBe('+919820012345');
    expect(normalizeIndianMobile('12345')).toBeNull();
    expect(normalizeIndianMobile('5820012345')).toBeNull();
  });

  it('slugifies names', () => {
    expect(slugify('Dr. Anaïs  Rao, MD')).toBe('dr-anais-rao-md');
  });
});

describe('schemas', () => {
  it('rejects a claim without the declaration', () => {
    const result = professionalClaimSchema.safeParse({
      type: 'PROFESSIONAL',
      professionalId: '0b6a3c9e-5c1f-4a8e-9d55-2f9f3a7e1c01',
      fullName: 'Sample Person',
      categoryId: '0b6a3c9e-5c1f-4a8e-9d55-2f9f3a7e1c02',
      email: 'Sample@Example.com',
      mobile: '9820012345',
      city: 'Mumbai',
      registrationAuthorityId: '0b6a3c9e-5c1f-4a8e-9d55-2f9f3a7e1c03',
      registrationNumber: '12345',
      declarationAccepted: false,
      privacyNoticeAccepted: true,
    });
    expect(result.success).toBe(false);
  });

  it('only offers neutral search orderings', () => {
    expect(directorySearchSchema.safeParse({ sort: 'sponsored' }).success).toBe(false);
    expect(directorySearchSchema.parse({}).sort).toBe('relevance');
  });
});

describe('onlineConsultationSchema', () => {
  it('accepts https booking links and de-duplicates modes', () => {
    expect(
      onlineConsultationSchema.parse({
        modes: ['VIDEO', 'CHAT', 'VIDEO'],
        bookingUrl: ' https://book.example.in/dr-a?x=1 ',
      }),
    ).toEqual({ modes: ['VIDEO', 'CHAT'], bookingUrl: 'https://book.example.in/dr-a?x=1' });
  });

  it('rejects unsafe or non-https links', () => {
    for (const bookingUrl of [
      'http://book.example.in',
      'javascript:alert(1)',
      'https://user:pass@book.example.in',
      'https://localhost/x',
      'https://book.example.in/a b',
    ]) {
      expect(onlineConsultationSchema.safeParse({ modes: ['VIDEO'], bookingUrl }).success).toBe(
        false,
      );
    }
  });

  it('drops the link when no mode is offered', () => {
    expect(
      onlineConsultationSchema.parse({ modes: [], bookingUrl: 'https://book.example.in' }),
    ).toEqual({ modes: [], bookingUrl: null });
  });
});
