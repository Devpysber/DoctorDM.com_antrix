import { describe, expect, it } from 'vitest';
import { onboardingPercent, onboardingSteps } from './onboarding-checklist';

const empty = {
  professionalTitle: null,
  about: null,
  registrations: [],
  qualifications: [],
  affiliations: [],
};

describe('onboarding steps', () => {
  it('counts only the account step for a bare profile', () => {
    const steps = onboardingSteps(empty);
    expect(steps.filter((s) => s.done).map((s) => s.href)).toEqual(['#overview']);
    expect(onboardingPercent(steps)).toBe(14);
  });

  it('needs hours at every practice location', () => {
    const steps = onboardingSteps({
      ...empty,
      affiliations: [{ consultationHours: { 'Mon-Fri': '9-5' } }, { consultationHours: null }],
    });
    expect(steps.find((s) => s.label.startsWith('Add consultation hours'))?.done).toBe(false);
    expect(steps.find((s) => s.label.startsWith('Add the hospital'))?.done).toBe(true);
  });

  it('is complete when every step is done', () => {
    const steps = onboardingSteps({
      professionalTitle: 'Consultant Cardiologist',
      about: 'Practice in Pune.',
      registrations: [{ lastCheck: { result: 'CONFIRMED' } }],
      qualifications: [{}],
      affiliations: [{ consultationHours: { 'Mon-Fri': '9-5' } }],
    });
    expect(onboardingPercent(steps)).toBe(100);
  });
});
