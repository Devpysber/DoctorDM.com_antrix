/**
 * Reference data: taxonomies and registers that describe the domain.
 * These are not professional records. Authority names must be confirmed by the
 * compliance team before production use (see docs/compliance-matrix.md).
 */

export const PROFESSIONAL_CATEGORIES = [
  { code: 'RMP', name: 'Registered Medical Practitioners', slug: 'medical-practitioners' },
  { code: 'DENTAL', name: 'Dental Professionals', slug: 'dental-professionals' },
  { code: 'AYUSH', name: 'AYUSH Professionals', slug: 'ayush-professionals' },
  { code: 'PHYSIO', name: 'Physiotherapists', slug: 'physiotherapists' },
  { code: 'PSYCH', name: 'Psychologists', slug: 'psychologists' },
  { code: 'NUTRITION', name: 'Nutrition and Dietetics Professionals', slug: 'nutrition-dietetics' },
  { code: 'OT', name: 'Occupational Therapists', slug: 'occupational-therapists' },
  { code: 'OTHER', name: 'Other Healthcare Professionals', slug: 'other-healthcare-professionals' },
] as const;

export const STATES = [
  { code: 'MH', name: 'Maharashtra', slug: 'maharashtra' },
  { code: 'KA', name: 'Karnataka', slug: 'karnataka' },
  { code: 'DL', name: 'Delhi', slug: 'delhi' },
  { code: 'TN', name: 'Tamil Nadu', slug: 'tamil-nadu' },
  { code: 'TG', name: 'Telangana', slug: 'telangana' },
  { code: 'WB', name: 'West Bengal', slug: 'west-bengal' },
] as const;

export const CITIES = [
  { state: 'MH', name: 'Mumbai', slug: 'mumbai', lat: 19.076, lng: 72.8777 },
  { state: 'MH', name: 'Pune', slug: 'pune', lat: 18.5204, lng: 73.8567 },
  { state: 'KA', name: 'Bengaluru', slug: 'bengaluru', lat: 12.9716, lng: 77.5946 },
  { state: 'DL', name: 'New Delhi', slug: 'new-delhi', lat: 28.6139, lng: 77.209 },
  { state: 'TN', name: 'Chennai', slug: 'chennai', lat: 13.0827, lng: 80.2707 },
  { state: 'TG', name: 'Hyderabad', slug: 'hyderabad', lat: 17.385, lng: 78.4867 },
  { state: 'WB', name: 'Kolkata', slug: 'kolkata', lat: 22.5726, lng: 88.3639 },
] as const;

/** state: null = national jurisdiction. categories: which professional categories it registers. */
export const REGISTRATION_AUTHORITIES = [
  {
    code: 'NMC',
    name: 'National Medical Commission',
    shortName: 'NMC',
    state: null,
    categories: ['RMP'],
  },
  {
    code: 'MMC',
    name: 'Maharashtra Medical Council',
    shortName: 'MMC',
    state: 'MH',
    categories: ['RMP'],
  },
  {
    code: 'KMC',
    name: 'Karnataka Medical Council',
    shortName: 'KMC',
    state: 'KA',
    categories: ['RMP'],
  },
  {
    code: 'DMC',
    name: 'Delhi Medical Council',
    shortName: 'DMC',
    state: 'DL',
    categories: ['RMP'],
  },
  {
    code: 'TNMC',
    name: 'Tamil Nadu Medical Council',
    shortName: 'TNMC',
    state: 'TN',
    categories: ['RMP'],
  },
  {
    code: 'DCI',
    name: 'Dental Council of India',
    shortName: 'DCI',
    state: null,
    categories: ['DENTAL'],
  },
  {
    code: 'NCISM',
    name: 'National Commission for Indian System of Medicine',
    shortName: 'NCISM',
    state: null,
    categories: ['AYUSH'],
  },
  {
    code: 'NCH',
    name: 'National Commission for Homoeopathy',
    shortName: 'NCH',
    state: null,
    categories: ['AYUSH'],
  },
  {
    code: 'RCI',
    name: 'Rehabilitation Council of India',
    shortName: 'RCI',
    state: null,
    categories: ['PSYCH'],
  },
  {
    code: 'NCAHP',
    name: 'National Commission for Allied and Healthcare Professions',
    shortName: 'NCAHP',
    state: null,
    categories: ['PHYSIO', 'NUTRITION', 'OT'],
  },
] as const;

export const QUALIFICATIONS = [
  {
    code: 'MBBS',
    name: 'Bachelor of Medicine and Bachelor of Surgery',
    abbreviation: 'MBBS',
    level: 'UG',
    category: 'RMP',
  },
  { code: 'MD', name: 'Doctor of Medicine', abbreviation: 'MD', level: 'PG', category: 'RMP' },
  { code: 'MS', name: 'Master of Surgery', abbreviation: 'MS', level: 'PG', category: 'RMP' },
  {
    code: 'DNB',
    name: 'Diplomate of National Board',
    abbreviation: 'DNB',
    level: 'PG',
    category: 'RMP',
  },
  { code: 'DM', name: 'Doctorate of Medicine', abbreviation: 'DM', level: 'SS', category: 'RMP' },
  { code: 'MCH', name: 'Master of Chirurgiae', abbreviation: 'MCh', level: 'SS', category: 'RMP' },
  {
    code: 'BDS',
    name: 'Bachelor of Dental Surgery',
    abbreviation: 'BDS',
    level: 'UG',
    category: 'DENTAL',
  },
  {
    code: 'MDS',
    name: 'Master of Dental Surgery',
    abbreviation: 'MDS',
    level: 'PG',
    category: 'DENTAL',
  },
  {
    code: 'BAMS',
    name: 'Bachelor of Ayurvedic Medicine and Surgery',
    abbreviation: 'BAMS',
    level: 'UG',
    category: 'AYUSH',
  },
  {
    code: 'BHMS',
    name: 'Bachelor of Homoeopathic Medicine and Surgery',
    abbreviation: 'BHMS',
    level: 'UG',
    category: 'AYUSH',
  },
  {
    code: 'BUMS',
    name: 'Bachelor of Unani Medicine and Surgery',
    abbreviation: 'BUMS',
    level: 'UG',
    category: 'AYUSH',
  },
  {
    code: 'BPT',
    name: 'Bachelor of Physiotherapy',
    abbreviation: 'BPT',
    level: 'UG',
    category: 'PHYSIO',
  },
  {
    code: 'MPT',
    name: 'Master of Physiotherapy',
    abbreviation: 'MPT',
    level: 'PG',
    category: 'PHYSIO',
  },
  {
    code: 'MPHIL_CP',
    name: 'M.Phil in Clinical Psychology',
    abbreviation: 'M.Phil (Clin. Psych.)',
    level: 'PG',
    category: 'PSYCH',
  },
  {
    code: 'MSC_ND',
    name: 'M.Sc in Nutrition and Dietetics',
    abbreviation: 'M.Sc (N&D)',
    level: 'PG',
    category: 'NUTRITION',
  },
  {
    code: 'BOT',
    name: 'Bachelor of Occupational Therapy',
    abbreviation: 'BOT',
    level: 'UG',
    category: 'OT',
  },
] as const;

export const SPECIALTIES = [
  {
    code: 'GEN_MED',
    name: 'General Medicine',
    slug: 'general-medicine',
    category: 'RMP',
    synonyms: ['physician', 'internal medicine'],
  },
  {
    code: 'CARDIO',
    name: 'Cardiology',
    slug: 'cardiology',
    category: 'RMP',
    synonyms: ['heart specialist', 'cardiologist'],
  },
  {
    code: 'DERM',
    name: 'Dermatology',
    slug: 'dermatology',
    category: 'RMP',
    synonyms: ['skin specialist'],
  },
  {
    code: 'PAED',
    name: 'Paediatrics',
    slug: 'paediatrics',
    category: 'RMP',
    synonyms: ['pediatrics', 'child specialist'],
  },
  {
    code: 'OBGYN',
    name: 'Obstetrics and Gynaecology',
    slug: 'obstetrics-gynaecology',
    category: 'RMP',
    synonyms: ['gynecologist'],
  },
  {
    code: 'ORTHO',
    name: 'Orthopaedics',
    slug: 'orthopaedics',
    category: 'RMP',
    synonyms: ['orthopedics', 'bone specialist'],
  },
  {
    code: 'ENT',
    name: 'ENT (Otorhinolaryngology)',
    slug: 'ent',
    category: 'RMP',
    synonyms: ['ear nose throat'],
  },
  {
    code: 'OPHTH',
    name: 'Ophthalmology',
    slug: 'ophthalmology',
    category: 'RMP',
    synonyms: ['eye specialist'],
  },
  { code: 'PSYCHIATRY', name: 'Psychiatry', slug: 'psychiatry', category: 'RMP', synonyms: [] },
  { code: 'NEURO', name: 'Neurology', slug: 'neurology', category: 'RMP', synonyms: [] },
  {
    code: 'GEN_SURG',
    name: 'General Surgery',
    slug: 'general-surgery',
    category: 'RMP',
    synonyms: ['surgeon'],
  },
  {
    code: 'GEN_DENT',
    name: 'General Dentistry',
    slug: 'general-dentistry',
    category: 'DENTAL',
    synonyms: ['dentist'],
  },
  {
    code: 'ORTHODONT',
    name: 'Orthodontics',
    slug: 'orthodontics',
    category: 'DENTAL',
    synonyms: ['braces'],
  },
  { code: 'AYURVEDA', name: 'Ayurveda', slug: 'ayurveda', category: 'AYUSH', synonyms: [] },
  {
    code: 'HOMOEOPATHY',
    name: 'Homoeopathy',
    slug: 'homoeopathy',
    category: 'AYUSH',
    synonyms: ['homeopathy'],
  },
  {
    code: 'PHYSIOTHERAPY',
    name: 'Physiotherapy',
    slug: 'physiotherapy',
    category: 'PHYSIO',
    synonyms: ['physio'],
  },
  {
    code: 'CLIN_PSYCH',
    name: 'Clinical Psychology',
    slug: 'clinical-psychology',
    category: 'PSYCH',
    synonyms: ['psychologist', 'therapist'],
  },
  {
    code: 'DIETETICS',
    name: 'Nutrition and Dietetics',
    slug: 'nutrition-dietetics',
    category: 'NUTRITION',
    synonyms: ['dietitian', 'nutritionist'],
  },
] as const;

export const DEPARTMENTS = [
  ['CARDIOLOGY', 'Cardiology'],
  ['EMERGENCY', 'Emergency Medicine'],
  ['GENERAL_MEDICINE', 'General Medicine'],
  ['GENERAL_SURGERY', 'General Surgery'],
  ['ORTHOPAEDICS', 'Orthopaedics'],
  ['PAEDIATRICS', 'Paediatrics'],
  ['OBGYN', 'Obstetrics and Gynaecology'],
  ['RADIOLOGY', 'Radiology'],
  ['PATHOLOGY', 'Pathology'],
  ['DENTAL', 'Dental'],
  ['PHYSIOTHERAPY', 'Physiotherapy'],
] as const;

export const FACILITIES = [
  ['ICU', 'Intensive Care Unit'],
  ['EMERGENCY_24X7', '24x7 Emergency'],
  ['PHARMACY', 'In-house Pharmacy'],
  ['LAB', 'Diagnostic Laboratory'],
  ['XRAY', 'X-Ray'],
  ['CT', 'CT Scan'],
  ['MRI', 'MRI'],
  ['AMBULANCE', 'Ambulance'],
  ['WHEELCHAIR', 'Wheelchair Access'],
  ['PARKING', 'Parking'],
] as const;

export const VERIFICATION_SOURCES = [
  {
    code: 'NMC_IMR',
    name: 'NMC Indian Medical Register',
    kind: 'OFFICIAL_REGISTER',
    authority: 'NMC',
  },
  {
    code: 'DCI_REGISTER',
    name: 'Dental Council of India register',
    kind: 'OFFICIAL_REGISTER',
    authority: 'DCI',
  },
  {
    code: 'ABDM_HFR',
    name: 'ABDM Health Facility Registry',
    kind: 'OFFICIAL_REGISTER',
    authority: null,
  },
  {
    code: 'CLAIM_DOCUMENTS',
    name: 'Documents submitted with a claim',
    kind: 'OWNER_SUBMISSION',
    authority: null,
  },
  {
    code: 'SAMPLE_SOURCE',
    name: '[SAMPLE] Development data — not a real source',
    kind: 'SAMPLE',
    authority: null,
  },
] as const;

/** Staff roles (PRD 3.6) and the permissions each holds. Super Administrator holds all. */
export const PERMISSIONS = [
  ['professionals.read_internal', 'View internal professional fields'],
  ['professionals.write', 'Create and edit professional records'],
  ['institutions.write', 'Create and edit institution records'],
  ['claims.review', 'Review and decide claims'],
  ['claims.documents.read', 'Open private claim documents'],
  ['verification.record', 'Record verification checks'],
  ['profile_changes.review', 'Approve or reject profile change requests'],
  ['duplicates.merge', 'Merge duplicate records'],
  ['listings.import', 'Import directory listings from files and Google Sheets'],
  ['content.write', 'Create and edit health resources'],
  ['support.handle', 'Handle support tickets'],
  ['finance.read', 'View subscriptions and payments'],
  ['compliance.review', 'Review compliance and privacy requests'],
  ['audit.read', 'View audit logs'],
  ['users.manage_roles', 'Grant and revoke staff roles (never their own)'],
  ['settings.manage', 'Manage site integrations (search consoles, analytics, IndexNow)'],
  ['enquiries.review', 'Screen enquiries from public profiles before they are delivered'],
  ['subscriptions.manage', 'Handle upgrade requests and activate or end subscriptions'],
  ['sales.work', 'Work the sales CRM: call prospects, log calls, notes and follow-ups'],
  ['sales.manage', 'Manage the sales team, city territories, automations and the sales dashboard'],
  [
    'referrals.manage',
    'Review referrals, grant or revoke referral rewards and edit the referral programme',
  ],
] as const;

/** Software plans (PRD 14). Free is implicit (no subscription). No prices here (PRD 14.6). */
export const PLANS = [
  {
    code: 'PRO',
    name: 'DoctorDM Pro',
    description:
      'Software tools for professionals and institutions. Does not change search ordering or verification.',
    features: ['enquiries', 'priority_support'],
  },
] as const;

export const ROLES: Record<string, { name: string; permissions: readonly string[] | 'ALL' }> = {
  SUPER_ADMINISTRATOR: { name: 'Super Administrator', permissions: 'ALL' },
  OPERATIONS_MANAGER: {
    name: 'Operations Manager',
    permissions: [
      'professionals.read_internal',
      'professionals.write',
      'institutions.write',
      'profile_changes.review',
      'duplicates.merge',
      'listings.import',
      'audit.read',
      'enquiries.review',
      'referrals.manage',
    ],
  },
  VERIFICATION_EXECUTIVE: {
    name: 'Verification Executive',
    permissions: [
      'professionals.read_internal',
      'claims.review',
      'claims.documents.read',
      'verification.record',
    ],
  },
  INSTITUTION_ONBOARDING_EXECUTIVE: {
    name: 'Institution Onboarding Executive',
    permissions: [
      'institutions.write',
      'claims.review',
      'claims.documents.read',
      'verification.record',
    ],
  },
  CONTENT_EDITOR: { name: 'Content Editor', permissions: ['content.write'] },
  CUSTOMER_SUPPORT_EXECUTIVE: {
    name: 'Customer Support Executive',
    permissions: ['support.handle', 'professionals.read_internal', 'enquiries.review'],
  },
  FINANCE_ADMINISTRATOR: {
    name: 'Finance Administrator',
    permissions: ['finance.read', 'subscriptions.manage'],
  },
  /** DoctorDM's own sales team (e.g. one per city group). Migration 20261211090000 adds these. */
  SALES_EXECUTIVE: { name: 'Sales Executive', permissions: ['sales.work'] },
  SALES_MANAGER: {
    name: 'Sales Manager',
    permissions: ['sales.work', 'sales.manage', 'enquiries.review', 'referrals.manage'],
  },
  COMPLIANCE_REVIEWER: {
    name: 'Compliance Reviewer',
    permissions: ['compliance.review', 'audit.read', 'claims.documents.read'],
  },
};

/** A few well-known localities per city, for the locality filter. Real place names, no records. */
export const LOCALITIES: Record<
  string,
  readonly { name: string; slug: string; postalCode: string; dLat: number; dLng: number }[]
> = {
  mumbai: [
    { name: 'Andheri', slug: 'andheri', postalCode: '400053', dLat: 0.043, dLng: -0.03 },
    { name: 'Bandra', slug: 'bandra', postalCode: '400050', dLat: -0.017, dLng: -0.04 },
    { name: 'Powai', slug: 'powai', postalCode: '400076', dLat: 0.044, dLng: 0.03 },
  ],
  pune: [
    { name: 'Kothrud', slug: 'kothrud', postalCode: '411038', dLat: -0.013, dLng: -0.05 },
    { name: 'Viman Nagar', slug: 'viman-nagar', postalCode: '411014', dLat: 0.047, dLng: 0.06 },
  ],
  bengaluru: [
    { name: 'Indiranagar', slug: 'indiranagar', postalCode: '560038', dLat: 0.0, dLng: 0.045 },
    { name: 'Jayanagar', slug: 'jayanagar', postalCode: '560041', dLat: -0.046, dLng: -0.01 },
    { name: 'Whitefield', slug: 'whitefield', postalCode: '560066', dLat: -0.002, dLng: 0.155 },
  ],
  'new-delhi': [
    { name: 'Saket', slug: 'saket', postalCode: '110017', dLat: -0.09, dLng: 0.0 },
    { name: 'Dwarka', slug: 'dwarka', postalCode: '110075', dLat: -0.03, dLng: -0.17 },
  ],
  chennai: [
    { name: 'Adyar', slug: 'adyar', postalCode: '600020', dLat: -0.076, dLng: 0.0 },
    { name: 'T. Nagar', slug: 't-nagar', postalCode: '600017', dLat: -0.04, dLng: -0.04 },
  ],
  hyderabad: [
    { name: 'Banjara Hills', slug: 'banjara-hills', postalCode: '500034', dLat: 0.03, dLng: -0.04 },
    { name: 'Gachibowli', slug: 'gachibowli', postalCode: '500032', dLat: 0.055, dLng: -0.14 },
  ],
  kolkata: [
    { name: 'Salt Lake', slug: 'salt-lake', postalCode: '700091', dLat: 0.01, dLng: 0.04 },
    { name: 'Ballygunge', slug: 'ballygunge', postalCode: '700019', dLat: -0.044, dLng: 0.0 },
  ],
};
