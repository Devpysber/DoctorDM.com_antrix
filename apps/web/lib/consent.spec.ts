import { CONSENT_VERSION, parseConsent } from './consent';

describe('parseConsent', () => {
  const now = new Date().toISOString();

  it('treats a missing or unreadable value as not decided', () => {
    expect(parseConsent(null)).toBeNull();
    expect(parseConsent('not json')).toBeNull();
  });

  it('asks again when the consent version changes', () => {
    const old = JSON.stringify({ version: CONSENT_VERSION - 1, decidedAt: now, analytics: true });
    expect(parseConsent(old)).toBeNull();
  });

  it('asks again after six months', () => {
    const decidedAt = new Date(Date.now() - 181 * 24 * 3600 * 1000).toISOString();
    const v = JSON.stringify({ version: CONSENT_VERSION, decidedAt, analytics: true });
    expect(parseConsent(v)).toBeNull();
  });

  it('only counts an explicit true as consent', () => {
    const v = JSON.stringify({ version: CONSENT_VERSION, decidedAt: now, analytics: 'yes' });
    expect(parseConsent(v)).toMatchObject({
      analytics: false,
      recordings: false,
      advertising: false,
    });
  });
});
