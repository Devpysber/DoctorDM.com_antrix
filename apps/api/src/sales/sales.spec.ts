import { createHmac } from 'node:crypto';
import {
  parseSalesSettings,
  salesActivitySchema,
  whatsappNumberSchema,
} from '@doctordm/validation';
import { extractJson } from './ai.service';
import { newRefCode } from './contacts';
import { istStartOfDay, whatsappDigits } from './prospects.service';
import { scoreProspect, type ProspectFeatures } from './scoring';
import { SEQUENCES } from './sequences';
import { classifyPath, isBot } from './traffic';
import { validWebhookSignature } from './whatsapp.provider';

const base: ProspectFeatures = {
  kind: 'institution',
  institutionType: 'CLINIC',
  isClaimed: false,
  hasPro: false,
  hasPhone: true,
  hasEmail: false,
  hasWebsite: false,
  leads30: 0,
  leadsAll: 0,
  views30: 0,
  waOpens30: 0,
  stage: 'NEW',
  lastOutcome: null,
  contactAttempts: 0,
  daysSinceContact: null,
  followUpInHours: null,
};
const score = (over: Partial<ProspectFeatures>) => scoreProspect({ ...base, ...over });

describe('scoreProspect', () => {
  it('ranks patient demand above a quiet listing, and explains why', () => {
    const quiet = score({});
    const busy = score({ leads30: 3, leadsAll: 3, views30: 120 });
    expect(busy.score).toBeGreaterThan(quiet.score + 30);
    expect(busy.reasons[0]).toBe('3 patient enquiries in the last 30 days');
    expect(busy.callable).toBe(true);
  });

  it('puts due follow-ups near the top and pushes booked ones down', () => {
    expect(score({ followUpInHours: -2, stage: 'CONTACTED' }).score).toBeGreaterThan(
      score({ followUpInHours: 48, stage: 'CONTACTED' }).score + 30,
    );
    expect(score({ followUpInHours: -30 }).reasons).toContain('Follow-up overdue');
  });

  it('never suggests converted, opted-out or unreachable listings', () => {
    for (const r of [
      score({ stage: 'CONVERTED', leads30: 5 }),
      score({ stage: 'DO_NOT_CONTACT', leads30: 5 }),
      score({ hasPro: true, leads30: 5 }),
      score({ hasPhone: false, leads30: 5 }),
    ]) {
      expect(r.score).toBe(0);
      expect(r.callable).toBe(false);
    }
    expect(score({ hasPhone: false }).reasons[0]).toBe('No phone number on the listing');
  });

  it('cools down after a recent call, a refusal or a wrong number', () => {
    const fresh = score({ leads30: 1, leadsAll: 1 });
    expect(score({ leads30: 1, leadsAll: 1, daysSinceContact: 0 }).score).toBeLessThan(fresh.score);
    expect(
      score({ leads30: 1, leadsAll: 1, lastOutcome: 'NOT_INTERESTED', stage: 'LOST' }).score,
    ).toBeLessThan(fresh.score - 25);
    expect(score({ lastOutcome: 'WRONG_NUMBER' }).score).toBe(0);
  });

  it('stays within 0-100', () => {
    const max = score({
      leads30: 50,
      leadsAll: 50,
      views30: 1e6,
      waOpens30: 100,
      followUpInHours: -100,
      stage: 'INTERESTED',
      institutionType: 'HOSPITAL',
      hasWebsite: true,
      hasEmail: true,
    });
    expect(max.score).toBeLessThanOrEqual(100);
    expect(max.reasons.length).toBeLessThanOrEqual(4);
  });
});

describe('traffic', () => {
  it('classifies public pages and ignores private ones', () => {
    expect(classifyPath('/')).toEqual({ pageType: 'home' });
    expect(classifyPath('/hospital/city-care-mumbai/')).toEqual({
      pageType: 'listing',
      listing: { kind: 'institution', slug: 'city-care-mumbai' },
    });
    expect(classifyPath('/professional/dr-a-b/')?.listing?.kind).toBe('professional');
    expect(classifyPath('/find-a-doctor/')?.pageType).toBe('search');
    expect(classifyPath('/locations/mumbai/')?.pageType).toBe('location');
    expect(classifyPath('/admin/crm/')).toBeNull();
    expect(classifyPath('/dashboard/institution/')).toBeNull();
    expect(classifyPath('/claim-profile/x/')).toBeNull();
  });

  it('treats crawlers and missing user agents as bots', () => {
    expect(isBot(undefined)).toBe(true);
    expect(isBot('Mozilla/5.0 (compatible; Googlebot/2.1)')).toBe(true);
    expect(isBot('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile')).toBe(
      false,
    );
  });
});

describe('helpers', () => {
  it('builds wa.me numbers only for Indian mobiles', () => {
    expect(whatsappDigits('098123 45678')).toBe('919812345678');
    expect(whatsappDigits('+91 98123-45678')).toBe('919812345678');
    expect(whatsappDigits('022 2345 6789')).toBeNull();
    expect(whatsappDigits(null)).toBeNull();
  });

  it('normalises the support WhatsApp number', () => {
    expect(whatsappNumberSchema.parse('98123 45678')).toBe('919812345678');
    expect(whatsappNumberSchema.parse('+91 98123 45678')).toBe('919812345678');
    expect(whatsappNumberSchema.parse('')).toBe('');
    expect(whatsappNumberSchema.safeParse('12ab').success).toBe(false);
  });

  it('falls back field by field on stored settings', () => {
    expect(parseSalesSettings({ whatsappNumber: 'bad', dailyEmailCap: 10 })).toMatchObject({
      whatsappNumber: '',
      dailyEmailCap: 10,
      claimInviteSequence: false,
      dailyDigest: true,
    });
    expect(parseSalesSettings(null).dailyEmailCap).toBe(50);
  });

  it('requires an outcome for calls and text for notes', () => {
    expect(salesActivitySchema.safeParse({ type: 'CALL' }).success).toBe(false);
    expect(salesActivitySchema.safeParse({ type: 'NOTE' }).success).toBe(false);
    expect(salesActivitySchema.safeParse({ type: 'CALL', outcome: 'BUSY' }).success).toBe(true);
  });

  it('makes unambiguous reference codes', () => {
    for (let i = 0; i < 200; i++) expect(newRefCode()).toMatch(/^DDM-[2-9A-HJ-NP-Z]{6}$/);
  });

  it('finds midnight in India', () => {
    // 2026-12-10 20:00 UTC is 11 Dec 01:30 IST; IST midnight is 10 Dec 18:30 UTC.
    expect(istStartOfDay(new Date('2026-12-10T20:00:00Z')).toISOString()).toBe(
      '2026-12-10T18:30:00.000Z',
    );
  });

  it('extracts JSON from chatty model replies', () => {
    expect(extractJson('Sure!\n```json\n{"picks":[]}\n```')).toEqual({ picks: [] });
    expect(extractJson('no json here')).toBeNull();
  });

  it('checks Meta webhook signatures', () => {
    const body = Buffer.from('{"a":1}');
    const secret = 'a-very-long-app-secret';
    const sig = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
    expect(validWebhookSignature(body, sig, secret)).toBe(true);
    expect(validWebhookSignature(body, sig, 'another-long-secret!!')).toBe(false);
    expect(validWebhookSignature(body, undefined, secret)).toBe(false);
  });

  it('writes factual sequence emails with an unsubscribe link, and skips empty reports', () => {
    const facts = {
      listingName: 'City Clinic',
      profileUrl: 'https://doctordm.com/clinic/city-clinic/',
      claimUrl: 'https://doctordm.com/claim-profile/clinic/city-clinic/',
      unsubscribeUrl: 'https://doctordm.com/email-preferences/?t=x',
      views30: 0,
      views90: 40,
      leads30: 0,
      leadsAll: 2,
      whatsappClicks30: 0,
    };
    const first = SEQUENCES.CLAIM_INVITE.steps[0]!.build(facts)!;
    expect(first.subject).toBe('2 patients asked about City Clinic on DoctorDM');
    expect(first.text).toContain(facts.claimUrl);
    expect(first.text).toContain(facts.unsubscribeUrl);
    expect(SEQUENCES.MONTHLY_RESULTS.steps[0]!.build(facts)).toBeNull();
  });
});
