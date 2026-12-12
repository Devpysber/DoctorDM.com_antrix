/**
 * Occasion themes (admin "Occasion theme" page): festive looks for the public site.
 *
 * Pure data and date maths, shared by the API (schedule, admin page) and the web app (which
 * look to show right now). Dates are India calendar days written as `YYYY-MM-DD`. A theme is on
 * from the start of its first day to the end of its last day, India time (Asia/Kolkata).
 *
 * How the schedule fills itself: fixed-date occasions (Christmas, Republic Day…) repeat every
 * year. Festivals that follow the lunar calendar (Diwali, Holi, Eid…) take their date from
 * MOVING_DATES below. Add a new year there once a year (see docs/occasion-themes.md); until a
 * year is added, the admin page says the dates are missing and staff can add them by hand.
 */

export type OccasionDecoration =
  | 'lights'
  | 'snow'
  | 'stars'
  | 'diyas'
  | 'colours'
  | 'kites'
  | 'flags'
  | 'flowers'
  | 'moon'
  | 'hearts';

export type Occasion = {
  key: string;
  name: string;
  /** A small emoji: card icon, logo badge and greeting strip. */
  emoji: string;
  /** Site colours while the theme is on (buttons, links, logo). Chosen to keep text contrast AA. */
  primary: string;
  primarySoft: string;
  accent: string;
  /** Gradient for the greeting strip, banner and the admin card. */
  from: string;
  to: string;
  decoration: OccasionDecoration;
  greeting: string;
  banner: string;
  /**
   * How the yearly dates are found. `fixed`: the same calendar days every year. `moving`: the
   * festival day comes from MOVING_DATES and the theme runs `before` days ahead of it to `after`
   * days after it. `manual`: no yearly dates (staff schedule it with + Schedule).
   */
  dates:
    | { kind: 'fixed'; from: string; to: string } // MM-DD; `to` earlier than `from` = next year
    | { kind: 'moving'; before: number; after: number }
    | { kind: 'manual' };
};

export const OCCASIONS: readonly Occasion[] = [
  {
    key: 'christmas',
    name: 'Christmas',
    emoji: '🎄',
    primary: '#b4232f',
    primarySoft: '#fdecee',
    accent: '#1f7a4d',
    from: '#14532d',
    to: '#7f1d1d',
    decoration: 'snow',
    greeting: 'Merry Christmas from DoctorDM. Wishing you and your family good health.',
    banner: 'Merry Christmas! Find doctors, clinics and hospitals open near you.',
    dates: { kind: 'fixed', from: '12-20', to: '12-26' },
  },
  {
    key: 'new-year',
    name: 'New Year',
    emoji: '🎆',
    primary: '#4338ca',
    primarySoft: '#eef0ff',
    accent: '#d4a017',
    from: '#1e1b4b',
    to: '#4c1d95',
    decoration: 'stars',
    greeting: 'Happy New Year! Here’s to a healthy year ahead.',
    banner: 'Happy New Year! Start the year with a health check-up near you.',
    dates: { kind: 'fixed', from: '12-30', to: '01-02' },
  },
  {
    key: 'makar-sankranti',
    name: 'Makar Sankranti, Pongal & Lohri',
    emoji: '🌾',
    primary: '#c2410c',
    primarySoft: '#fff1e8',
    accent: '#ca8a04',
    from: '#9a3412',
    to: '#a16207',
    decoration: 'kites',
    greeting: 'Happy Makar Sankranti, Pongal and Lohri from DoctorDM.',
    banner: 'Happy Makar Sankranti, Pongal and Lohri! Celebrate safely and stay healthy.',
    dates: { kind: 'fixed', from: '01-12', to: '01-16' },
  },
  {
    key: 'republic-day',
    name: 'Republic Day',
    emoji: '🎖️',
    primary: '#c2410c',
    primarySoft: '#fff3ea',
    accent: '#15803d',
    from: '#c2410c',
    to: '#15803d',
    decoration: 'flags',
    greeting: 'Happy Republic Day from DoctorDM.',
    banner: 'Happy Republic Day! Thank you to every doctor and health worker serving India.',
    dates: { kind: 'fixed', from: '01-24', to: '01-26' },
  },
  {
    key: 'holi',
    name: 'Holi',
    emoji: '🎨',
    primary: '#be185d',
    primarySoft: '#fdeaf3',
    accent: '#7c3aed',
    from: '#be185d',
    to: '#6d28d9',
    decoration: 'colours',
    greeting: 'Happy Holi! Play safe, protect your eyes and skin.',
    banner: 'Happy Holi! Skin or eye irritation after the colours? Find a doctor near you.',
    dates: { kind: 'moving', before: 2, after: 1 },
  },
  {
    key: 'eid',
    name: 'Eid',
    emoji: '🌙',
    primary: '#047857',
    primarySoft: '#e7f7f0',
    accent: '#b7892b',
    from: '#064e3b',
    to: '#0f766e',
    decoration: 'moon',
    greeting: 'Eid Mubarak from DoctorDM.',
    banner: 'Eid Mubarak! Wishing you and your loved ones good health.',
    dates: { kind: 'moving', before: 2, after: 2 },
  },
  {
    key: 'world-health-day',
    name: 'World Health Day',
    emoji: '🩺',
    primary: '#0369a1',
    primarySoft: '#e6f4fb',
    accent: '#16a34a',
    from: '#075985',
    to: '#0f766e',
    decoration: 'stars',
    greeting: 'World Health Day: a good day to book that check-up.',
    banner: 'World Health Day. Find verified doctors, clinics and hospitals near you.',
    dates: { kind: 'fixed', from: '04-06', to: '04-07' },
  },
  {
    key: 'doctors-day',
    name: 'National Doctors’ Day',
    emoji: '👩‍⚕️',
    primary: '#1d4ed8',
    primarySoft: '#eaf0ff',
    accent: '#0d9488',
    from: '#1e3a8a',
    to: '#0f766e',
    decoration: 'hearts',
    greeting: 'Happy National Doctors’ Day. Thank you, doctors of India.',
    banner: 'National Doctors’ Day. Thank you to every doctor who cares for us.',
    dates: { kind: 'fixed', from: '06-30', to: '07-01' },
  },
  {
    key: 'independence-day',
    name: 'Independence Day',
    emoji: '🪁',
    primary: '#c2410c',
    primarySoft: '#fff3ea',
    accent: '#15803d',
    from: '#c2410c',
    to: '#15803d',
    decoration: 'flags',
    greeting: 'Happy Independence Day from DoctorDM.',
    banner: 'Happy Independence Day! Jai Hind.',
    dates: { kind: 'fixed', from: '08-13', to: '08-15' },
  },
  {
    key: 'ganesh-chaturthi',
    name: 'Ganesh Chaturthi',
    emoji: '🌺',
    primary: '#c2410c',
    primarySoft: '#fff1e8',
    accent: '#be123c',
    from: '#9a3412',
    to: '#be123c',
    decoration: 'flowers',
    greeting: 'Ganesh Chaturthi greetings from DoctorDM.',
    banner: 'Happy Ganesh Chaturthi! Wishing you health and happiness.',
    dates: { kind: 'moving', before: 1, after: 2 },
  },
  {
    key: 'onam',
    name: 'Onam',
    emoji: '🌼',
    primary: '#a16207',
    primarySoft: '#fdf6e3',
    accent: '#15803d',
    from: '#854d0e',
    to: '#166534',
    decoration: 'flowers',
    greeting: 'Happy Onam from DoctorDM.',
    banner: 'Happy Onam! Wishing you a healthy and joyful harvest season.',
    dates: { kind: 'moving', before: 3, after: 1 },
  },
  {
    key: 'navratri',
    name: 'Navratri, Durga Puja & Dussehra',
    emoji: '🪔',
    primary: '#b91c1c',
    primarySoft: '#fdecec',
    accent: '#ca8a04',
    from: '#991b1b',
    to: '#c2410c',
    decoration: 'flowers',
    greeting: 'Happy Navratri, Durga Puja and Dussehra from DoctorDM.',
    banner: 'Navratri and Durga Puja greetings! Fasting? Talk to a doctor or dietitian first.',
    // The festival day in MOVING_DATES is Dussehra; Navratri starts nine days before.
    dates: { kind: 'moving', before: 9, after: 0 },
  },
  {
    key: 'diwali',
    name: 'Diwali',
    emoji: '🪔',
    primary: '#b45309',
    primarySoft: '#fff4e5',
    accent: '#be123c',
    from: '#78350f',
    to: '#9f1239',
    decoration: 'diyas',
    greeting: 'Happy Diwali! Celebrate safely. Burn or breathing trouble? Find help near you.',
    banner: 'Happy Diwali from DoctorDM. Wishing you a safe and healthy festival of lights.',
    dates: { kind: 'moving', before: 3, after: 2 },
  },
  {
    key: 'long-weekend',
    name: 'Long weekend',
    emoji: '🧳',
    primary: '#0f766e',
    primarySoft: '#e6f6f4',
    accent: '#ea580c',
    from: '#115e59',
    to: '#0e7490',
    decoration: 'stars',
    greeting: 'Long weekend ahead. Check which clinics near you are open.',
    banner: 'Travelling this long weekend? Find doctors and hospitals wherever you are.',
    dates: { kind: 'manual' },
  },
];

export type OccasionKey = (typeof OCCASIONS)[number]['key'];

export const OCCASION_KEYS = OCCASIONS.map((o) => o.key);

export function getOccasion(key: string): Occasion | undefined {
  return OCCASIONS.find((o) => o.key === key);
}

/**
 * The main festival day of each moving festival, per year (India). Sources checked in Dec 2026:
 * Hindu festivals from the central government holiday lists / Delhi panchang (adiveda.in,
 * drikpanchang.com), Onam (Thiruvonam) from qppstudio.net, Eid ul-Fitr from officeholidays.com
 * and time.now (India is usually a day after Saudi Arabia; the theme window covers the moon
 * sighting either way). Add the next year every December.
 */
export const MOVING_DATES: Record<string, Record<number, string>> = {
  holi: {
    2026: '2026-03-04',
    2027: '2027-03-22',
    2028: '2028-03-11',
    2029: '2029-03-01',
    2030: '2030-03-20',
  },
  eid: {
    2026: '2026-03-21',
    2027: '2027-03-10',
    2028: '2028-02-27',
    2029: '2029-02-15',
    2030: '2030-02-05',
    2031: '2031-01-25',
    2032: '2032-01-15',
  },
  'ganesh-chaturthi': {
    2026: '2026-09-14',
    2027: '2027-09-04',
    2028: '2028-08-23',
    2029: '2029-09-11',
    2030: '2030-09-01',
  },
  onam: {
    2026: '2026-08-26',
    2027: '2027-09-12',
    2028: '2028-09-01',
    2029: '2029-08-22',
    2030: '2030-09-09',
    2031: '2031-08-30',
    2032: '2032-09-16',
  },
  /** Dussehra (Vijayadashami). */
  navratri: {
    2026: '2026-10-20',
    2027: '2027-10-09',
    2028: '2028-09-27',
    2029: '2029-10-16',
    2030: '2030-10-06',
  },
  /** Lakshmi Puja day. */
  diwali: {
    2026: '2026-11-08',
    2027: '2027-10-29',
    2028: '2028-10-17',
    2029: '2029-11-05',
    2030: '2030-10-26',
  },
};

// ---------------------------------------------------------------- dates

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDay(v: string): boolean {
  if (!ISO.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Today's date in India (Asia/Kolkata, UTC+5:30, no daylight saving). */
export function indiaToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** `2026-12-26` → `26 Dec 2026`. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-');
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}

/**
 * The automatic dates of an occasion for the season that starts in `year`, or null when there
 * are none (manual occasions, or a moving festival whose year is not in MOVING_DATES yet).
 */
export function autoWindow(o: Occasion, year: number): { from: string; to: string } | null {
  if (o.dates.kind === 'fixed') {
    const from = `${year}-${o.dates.from}`;
    const toYear = o.dates.to < o.dates.from ? year + 1 : year;
    return { from, to: `${toYear}-${o.dates.to}` };
  }
  if (o.dates.kind === 'moving') {
    const day = MOVING_DATES[o.key]?.[year];
    if (!day) return null;
    return { from: addDays(day, -o.dates.before), to: addDays(day, o.dates.after) };
  }
  return null;
}

// ---------------------------------------------------------------- schedule

/** What staff have changed. Validated by `occasionSettingsSchema` (packages/validation). */
export type OccasionParts = {
  colours: boolean;
  greeting: boolean;
  decorations: boolean;
  logoBadge: boolean;
  banners: boolean;
  dashboards: boolean;
};

export type OccasionOverride =
  | { mode: 'apply'; key: string; since: string; until: string }
  | { mode: 'off'; key: string; until: string };

export type OccasionSettingsShape = {
  autoSchedule: boolean;
  parts: OccasionParts;
  texts: Record<string, { greeting?: string; banner?: string }>;
  /** Rows added by hand with + Schedule. */
  manual: { id: string; key: string; from: string; to: string }[];
  /** New dates for an automatic row, by `key:year`. */
  changed: Record<string, { from: string; to: string }>;
  /** Automatic rows staff removed, as `key:year`. */
  removed: string[];
  override: OccasionOverride | null;
};

export type ScheduleRow = {
  /** `key:year` for automatic rows, the manual row id otherwise. */
  id: string;
  key: string;
  from: string;
  to: string;
  source: 'auto' | 'manual';
  /** Automatic row whose dates staff changed. */
  edited: boolean;
  status: 'now' | 'coming' | 'past';
};

/**
 * Every scheduled window that has not ended before `today`, plus anything within the next
 * `aheadDays`. Automatic rows are built for last year (to catch New Year running into January),
 * this year and next year.
 */
export function buildSchedule(
  s: OccasionSettingsShape,
  today: string,
  aheadDays = 400,
): ScheduleRow[] {
  const year = Number(today.slice(0, 4));
  const horizon = addDays(today, aheadDays);
  const rows: ScheduleRow[] = [];
  const status = (from: string, to: string): ScheduleRow['status'] =>
    to < today ? 'past' : from <= today ? 'now' : 'coming';

  if (s.autoSchedule) {
    for (const o of OCCASIONS) {
      for (const y of [year - 1, year, year + 1]) {
        const id = `${o.key}:${y}`;
        if (s.removed.includes(id)) continue;
        const w = s.changed[id] ?? autoWindow(o, y);
        if (!w) continue;
        rows.push({
          id,
          key: o.key,
          from: w.from,
          to: w.to,
          source: 'auto',
          edited: Boolean(s.changed[id]),
          status: status(w.from, w.to),
        });
      }
    }
  }
  for (const m of s.manual) {
    if (!getOccasion(m.key)) continue;
    rows.push({ ...m, source: 'manual', edited: false, status: status(m.from, m.to) });
  }
  return rows
    .filter((r) => r.to >= today && r.from <= horizon)
    .sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to));
}

/**
 * Moving festivals whose dates are not known for the coming year, so the schedule cannot fill
 * itself. The admin page shows these as a warning.
 */
export function missingMovingYears(today: string): { key: string; year: number }[] {
  const year = Number(today.slice(0, 4));
  const out: { key: string; year: number }[] = [];
  for (const o of OCCASIONS) {
    if (o.dates.kind !== 'moving') continue;
    for (const y of [year, year + 1])
      if (!MOVING_DATES[o.key]?.[y]) out.push({ key: o.key, year: y });
  }
  return out;
}

export type ActiveOccasion = {
  key: string;
  /** `apply`: turned on by hand with Apply now; `schedule`: from the schedule. */
  source: 'apply' | 'schedule';
  from: string;
  until: string;
};

/**
 * The occasion live on the site on `today`, or null for the normal look.
 * Apply now always wins over the schedule; Back to normal look hides the scheduled theme it was
 * pressed on until that window ends. When windows overlap, the one that started last wins
 * (it is the more specific one), then the shorter one.
 */
export function resolveActiveOccasion(
  s: OccasionSettingsShape,
  today: string,
): ActiveOccasion | null {
  const o = s.override;
  if (o?.mode === 'apply' && o.until >= today && getOccasion(o.key)) {
    return { key: o.key, source: 'apply', from: o.since, until: o.until };
  }
  const live = buildSchedule(s, today, 0)
    .filter((r) => r.status === 'now')
    .filter((r) => !(o?.mode === 'off' && o.until >= today && o.key === r.key))
    .sort((a, b) => b.from.localeCompare(a.from) || a.to.localeCompare(b.to));
  const r = live[0];
  return r ? { key: r.key, source: 'schedule', from: r.from, until: r.to } : null;
}

/**
 * Everything the public site needs to draw an occasion. Contains no listing data: themes never
 * change listings, contact gating or the staff pages.
 */
export type PublicOccasionTheme = {
  key: string;
  name: string;
  emoji: string;
  primary: string;
  primarySoft: string;
  accent: string;
  from: string;
  to: string;
  decoration: OccasionDecoration;
  greeting: string;
  banner: string;
  parts: OccasionParts;
  preview?: boolean;
};

export function publicTheme(
  s: Pick<OccasionSettingsShape, 'parts' | 'texts'>,
  key: string,
): PublicOccasionTheme | null {
  const o = getOccasion(key);
  if (!o) return null;
  const t = s.texts[key] ?? {};
  return {
    key: o.key,
    name: o.name,
    emoji: o.emoji,
    primary: o.primary,
    primarySoft: o.primarySoft,
    accent: o.accent,
    from: o.from,
    to: o.to,
    decoration: o.decoration,
    greeting: t.greeting?.trim() || o.greeting,
    banner: t.banner?.trim() || o.banner,
    parts: s.parts,
  };
}
