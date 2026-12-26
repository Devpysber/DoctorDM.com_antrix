import { describe, expect, it } from 'vitest';
import {
  directionsHref,
  formatHours,
  initials,
  institutionHref,
  scopeText,
  splitSampleName,
  yearsSinceFirstQualification,
  publicAddressLine,
} from './format';

describe('format helpers', () => {
  it('splits the sample prefix so it can be shown as a tag', () => {
    expect(splitSampleName('[SAMPLE] Dr. Asha Example')).toEqual({
      name: 'Dr. Asha Example',
      isSample: true,
    });
    expect(splitSampleName('City Hospital')).toEqual({ name: 'City Hospital', isSample: false });
  });

  it('builds initials without the Dr. title', () => {
    expect(initials('[SAMPLE] Dr. Asha Example')).toBe('AE');
  });

  it('routes hospitals to /hospital/ and other institutions to /clinic/ (PRD 4.4)', () => {
    expect(institutionHref('HOSPITAL', 'x')).toBe('/hospital/x/');
    expect(institutionHref('DIAGNOSTIC_CENTRE', 'y')).toBe('/clinic/y/');
  });

  it('describes what was checked in plain words', () => {
    expect(scopeText(['registration_number', 'authority'])).toEqual([
      'registration number',
      'registering council',
    ]);
  });

  it('formats stored hours', () => {
    expect(formatHours({ open24x7: true })).toEqual(['Open 24 hours, 7 days']);
    expect(formatHours({ 'mon-sat': '09:00-20:00', sun: 'closed' })).toEqual([
      'Mon–Sat: 09:00–20:00',
      'Sun: Closed',
    ]);
    expect(formatHours({ sat: '10:00-13:00', 'mon-fri': '10:00-14:00' })).toEqual([
      'Mon–Fri: 10:00–14:00',
      'Sat: 10:00–13:00',
    ]);
    expect(formatHours(null)).toEqual([]);
  });

  it('counts years since the earliest qualification, not the latest', () => {
    const quals = [
      { completionYear: 2018, qualification: { abbreviation: 'MDS' } },
      { completionYear: 2014, qualification: { abbreviation: 'BDS' } },
    ];
    expect(yearsSinceFirstQualification(quals, new Date('2026-06-01'))).toEqual({
      years: 12,
      abbreviation: 'BDS',
    });
    expect(yearsSinceFirstQualification([], new Date('2026-06-01'))).toBeNull();
  });

  it('builds a maps link without the sample prefix', () => {
    expect(directionsHref(['[SAMPLE] 3 Example Street', null, 'Bengaluru'])).toBe(
      'https://www.google.com/maps/search/?api=1&query=3%20Example%20Street%2C%20Bengaluru',
    );
  });
});

describe('publicAddressLine', () => {
  it('removes phone numbers and emails and keeps the address', () => {
    expect(
      publicAddressLine('3rd Floor, Mobile +91 9000000001 Email : a.b@example.co, Bandra West'),
    ).toBe('3rd Floor, Bandra West');
    expect(publicAddressLine('Shop 4, 90000 00001, Juhu')).toBe('Shop 4, Juhu');
    expect(publicAddressLine('402/403, 4-8-138, New Link Rd 400053')).toBe(
      '402/403, 4-8-138, New Link Rd 400053',
    );
  });
});
