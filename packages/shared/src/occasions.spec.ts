import { describe, expect, it } from 'vitest';
import {
  autoWindow,
  buildSchedule,
  getOccasion,
  indiaToday,
  missingMovingYears,
  OCCASIONS,
  type OccasionSettingsShape,
  publicTheme,
  resolveActiveOccasion,
} from './occasions';

const base = (): OccasionSettingsShape => ({
  autoSchedule: true,
  parts: {
    colours: true,
    greeting: true,
    decorations: true,
    logoBadge: true,
    banners: true,
    dashboards: true,
  },
  texts: {},
  manual: [],
  changed: {},
  removed: [],
  override: null,
});

describe('occasion dates', () => {
  it('uses India time for "today"', () => {
    // 19:00 UTC on 25 Dec is already 26 Dec 00:30 in India.
    expect(indiaToday(new Date('2026-12-25T19:00:00Z'))).toBe('2026-12-26');
    expect(indiaToday(new Date('2026-12-25T18:00:00Z'))).toBe('2026-12-25');
  });

  it('repeats fixed occasions and wraps New Year into January', () => {
    expect(autoWindow(getOccasion('christmas')!, 2027)).toEqual({
      from: '2027-12-20',
      to: '2027-12-26',
    });
    expect(autoWindow(getOccasion('new-year')!, 2026)).toEqual({
      from: '2026-12-30',
      to: '2027-01-02',
    });
  });

  it('takes moving festivals from the yearly table', () => {
    // Diwali 2027 is 29 Oct: on from 26 Oct to 31 Oct.
    expect(autoWindow(getOccasion('diwali')!, 2027)).toEqual({
      from: '2027-10-26',
      to: '2027-10-31',
    });
    expect(autoWindow(getOccasion('diwali')!, 2099)).toBeNull();
    expect(autoWindow(getOccasion('long-weekend')!, 2027)).toBeNull();
  });

  it('has dates for every moving festival for this year and next', () => {
    expect(missingMovingYears('2026-12-12')).toEqual([]);
    expect(missingMovingYears('2031-06-01').length).toBeGreaterThan(0);
  });

  it('gives every occasion a unique key and readable colours', () => {
    expect(new Set(OCCASIONS.map((o) => o.key)).size).toBe(OCCASIONS.length);
    for (const o of OCCASIONS) expect(o.primary).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('schedule', () => {
  it('fills the coming year by itself, in date order', () => {
    const rows = buildSchedule(base(), '2026-12-12');
    expect(rows[0]).toMatchObject({ key: 'christmas', from: '2026-12-20', status: 'coming' });
    expect(rows.map((r) => r.key)).toContain('diwali');
    expect(rows.find((r) => r.key === 'diwali')!.from).toBe('2027-10-26');
    const froms = rows.map((r) => r.from);
    expect([...froms].sort()).toEqual(froms);
  });

  it('applies changed dates, removals and manual rows', () => {
    const s = base();
    s.changed['christmas:2026'] = { from: '2026-12-10', to: '2026-12-26' };
    s.removed.push('holi:2027');
    s.manual.push({ id: 'm1', key: 'long-weekend', from: '2027-01-23', to: '2027-01-26' });
    const rows = buildSchedule(s, '2026-12-12');
    expect(rows[0]).toMatchObject({ key: 'christmas', status: 'now', edited: true });
    expect(rows.some((r) => r.key === 'holi' && r.from.startsWith('2027'))).toBe(false);
    expect(rows.some((r) => r.id === 'm1')).toBe(true);
  });

  it('builds nothing automatic when auto-fill is off', () => {
    const s = base();
    s.autoSchedule = false;
    expect(buildSchedule(s, '2026-12-12')).toEqual([]);
  });
});

describe('active occasion', () => {
  it('switches on and off by India date', () => {
    expect(resolveActiveOccasion(base(), '2026-12-19')).toBeNull();
    expect(resolveActiveOccasion(base(), '2026-12-20')).toMatchObject({ key: 'christmas' });
    expect(resolveActiveOccasion(base(), '2026-12-26')).toMatchObject({ key: 'christmas' });
    expect(resolveActiveOccasion(base(), '2026-12-27')).toBeNull();
    expect(resolveActiveOccasion(base(), '2027-01-01')).toMatchObject({ key: 'new-year' });
  });

  it('lets Apply now win over the schedule until its end date', () => {
    const s = base();
    s.override = { mode: 'apply', key: 'diwali', since: '2026-12-21', until: '2026-12-22' };
    expect(resolveActiveOccasion(s, '2026-12-21')).toMatchObject({
      key: 'diwali',
      source: 'apply',
    });
    expect(resolveActiveOccasion(s, '2026-12-23')).toMatchObject({ key: 'christmas' });
  });

  it('keeps the normal look after "Back to normal look" until that window ends', () => {
    const s = base();
    s.override = { mode: 'off', key: 'christmas', until: '2026-12-26' };
    expect(resolveActiveOccasion(s, '2026-12-22')).toBeNull();
    expect(resolveActiveOccasion(s, '2026-12-31')).toMatchObject({ key: 'new-year' });
  });

  it('prefers the window that started last when two overlap', () => {
    const s = base();
    s.manual.push({ id: 'm1', key: 'long-weekend', from: '2026-12-24', to: '2026-12-28' });
    expect(resolveActiveOccasion(s, '2026-12-25')).toMatchObject({ key: 'long-weekend' });
  });

  it('uses edited text and falls back to the default', () => {
    const s = base();
    s.texts.diwali = { greeting: 'Shubh Deepavali', banner: '' };
    const t = publicTheme(s, 'diwali')!;
    expect(t.greeting).toBe('Shubh Deepavali');
    expect(t.banner).toBe(getOccasion('diwali')!.banner);
    expect(publicTheme(s, 'nope')).toBeNull();
  });
});
