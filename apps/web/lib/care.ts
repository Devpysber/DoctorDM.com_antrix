/**
 * What a listing offers and which area it is in, worked out from facts the listing already has:
 * its type, the name it goes by, its departments and its address. Used by the city, area and
 * care landing pages ("Dental clinics in Andheri West, Mumbai").
 *
 * Nothing here is a verified claim about a clinic, and the pages say so. A name that does not say
 * what the clinic does ("Dr Mehta's Clinic") is left out of the care pages rather than guessed.
 */

export type Care = {
  /** URL segment. Must not clash with a specialty slug, "hospitals" or "clinics". */
  slug: string;
  /** Heading, e.g. "Dental clinics". */
  title: string;
  /** Mid-sentence forms. */
  one: string;
  many: string;
  /** Institution types that always belong here. */
  types?: readonly string[];
  /** Matched against the listing's name. */
  name: RegExp;
  /** Department slugs that belong here. */
  departments?: readonly string[];
  /** Listing types and names that never belong here, even when the name matches. */
  notTypes?: readonly string[];
  notName?: RegExp;
  /** Specialty slugs whose pages should point here while few doctors are listed. */
  specialties?: readonly string[];
  /** General, checkable things to confirm before a visit. No medical advice. */
  check: string;
};

const NOT_CLINICS = /\b(salon|parlou?r|bhandar|sangrah|chemist|medical stores?)\b/i;

/** Services that are listed as clinics or hospitals in some sources but are neither. */
const SERVICES: readonly Care[] = [
  {
    slug: 'blood-banks',
    title: 'Blood banks',
    one: 'blood bank',
    many: 'blood banks',
    name: /\bblood\s*(bank|cent(re|er)|storage|service)|\btransfusion\b/i,
    check:
      'Call before you travel to confirm that the blood group or component is in stock, and take the hospital’s requisition form and the patient’s sample if the blood bank asks for them. Blood banks need a government licence; you can ask to see it.',
  },
  {
    slug: 'ambulance-services',
    title: 'Ambulance services',
    one: 'ambulance service',
    many: 'ambulance services',
    name: /\bambulances?\b/i,
    check:
      'In an emergency, call 112 or 108 first. For a planned transfer, ask what equipment and staff the vehicle carries, whether oxygen is included, and the full charge including waiting time.',
  },
  {
    slug: 'home-healthcare',
    title: 'Home healthcare and nursing services',
    one: 'home healthcare service',
    many: 'home healthcare and nursing services',
    name: /\bhome\s*(&\s*)?(health\s*care|health|care|nursing|elder)|\bhome ?care\b|\bnursing (care|services?|bureau)\b|\b(patient|elder|elderly|old age) (care|home)\b/i,
    check:
      'Ask about the nurse’s or attendant’s qualification and registration, how staff are identity-checked, who supervises them, and what happens if someone cannot come.',
  },
];

export const CARES: readonly Care[] = [
  {
    slug: 'dental-clinics',
    title: 'Dental clinics',
    one: 'dental clinic',
    many: 'dental clinics',
    types: ['DENTAL_CLINIC'],
    departments: ['dental'],
    name: /\b(dental|dentals|dentists?|dentistry|orthodont\w*|endodont\w*|implantolog\w*)\b/i,
    specialties: ['general-dentistry', 'orthodontics'],
    check:
      'Ask for the dentist’s name and dental council registration number, a written treatment plan with the cost of each sitting, and whether X-rays are done at the clinic.',
  },
  {
    slug: 'skin-clinics',
    title: 'Skin clinics',
    one: 'skin clinic',
    many: 'skin clinics',
    name: /\b(skiin|skin\w*|derma\w*)/i,
    notName: NOT_CLINICS,
    notTypes: ['DIAGNOSTIC_CENTRE'],
    specialties: ['dermatology'],
    check:
      'Ask who will see you, their qualification and medical council registration number, and, for laser or injectable treatments, who performs the procedure.',
  },
  {
    slug: 'hair-clinics',
    title: 'Hair clinics',
    one: 'hair clinic',
    many: 'hair clinics',
    name: /\b(hair\w*|tricholog\w*)/i,
    notName: NOT_CLINICS,
    check:
      'A hair transplant is a surgical procedure. Ask which registered doctor performs it, what the assistants do, how many sessions are planned and the total cost in writing.',
  },
  {
    slug: 'cosmetic-clinics',
    title: 'Cosmetic and aesthetic clinics',
    one: 'cosmetic or aesthetic clinic',
    many: 'cosmetic and aesthetic clinics',
    name: /\b(cosmet\w*|cosmo\w*|plastic|a?esthet\w*)\b/i,
    notName: NOT_CLINICS,
    notTypes: ['DENTAL_CLINIC'],
    check:
      'Ask for the surgeon’s or doctor’s registered qualification, where the procedure takes place, what follow-up is included and the total cost in writing.',
  },
  {
    slug: 'physiotherapy-clinics',
    title: 'Physiotherapy clinics',
    one: 'physiotherapy clinic',
    many: 'physiotherapy clinics',
    types: ['PHYSIOTHERAPY_CENTRE'],
    departments: ['physiotherapy'],
    name: /\bphysio\w*/i,
    specialties: ['physiotherapy'],
    check:
      'Ask about the physiotherapist’s degree (BPT or MPT), how long each session lasts, whether home visits are offered, and bring any scans or a referral you have.',
  },
  {
    slug: 'diagnostic-centres',
    title: 'Diagnostic centres',
    one: 'diagnostic centre',
    many: 'diagnostic centres and labs',
    types: ['DIAGNOSTIC_CENTRE'],
    departments: ['radiology', 'pathology'],
    name: /\b(diagnos\w*|patholog\w*|path labs?|imaging|mri|x-?ray|sonography|radiolog\w*)\b/i,
    check:
      'Ask whether the test needs fasting, a prescription or an appointment, when the report will be ready, and whether the lab is NABL accredited for that test.',
  },
  {
    slug: 'childrens-hospitals',
    title: 'Children’s hospitals and clinics',
    one: 'children’s hospital or clinic',
    many: 'children’s hospitals and clinics',
    departments: ['paediatrics'],
    name: /\b(child|children\S*|child ?care|paediat\w*|pediat\w*|neonat\w*|kids?|new ?born)\b/i,
    notTypes: ['DENTAL_CLINIC', 'PHYSIOTHERAPY_CENTRE', 'DIAGNOSTIC_CENTRE'],
    specialties: ['paediatrics'],
    check:
      'Ask about hours for urgent visits and vaccinations, whether the hospital has a neonatal or children’s ICU if you may need one, and take your child’s vaccination record.',
  },
  {
    slug: 'gynaecology-clinics',
    title: 'Gynaecology and maternity clinics',
    one: 'gynaecology or maternity clinic',
    many: 'gynaecology and maternity clinics',
    departments: ['obgyn'],
    name: /\b(matern\w*|\w*gyna?ec\w*|obstet\w*|wom[ae]n\S*|prasuti\w*|mother ?care|mother (&|and) child)/i,
    notTypes: ['DENTAL_CLINIC', 'PHYSIOTHERAPY_CENTRE', 'DIAGNOSTIC_CENTRE'],
    specialties: ['obstetrics-gynaecology'],
    check:
      'If you are planning a delivery, ask which hospital the doctor attends, whether there is 24-hour anaesthesia and newborn care, and what the package covers.',
  },
  {
    slug: 'fertility-clinics',
    title: 'IVF and fertility clinics',
    one: 'IVF or fertility clinic',
    many: 'IVF and fertility clinics',
    name: /\b(ivf|fertil\w*|infertil\w*|test ?tube)\b/i,
    notTypes: ['DENTAL_CLINIC', 'PHYSIOTHERAPY_CENTRE', 'DIAGNOSTIC_CENTRE'],
    check:
      'IVF clinics in India must be registered under the Assisted Reproductive Technology (Regulation) Act, 2021. Ask for the registration number, what each cycle costs including medicines, and how success rates are counted.',
  },
  {
    slug: 'orthopaedic-clinics',
    title: 'Orthopaedic clinics and hospitals',
    one: 'orthopaedic clinic or hospital',
    many: 'orthopaedic clinics and hospitals',
    departments: ['orthopaedics'],
    name: /\b(orthopa?ed\w*|ortho|bones?|joints?|fractures?|spine|knee|arthroscop\w*)\b/i,
    notTypes: ['DENTAL_CLINIC', 'PHYSIOTHERAPY_CENTRE', 'DIAGNOSTIC_CENTRE'],
    specialties: ['orthopaedics'],
    check:
      'Take earlier X-rays, scans and prescriptions. Ask whether X-ray and plaster are available on site, and for surgery ask about the implant used and the full package cost.',
  },
  {
    slug: 'ent-clinics',
    title: 'ENT clinics and hospitals',
    one: 'ENT clinic or hospital',
    many: 'ENT clinics and hospitals',
    name: /\b(ENT|E\.N\.T|Ent)\b|\bear\b.*\b(nose|throat)\b|\bear specialist\b/,
    specialties: ['ent'],
    check:
      'Ask whether hearing tests and endoscopy are done at the clinic, and take any earlier hearing test or scan reports.',
  },
  {
    slug: 'heart-clinics',
    title: 'Heart clinics and hospitals',
    one: 'heart clinic or hospital',
    many: 'heart clinics and hospitals',
    departments: ['cardiology'],
    name: /\b(cardi\w*|heart)\b/i,
    notTypes: ['DENTAL_CLINIC', 'PHYSIOTHERAPY_CENTRE'],
    specialties: ['cardiology'],
    check:
      'For sudden chest pain or breathlessness, call 112 or 108 or go to the nearest emergency department. For a planned visit, take earlier ECG, echo and blood reports, and ask which tests are done on site.',
  },
  {
    slug: 'neurology-clinics',
    title: 'Neurology clinics and hospitals',
    one: 'neurology clinic or hospital',
    many: 'neurology clinics and hospitals',
    name: /\b(neuro(log\w*|surg\w*|care|health)?|brain)\b/i,
    notTypes: ['DENTAL_CLINIC', 'PHYSIOTHERAPY_CENTRE', 'DIAGNOSTIC_CENTRE'],
    specialties: ['neurology'],
    check:
      'For sudden weakness, facial drooping or trouble speaking, call 112 or 108 at once. For a planned visit, take earlier scans and a list of current medicines.',
  },
  {
    slug: 'mental-health-clinics',
    title: 'Psychiatry and mental health clinics',
    one: 'psychiatry or mental health clinic',
    many: 'psychiatry and mental health clinics',
    name: /\b(psychiat\w*|neuropsychiat\w*|psycholog\w*|psychother\w*|mental health|de-?addiction)\b/i,
    specialties: ['psychiatry', 'clinical-psychology'],
    check:
      'Ask whether you will see a psychiatrist (a medical doctor) or a psychologist, and how appointments are kept private. Tele-MANAS, the government’s free mental health helpline, is available on 14416 day and night.',
  },
  {
    slug: 'eye-hospitals',
    title: 'Eye hospitals and clinics',
    one: 'eye hospital or clinic',
    many: 'eye hospitals and clinics',
    name: /\b(eyes?|eye ?care|ophthal\w*|netra\w*|nethra\w*|netralaya|retina|lasik)\b/i,
    notName: /\bblood\b/i,
    specialties: ['ophthalmology'],
    check:
      'Take your current glasses or prescription. Your pupils may be dilated during the check, so plan not to drive yourself home.',
  },
  {
    slug: 'diabetes-clinics',
    title: 'Diabetes and thyroid clinics',
    one: 'diabetes or thyroid clinic',
    many: 'diabetes and thyroid clinics',
    name: /\b(diabet\w*|endocrin\w*|thyroid|sugar clinic)\b/i,
    notTypes: ['DIAGNOSTIC_CENTRE', 'DENTAL_CLINIC'],
    check:
      'Take your recent sugar, HbA1c and thyroid reports and a list of current medicines, and ask whether blood tests are done on site.',
  },
  {
    slug: 'ayurvedic-clinics',
    title: 'Ayurvedic clinics',
    one: 'Ayurvedic clinic',
    many: 'Ayurvedic clinics',
    name: /\b(ayur\w*|panchakarma)\b/i,
    notName: NOT_CLINICS,
    specialties: ['ayurveda'],
    check:
      'Ask for the practitioner’s qualification (BAMS or higher) and state registration number, and tell them about any other medicines you take.',
  },
  {
    slug: 'homeopathy-clinics',
    title: 'Homeopathy clinics',
    one: 'homeopathy clinic',
    many: 'homeopathy clinics',
    name: /\bhomo?eo\w*/i,
    specialties: ['homoeopathy'],
    check:
      'Ask for the practitioner’s qualification (BHMS or higher) and state registration number, and tell them about any other medicines you take.',
  },
  {
    slug: 'weight-loss-clinics',
    title: 'Weight loss and nutrition clinics',
    one: 'weight loss or nutrition clinic',
    many: 'weight loss and nutrition clinics',
    name: /\b(obesity|bariatric|weight|diet|dietici?an|dietitian|nutrition\w*)\b/i,
    notTypes: ['DENTAL_CLINIC', 'DIAGNOSTIC_CENTRE'],
    specialties: ['nutrition-dietetics'],
    check:
      'Ask who designs the plan and their qualification, whether medicines or injections are involved and which registered doctor prescribes them, and the total cost.',
  },
  {
    slug: 'multispeciality-hospitals',
    title: 'Multispeciality hospitals',
    one: 'multispeciality hospital',
    many: 'multispeciality hospitals',
    name: /\b(multi|super)[\s-]*special/i,
    notTypes: [
      'CLINIC',
      'DENTAL_CLINIC',
      'PHYSIOTHERAPY_CENTRE',
      'DIAGNOSTIC_CENTRE',
      'HEALTHCARE_CENTRE',
      'OTHER',
    ],
    check:
      'Ask whether the department you need is open that day, whether your insurer’s cashless service is accepted, and whether there is a 24-hour emergency department.',
  },
  ...SERVICES,
];

export const careBySlug = (slug: string) => CARES.find((c) => c.slug === slug);

/** Care pages that help when a specialty has few or no doctors listed yet. */
export const caresForSpecialty = (specialty: string) =>
  CARES.filter((c) => c.specialties?.includes(specialty));

type Facts = { name: string; type: string; departments?: readonly string[] };

const matches = (c: Care, f: Facts, name: string) => {
  if (c.notTypes?.includes(f.type) || c.notName?.test(name)) return false;
  return (
    Boolean(c.types?.includes(f.type)) ||
    c.name.test(name) ||
    Boolean(c.departments?.some((d) => f.departments?.includes(d)))
  );
};

/** Slugs of every kind of care a listing states. Empty when it does not say. */
export function careOf(f: Facts): string[] {
  // Some names use decorative Unicode letters ("𝗗𝗿 𝗣𝗮𝘁𝗲𝗹"); NFKC turns them into plain ones.
  const name = f.name.normalize('NFKC');
  // An "ambulance service with cardiac care" is an ambulance service, not a heart hospital.
  const service = SERVICES.filter((c) => matches(c, f, name)).map((c) => c.slug);
  if (service.length) return service;
  return CARES.filter((c) => matches(c, f, name)).map((c) => c.slug);
}

export const isServiceOnly = (care: readonly string[]) =>
  care.some((slug) => SERVICES.some((s) => s.slug === slug));

// ── Areas ───────────────────────────────────────────────────────────────────────────

export const slugify = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Spellings of the same area, by slug. */
const AREA_ALIASES: Record<string, string> = {
  'annanagar-east': 'Anna Nagar East',
  'annanagar-west': 'Anna Nagar West',
  annanagar: 'Anna Nagar',
  athwalines: 'Athwa',
  'athwa-gate': 'Athwa',
  'adajan-gam': 'Adajan',
  'adajan-patiya': 'Adajan',
  'pal-gam': 'Pal',
  'jp-nagar': 'J. P. Nagar',
  'lb-nagar': 'L. B. Nagar',
  'kk-nagar': 'K. K. Nagar',
  'old-rajender-nagar': 'Old Rajinder Nagar',
  'rajender-nagar': 'Rajinder Nagar',
};

const METROS =
  /^(new )?(delhi|mumbai|bombay|pune|bengaluru|bangalore|chennai|hyderabad|secunderabad|ahmedabad|surat|thane|navi mumbai|gurugram|noida|kolkata|india)$/i;
const SIDE = /^(e|w|n|s|east|west|north|south)\.?$/i;
/** Landmarks, roads, building parts and numbered blocks are not areas. */
const NOT_AREA =
  /\d|^(near|nr|opp|opposite|behind|beside|above|below|next|off|b\/h|and|the|corner|signal|station|market|road|rd|main)\b|\b(road|rd|marg|street|st|lane|ln|highway|hwy|floor|wing|shop|tower|building|bldg|apartments?|society|chs|complex|plaza|mall|hospital|clinic|centre|center|college|school|estate|area|bridge|circle|chowk|cross|bus|metro|block|phase|sector|plot|house)\b/i;

/**
 * The area named in a listing's address. Imported addresses end with it ("…, Shastri Nagar,
 * Andheri West"), sometimes followed by the city or a stray "W". Null when it is not clear.
 */
export function areaFromAddress(line1: string, cityName: string): string | null {
  const parts = line1
    .split(',')
    .map((p) =>
      p
        .replace(/\((east|west)\)/i, '$1')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
  const isCity = (p: string) => METROS.test(p) || p.toLowerCase() === cityName.toLowerCase();
  let i = parts.length - 1;
  // Skip a trailing city name or compass point, at most twice.
  for (let n = 0; n < 2 && i > 0 && (isCity(parts[i]!) || SIDE.test(parts[i]!)); n++) i--;
  const last = parts[i];
  // The first part is a door number or building, never the area on its own.
  if (!last || i === 0 || isCity(last) || SIDE.test(last)) return null;
  if (NOT_AREA.test(last) || !/^[\p{L}][\p{L}\p{M} .'’-]{2,39}$/u.test(last)) return null;
  // "Andheri West, Andheri": keep the more precise one.
  const before = parts[i - 1];
  const precise =
    before && new RegExp(`^${last.replace(/[.]/g, '\\.')} (east|west)$`, 'i').test(before)
      ? before
      : last;
  return AREA_ALIASES[slugify(precise)] ?? precise;
}

/** "Andheri West" → "Andheri"; null when the area has no East/West part. */
export const baseArea = (name: string): string | null =>
  /^(.{3,}) (East|West)$/i.exec(name)?.[1] ?? null;
