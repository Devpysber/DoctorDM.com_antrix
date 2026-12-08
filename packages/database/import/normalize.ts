/**
 * Pure normalisation rules for bulk listing imports (no database access).
 *
 * The rules never invent data: a value that cannot be read reliably is left empty, and a row
 * that lacks what a public record needs is skipped with a reason instead of being guessed.
 */
import { slugify } from '@doctordm/validation';

/** Institution types, mirrored from the Prisma enum so this file stays free of the client. */
export type InstitutionTypeCode =
  | 'HOSPITAL'
  | 'CLINIC'
  | 'DIAGNOSTIC_CENTRE'
  | 'DENTAL_CLINIC'
  | 'PHYSIOTHERAPY_CENTRE'
  | 'HEALTHCARE_CENTRE'
  | 'OTHER';

/** One row from any supported source file, before normalisation. */
export interface RawListing {
  /** Search keyword (Google Maps exports) or place category (Bing exports). */
  category: string;
  name: string;
  address: string;
  city?: string;
  state?: string;
  postalCode?: string;
  phone?: string;
  website?: string;
  latitude?: number;
  longitude?: number;
  /** Stable listing id from the source, e.g. `google-cid:123` or `bing-ypid:YN…`. */
  externalRef?: string;
}

export interface NormalizedListing {
  name: string;
  /** The listing name exactly as the source gave it (kept for staff review). */
  sourceName: string;
  type: InstitutionTypeCode;
  /** True when the listing name reads like one person's practice ("Dr. …"). */
  looksLikeIndividual: boolean;
  addressLine: string;
  postalCode: string;
  stateCode: string;
  stateName: string;
  cityName: string;
  citySlug: string;
  phone: string | null;
  website: string | null;
  websiteDomain: string | null;
  latitude: number | null;
  longitude: number | null;
  externalRef: string | null;
  /** Matching keys, strongest first. */
  keys: { name: string; phone: string | null; domain: string | null };
}

export type NormalizeResult =
  { ok: true; listing: NormalizedListing } | { ok: false; reason: SkipReason; detail?: string };

export type SkipReason =
  'NOT_HEALTHCARE' | 'OUTSIDE_INDIA' | 'NO_NAME' | 'NO_POSTAL_CODE' | 'NO_CITY' | 'NO_STATE';

// ─────────────────────────────── States ───────────────────────────────

/** ISO 3166-2:IN codes, matching the reference seed (TG for Telangana). */
export const INDIAN_STATES: readonly { code: string; name: string; aliases?: string[] }[] = [
  { code: 'AN', name: 'Andaman and Nicobar Islands' },
  { code: 'AP', name: 'Andhra Pradesh' },
  { code: 'AR', name: 'Arunachal Pradesh' },
  { code: 'AS', name: 'Assam' },
  { code: 'BR', name: 'Bihar' },
  { code: 'CH', name: 'Chandigarh' },
  { code: 'CT', name: 'Chhattisgarh' },
  { code: 'DH', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: 'DL', name: 'Delhi', aliases: ['New Delhi', 'NCT of Delhi'] },
  { code: 'GA', name: 'Goa' },
  { code: 'GJ', name: 'Gujarat', aliases: ['GJ'] },
  { code: 'HR', name: 'Haryana' },
  { code: 'HP', name: 'Himachal Pradesh' },
  { code: 'JK', name: 'Jammu and Kashmir' },
  { code: 'JH', name: 'Jharkhand' },
  { code: 'KA', name: 'Karnataka', aliases: ['KA'] },
  { code: 'KL', name: 'Kerala' },
  { code: 'LA', name: 'Ladakh' },
  { code: 'LD', name: 'Lakshadweep' },
  { code: 'MP', name: 'Madhya Pradesh' },
  { code: 'MH', name: 'Maharashtra', aliases: ['MH'] },
  { code: 'MN', name: 'Manipur' },
  { code: 'ML', name: 'Meghalaya' },
  { code: 'MZ', name: 'Mizoram' },
  { code: 'NL', name: 'Nagaland' },
  { code: 'OR', name: 'Odisha', aliases: ['Orissa'] },
  { code: 'PY', name: 'Puducherry', aliases: ['Pondicherry'] },
  { code: 'PB', name: 'Punjab' },
  { code: 'RJ', name: 'Rajasthan' },
  { code: 'SK', name: 'Sikkim' },
  { code: 'TN', name: 'Tamil Nadu', aliases: ['TN'] },
  { code: 'TG', name: 'Telangana', aliases: ['TS', 'TG'] },
  { code: 'TR', name: 'Tripura' },
  { code: 'UP', name: 'Uttar Pradesh' },
  { code: 'UT', name: 'Uttarakhand', aliases: ['Uttaranchal'] },
  { code: 'WB', name: 'West Bengal' },
];

const STATE_BY_LABEL = new Map<string, (typeof INDIAN_STATES)[number]>();
for (const s of INDIAN_STATES) {
  STATE_BY_LABEL.set(s.name.toLowerCase(), s);
  for (const a of s.aliases ?? []) STATE_BY_LABEL.set(a.toLowerCase(), s);
}

/**
 * State from the first digits of a PIN code (India Post postal circles). Used only when the
 * address does not name the state; three-digit prefixes are checked before two-digit ones.
 */
const PIN_PREFIX_STATE: Record<string, string> = {
  '11': 'DL',
  '12': 'HR',
  '13': 'HR',
  '14': 'PB',
  '15': 'PB',
  '160': 'CH',
  '16': 'PB',
  '17': 'HP',
  '18': 'JK',
  '19': 'JK',
  '194': 'LA',
  '20': 'UP',
  '21': 'UP',
  '22': 'UP',
  '23': 'UP',
  '24': 'UP',
  '25': 'UP',
  '26': 'UP',
  '27': 'UP',
  '28': 'UP',
  '246': 'UT',
  '247': 'UT',
  '248': 'UT',
  '249': 'UT',
  '262': 'UT',
  '263': 'UT',
  '30': 'RJ',
  '31': 'RJ',
  '32': 'RJ',
  '33': 'RJ',
  '34': 'RJ',
  '36': 'GJ',
  '37': 'GJ',
  '38': 'GJ',
  '39': 'GJ',
  '40': 'MH',
  '41': 'MH',
  '42': 'MH',
  '43': 'MH',
  '44': 'MH',
  '403': 'GA',
  '45': 'MP',
  '46': 'MP',
  '47': 'MP',
  '48': 'MP',
  '49': 'CT',
  '50': 'TG',
  '51': 'AP',
  '52': 'AP',
  '53': 'AP',
  '56': 'KA',
  '57': 'KA',
  '58': 'KA',
  '59': 'KA',
  '60': 'TN',
  '61': 'TN',
  '62': 'TN',
  '63': 'TN',
  '64': 'TN',
  '605': 'PY',
  '67': 'KL',
  '68': 'KL',
  '69': 'KL',
  '70': 'WB',
  '71': 'WB',
  '72': 'WB',
  '73': 'WB',
  '74': 'WB',
  '737': 'SK',
  '75': 'OR',
  '76': 'OR',
  '77': 'OR',
  '78': 'AS',
  '80': 'BR',
  '81': 'BR',
  '82': 'BR',
  '83': 'JH',
  '84': 'BR',
  '85': 'BR',
  '814': 'JH',
  '815': 'JH',
  '816': 'JH',
  '825': 'JH',
  '826': 'JH',
  '827': 'JH',
  '828': 'JH',
  '829': 'JH',
};

export function stateFromPin(pin: string): (typeof INDIAN_STATES)[number] | null {
  const code = PIN_PREFIX_STATE[pin.slice(0, 3)] ?? PIN_PREFIX_STATE[pin.slice(0, 2)];
  return INDIAN_STATES.find((s) => s.code === code) ?? null;
}

export function stateFromLabel(label: string | undefined): (typeof INDIAN_STATES)[number] | null {
  if (!label) return null;
  return STATE_BY_LABEL.get(label.trim().toLowerCase()) ?? null;
}

// ─────────────────────────────── Cities ───────────────────────────────

/** Spelling variants seen in sources, mapped to the name DoctorDM uses. */
const CITY_ALIASES: Record<string, string> = {
  bombay: 'Mumbai',
  ahmadabad: 'Ahmedabad',
  bangalore: 'Bengaluru',
  'bengaluru urban': 'Bengaluru',
  madras: 'Chennai',
  calcutta: 'Kolkata',
  gurugram: 'Gurugram',
  gurgaon: 'Gurugram',
  delhi: 'New Delhi',
  'new delhi': 'New Delhi',
};

export function canonicalCity(name: string): string {
  const clean = name.replace(/\s+/g, ' ').trim();
  return CITY_ALIASES[clean.toLowerCase()] ?? clean;
}

/**
 * Metro cities whose PIN codes form a contiguous block. Listing addresses often end in a
 * locality ("…, Rohini, Delhi 110085", "…, Andheri West, Maharashtra 400058"), so for these
 * blocks the city is taken from the PIN code rather than from the token before the state.
 */
const METRO_PINS: readonly { from: number; to: number; city: string }[] = [
  { from: 400001, to: 400107, city: 'Mumbai' },
  { from: 110001, to: 110099, city: 'New Delhi' },
  { from: 560001, to: 560119, city: 'Bengaluru' },
  { from: 600001, to: 600130, city: 'Chennai' },
  { from: 500001, to: 500099, city: 'Hyderabad' },
  { from: 411001, to: 411062, city: 'Pune' },
  { from: 380001, to: 380063, city: 'Ahmedabad' },
  { from: 395001, to: 395023, city: 'Surat' },
  { from: 700001, to: 700160, city: 'Kolkata' },
];
/** Separate cities inside a metro PIN block; when the source names one of these, keep it. */
const SATELLITE_CITIES = new Set(['secunderabad', 'pimpri-chinchwad', 'thane', 'navi mumbai']);

export function metroCityForPin(pin: string): string | undefined {
  const n = Number(pin);
  return METRO_PINS.find((m) => n >= m.from && n <= m.to)?.city;
}

/** Rejects address fragments that are not place names ("Landmark: …", "W", "Pune46"). */
function plausibleCityName(name: string): boolean {
  return (
    /^[\p{L}][\p{L} .'-]{1,40}$/u.test(name) &&
    !/\b(road|rd|marg|landmark|near|opp|floor|sector|nagar)\b/i.test(name)
  );
}

const PIN_RE = /\b([1-9][0-9]{5})\b/;

/**
 * Reads "…, Andheri West, Mumbai, Maharashtra 400053" → city "Mumbai", state "Maharashtra",
 * pin "400053", line "…, Andheri West". Returns what it could read; never guesses a city.
 */
export function parseIndianAddressTail(address: string): {
  line: string;
  city?: string;
  stateLabel?: string;
  pin?: string;
} {
  const parts = address
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  let pin: string | undefined;
  let stateLabel: string | undefined;
  let stateIndex = -1;
  for (let i = parts.length - 1; i >= 0 && i >= parts.length - 3; i--) {
    const part = parts[i]!;
    const pinMatch = PIN_RE.exec(part);
    if (pinMatch && !pin) pin = pinMatch[1];
    const label = part.replace(PIN_RE, '').trim();
    if (label.toLowerCase() === 'india') continue;
    if (stateFromLabel(label)) {
      stateLabel = label;
      stateIndex = i;
      break;
    }
  }
  if (stateIndex <= 0) return { line: address.trim(), pin, stateLabel };
  const city = parts[stateIndex - 1]!.replace(PIN_RE, '').trim();
  const line = parts.slice(0, stateIndex - 1).join(', ');
  return { line: line || address.trim(), city: city || undefined, stateLabel, pin };
}

// ─────────────────────────────── Category ───────────────────────────────

/**
 * Listings from searches that are not healthcare establishments. Spas, salons, suppliers,
 * insurers and the like do not belong in a directory of professionals and institutions.
 */
const NOT_HEALTHCARE_CATEGORY = [
  /insurance/i,
  /equipment supplier/i,
  /pharma brand/i,
  /wellness cent/i,
  /clothing|boutique|bridal|formal wear|shopping|real estate|construction|contractor|developer|corporate office|stadium|education|home goods/i,
];
const NOT_HEALTHCARE_NAME =
  /\b(spa|salon|saloon|beauty parlou?r|unisex|nail (art|studio|bar)|tattoo|gym|fitness|yoga|massage|wellness|day ?care|pre-?school|play ?school|creche|child ?care|activity cent(re|er))\b/i;
/** A name that clearly says it is a medical practice overrides the name filter above. */
const MEDICAL_NAME = /\b(dr\.?|doctor|clinic|hospital|derma|dental|medical|health|surgeon|skin)\b/i;

const TYPE_RULES: readonly [RegExp, InstitutionTypeCode][] = [
  [/hospital|nursing home|cancer treatment|medical center/i, 'HOSPITAL'],
  [/dent|orthodont|root canal|braces/i, 'DENTAL_CLINIC'],
  [/diagnostic|patholog|radiolog|imaging|lab\b/i, 'DIAGNOSTIC_CENTRE'],
  [/physio|chiropract/i, 'PHYSIOTHERAPY_CENTRE'],
  [/home health|ambulance|blood bank/i, 'HEALTHCARE_CENTRE'],
];

/** Hospitals named as such keep the hospital type even under a clinic search. */
const NAME_TYPE_RULES: readonly [RegExp, InstitutionTypeCode][] = [
  [/\bhospital\b/i, 'HOSPITAL'],
  [/\b(dental|dentist|orthodontic)\b/i, 'DENTAL_CLINIC'],
  [/\b(diagnostic|pathology|imaging|scan centre|scan center)\b/i, 'DIAGNOSTIC_CENTRE'],
  [/\bphysiotherapy\b/i, 'PHYSIOTHERAPY_CENTRE'],
];

export function classify(category: string, name: string): InstitutionTypeCode | null {
  if (NOT_HEALTHCARE_CATEGORY.some((re) => re.test(category))) return null;
  if (NOT_HEALTHCARE_NAME.test(name) && !MEDICAL_NAME.test(name)) return null;
  for (const [re, type] of NAME_TYPE_RULES) if (re.test(name)) return type;
  for (const [re, type] of TYPE_RULES) if (re.test(category)) return type;
  return 'CLINIC';
}

// ─────────────────────────────── Name ───────────────────────────────

/**
 * Google listing names are often stuffed with keywords:
 * "Dr.Kunal Sayani | Best Plastic Surgeon in Mumbai, Gynecomastia, …" → "Dr.Kunal Sayani".
 * Only cuts at separators and strips decoration; never rewrites the words that remain.
 */
export function cleanListingName(raw: string): string {
  let name = raw
    .replace(/[✅✔⭐\u{1F300}-\u{1FAFF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const firstSegment = name.split(/\s*[|•—]\s*/)[0]!.trim();
  if (firstSegment.length >= 3) name = firstSegment;
  // "Clinic Name - Best Dermatologist in Bandra" → drop the trailing advert after "- Best …".
  name = name.replace(/\s*[-–]\s*(best|top|no\.?\s?1|#1)\b.*$/i, '').trim();
  // "…Clinic, Mumbai's Best MD Physician, …" → drop the advert after a comma.
  name = name.replace(/\s*,[^,]*\b(best|top|no\.?\s?1|#1)\b.*$/i, '').trim();
  // Stray quotes and asterisks around the name ("'Skinfinitii", "*Dr. X*").
  name = name.replace(/^['"*`~.\s]+/, '').replace(/['"*`~\s]+$/, '');
  return name
    .replace(/[\s,;:–—-]+$/, '')
    .replace(/\*/g, '')
    .trim();
}

export function looksLikeIndividual(name: string): boolean {
  return (
    /^(dr\.?\s?|doctor\s)/i.test(name) &&
    !/\b(clinic|hospital|centre|center|care|studio|lab)\b/i.test(name)
  );
}

/** Lower-case, accent-free, punctuation-free name used for exact matching. */
export function nameKey(name: string): string {
  return slugify(name.replace(/\bdr\.?\s*/gi, 'dr ')).replace(/-/g, ' ');
}

// ─────────────────────────────── Contact ───────────────────────────────

/** Indian numbers to E.164 (+91…); toll-free 1800 numbers kept as dialled. Others → null. */
export function normalizePhone(raw: string | undefined): string | null {
  if (!raw) return null;
  const first = raw.split(/[,/;]/)[0]!.trim();
  const digits = first.replace(/\D/g, '');
  if (/^1800\d{6,7}$/.test(digits)) return digits.replace(/^(1800)(\d{3})(\d+)$/, '$1 $2 $3');
  let national = digits;
  if (national.startsWith('91') && national.length === 12) national = national.slice(2);
  if (national.startsWith('0')) national = national.slice(1);
  if (national.length !== 10 || !/^[1-9]/.test(national)) return null;
  return `+91${national}`;
}

const TRACKING_PARAM = /^(utm_[a-z]+|gclid|fbclid|y_source|srsltid)$/i;
/** Sites that are not the practice's own website. */
const NOT_OWN_SITE =
  /(^|\.)(google\.[a-z.]+|goo\.gl|g\.page|facebook\.com|instagram\.com|wa\.me|whatsapp\.com|practo\.com|justdial\.com|linktr\.ee)$/i;

export function normalizeWebsite(raw: string | undefined): { url: string; domain: string } | null {
  if (!raw) return null;
  const first = raw.split(/[,\s]+/).find((s) => s.trim());
  if (!first) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(first) ? first : `https://${first}`);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const domain = url.hostname.toLowerCase().replace(/^www\./, '');
  if (!domain.includes('.') || NOT_OWN_SITE.test(domain)) return null;
  for (const key of [...url.searchParams.keys()])
    if (TRACKING_PARAM.test(key)) url.searchParams.delete(key);
  url.hash = '';
  return { url: url.toString().replace(/\/$/, ''), domain };
}

// ─────────────────────────────── Whole row ───────────────────────────────

function cleanPostal(raw: string | undefined): string | undefined {
  const m = raw ? PIN_RE.exec(String(raw)) : null;
  return m ? m[1] : undefined;
}

const NON_INDIA =
  /\b(united arab emirates|uae|dubai|sharjah|abu dhabi|spain|españa|valencia|pakistan|usa|united states|united kingdom)\b/i;

export function normalizeListing(raw: RawListing): NormalizeResult {
  const sourceName = (raw.name ?? '').trim();
  if (!sourceName) return { ok: false, reason: 'NO_NAME' };
  const address = (raw.address ?? '').replace(/\s+/g, ' ').trim();

  if (NON_INDIA.test(`${address} ${raw.state ?? ''} ${raw.city ?? ''}`))
    return { ok: false, reason: 'OUTSIDE_INDIA' };

  const type = classify(raw.category, sourceName);
  if (!type) return { ok: false, reason: 'NOT_HEALTHCARE', detail: raw.category };

  const tail = parseIndianAddressTail(address);
  const pin = tail.pin ?? cleanPostal(raw.postalCode);
  if (!pin) return { ok: false, reason: 'NO_POSTAL_CODE' };

  const state = stateFromLabel(tail.stateLabel) ?? stateFromLabel(raw.state) ?? stateFromPin(pin);
  if (!state) return { ok: false, reason: 'NO_STATE' };

  // The source's own city column wins; otherwise the address tail, corrected by metro PIN blocks.
  const columnCity = raw.city?.trim();
  let cityRaw =
    columnCity && plausibleCityName(columnCity) && !/^india$/i.test(columnCity)
      ? columnCity
      : undefined;
  if (!cityRaw) {
    const metro = metroCityForPin(pin);
    const tailCity = tail.city && plausibleCityName(tail.city) ? tail.city : undefined;
    cityRaw =
      metro && !(tailCity && SATELLITE_CITIES.has(tailCity.toLowerCase())) ? metro : tailCity;
  }
  if (!cityRaw) return { ok: false, reason: 'NO_CITY' };
  const cityName = canonicalCity(cityRaw);

  const name = cleanListingName(sourceName);
  if (name.length < 2) return { ok: false, reason: 'NO_NAME' };
  const phone = normalizePhone(raw.phone);
  const site = normalizeWebsite(raw.website);
  const validCoords =
    raw.latitude != null &&
    raw.longitude != null &&
    Number.isFinite(raw.latitude) &&
    Number.isFinite(raw.longitude) &&
    raw.latitude >= 6 &&
    raw.latitude <= 37 &&
    raw.longitude >= 68 &&
    raw.longitude <= 98;

  return {
    ok: true,
    listing: {
      name,
      sourceName,
      type,
      looksLikeIndividual: looksLikeIndividual(name),
      addressLine: tail.line || address,
      postalCode: pin,
      stateCode: state.code,
      stateName: state.name,
      cityName,
      citySlug: slugify(cityName),
      phone,
      website: site?.url ?? null,
      websiteDomain: site?.domain ?? null,
      latitude: validCoords ? raw.latitude! : null,
      longitude: validCoords ? raw.longitude! : null,
      externalRef: raw.externalRef ?? null,
      keys: { name: nameKey(name), phone, domain: site?.domain ?? null },
    },
  };
}

// ─────────────────────────────── Similarity ───────────────────────────────

function trigrams(s: string): Set<string> {
  const padded = `  ${s} `;
  const out = new Set<string>();
  for (let i = 0; i < padded.length - 2; i++) out.add(padded.slice(i, i + 3));
  return out;
}

/** pg_trgm-style similarity of two name keys (0–1). */
export function nameSimilarity(a: string, b: string): number {
  const ta = trigrams(a);
  const tb = trigrams(b);
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return shared / (ta.size + tb.size - shared);
}

// ─────────────────────────────── Doctors ───────────────────────────────

export interface NormalizedDoctor {
  fullName: string;
  nameKey: string;
  /** Raw category text, qualification and council codes; the loader resolves them to records. */
  categoryHint: string | null;
  specialties: string[];
  qualifications: string[];
  registration: { council: string; number: string; year: number | null } | null;
}

export type DoctorSkipReason = 'NO_DOCTOR_NAME' | 'NOT_A_PERSON';

/**
 * A doctor's row: the name is cleaned the same way as listing names ("Dr. X | Best …" → "Dr. X")
 * and must read like a person. Specialties, qualifications and the council are passed on as text
 * for the loader to match against reference data; nothing unmatched is ever created.
 */
export function normalizeDoctor(raw: {
  fullName: string;
  category?: string;
  specialties: string[];
  qualifications: string[];
  registrationCouncil?: string;
  registrationNumber?: string;
  registrationYear?: number;
}): { ok: true; doctor: NormalizedDoctor } | { ok: false; reason: DoctorSkipReason } {
  const name = cleanListingName(raw.fullName ?? '');
  if (name.replace(/^dr\.?\s*/i, '').length < 3) return { ok: false, reason: 'NO_DOCTOR_NAME' };
  if (/\b(clinic|hospital|centre|center|care|diagnostic|lab|pharmacy|nursing home)\b/i.test(name))
    return { ok: false, reason: 'NOT_A_PERSON' };
  const number = raw.registrationNumber?.trim();
  const council = raw.registrationCouncil?.trim();
  return {
    ok: true,
    doctor: {
      fullName: name,
      nameKey: nameKey(name),
      categoryHint: raw.category?.trim() || null,
      specialties: raw.specialties.map((s) => s.trim()).filter(Boolean),
      qualifications: raw.qualifications.map((s) => s.trim()).filter(Boolean),
      registration:
        number && council ? { council, number, year: raw.registrationYear ?? null } : null,
    },
  };
}
