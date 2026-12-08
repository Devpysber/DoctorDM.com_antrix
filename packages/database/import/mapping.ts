/**
 * Column mapping for the admin import wizard (pure, no database access).
 *
 * Staff upload any CSV/XLSX of directory listings; each source column is mapped to one DoctorDM
 * field or ignored. Some columns can never be imported, whatever the mapping says:
 * - ratings, review counts and review text (PRD 17.6, 21.3: DoctorDM shows no ratings),
 * - photos, emails scraped from websites and social links (not "official, where authorised"),
 * and a file whose columns look like patient data is refused outright (CLAUDE.md rule 6).
 */
import type { RawListing } from './normalize';

export const IMPORT_FIELDS = [
  {
    key: 'type',
    label: 'Listing type',
    hint: 'doctor, hospital, clinic, dental clinic, diagnostic centre…',
  },
  {
    key: 'name',
    label: 'Name',
    hint: "Institution name, or the doctor's full name",
    required: true,
  },
  {
    key: 'practiceName',
    label: 'Practice / clinic name',
    hint: 'Doctors only: where they practise',
  },
  { key: 'category', label: 'Category or search keyword', hint: 'Used to work out the type' },
  { key: 'address', label: 'Address', hint: 'Street address; the PIN code is read from it too' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'pincode', label: 'PIN code' },
  { key: 'phone', label: 'Phone' },
  { key: 'website', label: 'Website' },
  { key: 'latitude', label: 'Latitude' },
  { key: 'longitude', label: 'Longitude' },
  {
    key: 'listingId',
    label: 'Listing ID',
    hint: 'Stable id from the source, used to match re-imports',
  },
  { key: 'googleCid', label: 'Google Maps CID' },
  {
    key: 'professionalCategory',
    label: 'Professional category',
    hint: 'Doctors: RMP, Dental, AYUSH, Physio…',
  },
  { key: 'specialties', label: 'Specialties', hint: 'Doctors: separated by ; or ,' },
  { key: 'qualifications', label: 'Qualifications', hint: 'Doctors: MBBS; MD…' },
  { key: 'registrationCouncil', label: 'Registration council', hint: 'Doctors: NMC, MMC, DCI…' },
  { key: 'registrationNumber', label: 'Registration number' },
  { key: 'registrationYear', label: 'Registration year' },
] as const satisfies readonly { key: string; label: string; hint?: string; required?: boolean }[];

export type ImportField = (typeof IMPORT_FIELDS)[number]['key'];
export const IMPORT_FIELD_KEYS = IMPORT_FIELDS.map((f) => f.key) as ImportField[];

/** Source column header → DoctorDM field. Columns not listed are ignored. */
export type ColumnMapping = Partial<Record<string, ImportField>>;

/** Columns that are never imported, with the reason shown to staff. */
const BLOCKED: readonly [RegExp, string][] = [
  [
    /rating|stars?\b|review|score|summary|testimonial/i,
    'Ratings and reviews are never shown on DoctorDM',
  ],
  [/e-?mail/i, 'Emails are added by the owner when they claim the listing'],
  [
    /image|photo|picture|logo|thumbnail/i,
    'Photos are added by the owner when they claim the listing',
  ],
  [/facebook|instagram|twitter|linkedin|youtube|social/i, 'Social links are not imported'],
  [/opening|hours|timings/i, 'Opening hours are confirmed by the owner'],
  [/price|fee|cost/i, 'Fees are not imported'],
];

/** A file with any of these columns is refused: DoctorDM never stores patient data. */
const PATIENT_DATA =
  /\b(patient|diagnos[ie]s|prescription|medical history|treatment|aadhaa?r|date of birth|dob|blood group|insurance (no|number|id))\b/i;

export function blockedReason(header: string): string | null {
  for (const [re, reason] of BLOCKED) if (re.test(header)) return reason;
  return null;
}

export function looksLikePatientData(headers: string[]): string | null {
  return headers.find((h) => PATIENT_DATA.test(h)) ?? null;
}

/** Header spellings recognised automatically (DoctorDM template, Google Maps and Bing exports, …). */
const SYNONYMS: Record<ImportField, string[]> = {
  type: ['type', 'record type', 'listing type', 'property type', 'institution type', 'kind'],
  name: [
    'name',
    'company name',
    'business name',
    'title',
    'hospital name',
    'clinic name',
    'doctor name',
    'full name',
  ],
  practiceName: ['practice name', 'practice', 'clinic', 'hospital', 'works at'],
  category: ['category', 'keyword', 'search keyword', 'categories', 'main category'],
  address: ['address', 'full address', 'street address', 'location', 'address line'],
  city: ['city', 'city name', 'town', 'city slug'],
  state: ['state', 'state name', 'region'],
  pincode: ['pincode', 'pin code', 'pin', 'postal code', 'postcode', 'zip', 'zip code'],
  phone: ['phone', 'phone number', 'mobile', 'contact number', 'telephone', 'contact'],
  website: ['website', 'web site', 'url', 'site', 'domain'],
  latitude: ['latitude', 'lat'],
  longitude: ['longitude', 'lng', 'lon', 'long'],
  listingId: ['listing id', 'id', 'external id', 'source id', 'place id', 'google place id'],
  googleCid: ['cid', 'google cid', 'google_cid'],
  professionalCategory: ['professional category', 'profession', 'doctor category'],
  specialties: ['specialties', 'specialty', 'speciality', 'specialities', 'specialization'],
  qualifications: ['qualifications', 'qualification', 'degrees', 'degree'],
  registrationCouncil: [
    'registration council',
    'council',
    'medical council',
    'registration authority',
  ],
  registrationNumber: [
    'registration number',
    'registration no',
    'reg no',
    'registration',
    'reg number',
  ],
  registrationYear: ['registration year', 'reg year', 'year of registration'],
};

const norm = (h: string) =>
  h
    .toLowerCase()
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Best guess at a mapping from the headers; staff confirm or change it in the wizard. */
export function suggestMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const taken = new Set<ImportField>();
  for (const field of IMPORT_FIELD_KEYS) {
    const header = headers.find(
      (h) => !mapping[h] && !blockedReason(h) && SYNONYMS[field].includes(norm(h)),
    );
    if (header && !taken.has(field)) {
      mapping[header] = field;
      taken.add(field);
    }
  }
  return mapping;
}

export type SourceKindGuess = 'google-maps-csv' | 'bing-maps-xlsx' | 'generic';

/** Which data source a file comes from, judged from its columns. */
export function guessSourceKind(headers: string[]): SourceKindGuess {
  const has = (h: string) => headers.includes(h);
  if (has('Keyword') && has('Company name') && has('Address')) return 'google-maps-csv';
  if (has('ID') && has('Name') && has('Bing Maps URL')) return 'bing-maps-xlsx';
  return 'generic';
}

/** Checks a mapping against the headers; returns problems staff must fix. */
export function validateMapping(headers: string[], mapping: ColumnMapping): string[] {
  const problems: string[] = [];
  const seen = new Map<ImportField, string>();
  for (const [header, field] of Object.entries(mapping)) {
    if (!field) continue;
    if (!headers.includes(header)) problems.push(`Column "${header}" is not in the file.`);
    if (!IMPORT_FIELD_KEYS.includes(field)) problems.push(`Unknown field "${field}".`);
    const reason = blockedReason(header);
    if (reason) problems.push(`Column "${header}" cannot be imported: ${reason}.`);
    if (seen.has(field))
      problems.push(`Both "${seen.get(field)}" and "${header}" are mapped to the same field.`);
    seen.set(field, header);
  }
  if (!seen.has('name')) problems.push('Map a column to Name.');
  if (!seen.has('address') && !seen.has('pincode') && !seen.has('registrationNumber'))
    problems.push('Map an Address or PIN code column so listings can be placed.');
  return problems;
}

/** The row with blocked columns removed: this is what is stored in import_rows.raw. */
export function stripBlocked(
  record: Record<string, string | number | null>,
): Record<string, string | number | null> {
  return Object.fromEntries(Object.entries(record).filter(([h]) => !blockedReason(h)));
}

export interface MappedRecord {
  kind: 'institution' | 'doctor';
  listing: RawListing;
  doctor?: RawDoctor;
}

export interface RawDoctor {
  fullName: string;
  category?: string;
  specialties: string[];
  qualifications: string[];
  registrationCouncil?: string;
  registrationNumber?: string;
  registrationYear?: number;
}

const DOCTOR_TYPE =
  /\b(doctor|dr|physician|dentist|surgeon|professional|practitioner|consultant)\b/i;
const list = (v: string | undefined) =>
  (v ?? '')
    .split(/[;,|/]/)
    .map((s) => s.trim())
    .filter(Boolean);

function namespacedRef(field: 'listingId' | 'googleCid', value: string, kind: SourceKindGuess) {
  const v = value.trim();
  if (!v) return undefined;
  if (field === 'googleCid' || kind === 'google-maps-csv')
    return /^\d{5,20}$/.test(v) ? `google-cid:${v}` : undefined; // "9.2E+18" from Excel is unusable
  if (kind === 'bing-maps-xlsx') return `bing-${v}`;
  return `listing:${v.slice(0, 200)}`;
}

/** Turns one source row into what the normaliser reads, using the staff-approved mapping. */
export function applyMapping(
  record: Record<string, string | number | null>,
  mapping: ColumnMapping,
  kind: SourceKindGuess = 'generic',
): MappedRecord {
  const get = (field: ImportField): string | undefined => {
    for (const [header, f] of Object.entries(mapping)) {
      if (f !== field || blockedReason(header)) continue;
      const v = record[header];
      if (v == null) return undefined;
      const s = String(v).trim();
      return s || undefined;
    }
    return undefined;
  };
  const num = (field: ImportField) => {
    const v = get(field);
    const n = v == null ? NaN : Number(v);
    return Number.isFinite(n) ? n : undefined;
  };
  const type = get('type') ?? '';
  const isDoctor =
    DOCTOR_TYPE.test(type) ||
    (!type && Boolean(get('registrationNumber') || get('qualifications') || get('practiceName')));

  const externalRef =
    (get('googleCid') && namespacedRef('googleCid', get('googleCid')!, kind)) ||
    (get('listingId') && namespacedRef('listingId', get('listingId')!, kind)) ||
    undefined;

  const place = {
    address: get('address') ?? '',
    city: get('city'),
    state: get('state'),
    postalCode: get('pincode'),
    phone: get('phone'),
    website: get('website'),
    latitude: num('latitude'),
    longitude: num('longitude'),
  };

  if (!isDoctor) {
    return {
      kind: 'institution',
      listing: {
        category: [type, get('category')].filter(Boolean).join(' '),
        name: get('name') ?? '',
        ...place,
        externalRef,
      },
    };
  }
  const year = num('registrationYear');
  return {
    kind: 'doctor',
    listing: {
      // The practice is an institution; "clinic" unless its name or the category says otherwise.
      category: get('category') ?? 'clinic',
      name: get('practiceName') ?? '',
      ...place,
      externalRef: externalRef ? `${externalRef}:practice` : undefined,
    },
    doctor: {
      fullName: get('name') ?? '',
      category: get('professionalCategory'),
      specialties: list(get('specialties')),
      qualifications: list(get('qualifications')),
      registrationCouncil: get('registrationCouncil'),
      registrationNumber: get('registrationNumber'),
      registrationYear: year && year > 1900 && year < 2100 ? Math.trunc(year) : undefined,
    },
  };
}

/** The sample CSV staff can download from the wizard. Clearly labelled sample rows only. */
export const TEMPLATE_CSV = [
  'type,name,practice_name,address,city,state,pincode,phone,website,latitude,longitude,listing_id,professional_category,specialties,qualifications,registration_council,registration_number,registration_year',
  'hospital,[SAMPLE] Example Multispeciality Hospital,,"12 Example Road, Andheri West",Mumbai,Maharashtra,400058,022 0000 0001,https://hospital.example.in,19.1197,72.8468,SAMPLE-H-001,,,,,,',
  'clinic,[SAMPLE] Example Skin Clinic,,"4 Sample Street, Koramangala",Bengaluru,Karnataka,560034,080 0000 0002,,,,SAMPLE-C-002,,,,,,',
  'dental clinic,[SAMPLE] Example Dental Care,,"7 Test Lane, Kothrud",Pune,Maharashtra,411038,020 0000 0003,,,,SAMPLE-D-003,,,,,,',
  'diagnostic centre,[SAMPLE] Example Diagnostics,,"9 Demo Marg, Saket",New Delhi,Delhi,110017,011 0000 0004,,,,SAMPLE-L-004,,,,,,',
  'doctor,[SAMPLE] Dr. Example Person,[SAMPLE] Example Skin Clinic,"4 Sample Street, Koramangala",Bengaluru,Karnataka,560034,,,,,SAMPLE-P-005,RMP,Dermatology,MBBS; MD,KMC,SAMPLE-000005,2012',
  '',
].join('\n');
