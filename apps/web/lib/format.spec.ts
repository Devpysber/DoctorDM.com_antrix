import { describe, expect, it } from 'vitest';
import { formatHours, initials, institutionHref, scopeText, splitSampleName } from './format';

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
});
