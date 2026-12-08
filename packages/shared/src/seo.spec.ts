import { describe, expect, it } from 'vitest';
import { profilePath } from './seo';

describe('profile paths', () => {
  it('routes hospitals and everything else', () => {
    expect(profilePath.institution('x', 'HOSPITAL')).toBe('/hospital/x/');
    expect(profilePath.institution('x', 'CLINIC')).toBe('/clinic/x/');
    expect(profilePath.professional('dr-a')).toBe('/professional/dr-a/');
  });
});
