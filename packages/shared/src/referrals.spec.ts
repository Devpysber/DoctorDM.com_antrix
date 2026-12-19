import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REFERRAL_SETTINGS,
  fillInviteMessage,
  inviteLink,
  isReferralCode,
  leaderboardName,
  milestonesReached,
  referralEmailKey,
  shareUrls,
  tierProgress,
} from './referrals';

const tiers = DEFAULT_REFERRAL_SETTINGS.tiers;

describe('tierProgress', () => {
  it('starts with no tier and counts towards the first', () => {
    expect(tierProgress(0, tiers)).toEqual({
      current: null,
      next: { count: 1, name: 'Bronze' },
      percent: 0,
      remaining: 1,
    });
  });
  it('measures progress between tiers', () => {
    const p = tierProgress(4, tiers);
    expect(p.current?.name).toBe('Silver');
    expect(p.next?.name).toBe('Gold');
    expect(p.percent).toBe(50);
    expect(p.remaining).toBe(1);
  });
  it('is full at the top tier', () => {
    expect(tierProgress(25, tiers)).toMatchObject({ next: null, percent: 100, remaining: 0 });
  });
});

describe('milestonesReached', () => {
  it('lists reached milestones and the next one', () => {
    const m = milestonesReached(3, DEFAULT_REFERRAL_SETTINGS.professionalMilestones);
    expect(m.reached.map((x) => x.count)).toEqual([1, 3]);
    expect(m.next?.count).toBe(10);
  });
});

describe('referralEmailKey', () => {
  it('collapses Gmail dots, +tags and googlemail', () => {
    expect(referralEmailKey(' A.B+promo@Gmail.com ')).toBe('ab@gmail.com');
    expect(referralEmailKey('a.b@googlemail.com')).toBe('ab@gmail.com');
  });
  it('keeps dots elsewhere but drops +tags', () => {
    expect(referralEmailKey('a.b+x@clinic.in')).toBe('a.b@clinic.in');
  });
});

describe('leaderboardName', () => {
  it('shortens to first name and initial, keeping Dr.', () => {
    expect(leaderboardName('Dr Anil Kumar Sharma')).toBe('Dr. Anil S.');
    expect(leaderboardName('Priya')).toBe('Priya');
    expect(leaderboardName('[SAMPLE] Ravi Kumar')).toBe('Ravi K.');
    expect(leaderboardName(null)).toBe('A DoctorDM member');
  });
});

describe('invite links and messages', () => {
  it('builds links per audience', () => {
    expect(inviteLink('https://doctordm.com/', 'ABCD2345', 'doctor')).toBe(
      'https://doctordm.com/r/ABCD2345/?to=doctor',
    );
    expect(inviteLink('https://doctordm.com', 'ABCD2345', 'patient')).toBe(
      'https://doctordm.com/r/ABCD2345/',
    );
  });
  it('fills the template and always includes the link', () => {
    expect(fillInviteMessage('Join {link}', 'L')).toBe('Join L');
    expect(fillInviteMessage('Join now', 'L')).toBe('Join now L');
  });
  it('encodes share URLs', () => {
    expect(shareUrls('Hi & bye').whatsapp).toBe('https://wa.me/?text=Hi%20%26%20bye');
  });
  it('validates codes without look-alike characters', () => {
    expect(isReferralCode('ABCD2345')).toBe(true);
    expect(isReferralCode('ABCD0345')).toBe(false);
    expect(isReferralCode('abcd2345')).toBe(false);
  });
});
