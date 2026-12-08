/**
 * Generated [SAMPLE] directory data for local development and demos.
 * Every name ends in "Example" and starts with "[SAMPLE]" when stored. None of these are real.
 */
import { LOCALITIES } from './reference';

const FIRST_NAMES = [
  'Aarav',
  'Ananya',
  'Vikram',
  'Neha',
  'Rohan',
  'Kavya',
  'Arjun',
  'Isha',
  'Siddharth',
  'Pooja',
  'Karthik',
  'Divya',
  'Rahul',
  'Sneha',
  'Manish',
  'Lakshmi',
  'Imran',
  'Fatima',
  'Joseph',
  'Priya',
  'Harish',
  'Nandini',
  'Deepak',
  'Shalini',
  'Amit',
  'Ritu',
  'Suresh',
  'Meghna',
  'Varun',
  'Tanvi',
];

/** [category, specialty code, title, qualification codes, authority by city or national] */
const PROFILES: readonly [string, string, string, readonly string[], string][] = [
  ['RMP', 'CARDIO', 'Cardiologist', ['MBBS', 'MD', 'DM'], 'STATE'],
  ['RMP', 'DERM', 'Dermatologist', ['MBBS', 'MD'], 'STATE'],
  ['RMP', 'PAED', 'Paediatrician', ['MBBS', 'MD'], 'STATE'],
  ['RMP', 'OBGYN', 'Obstetrician and Gynaecologist', ['MBBS', 'MS'], 'STATE'],
  ['RMP', 'ORTHO', 'Orthopaedic Surgeon', ['MBBS', 'MS'], 'STATE'],
  ['RMP', 'ENT', 'ENT Specialist', ['MBBS', 'MS'], 'STATE'],
  ['RMP', 'OPHTH', 'Ophthalmologist', ['MBBS', 'MS'], 'STATE'],
  ['RMP', 'NEURO', 'Neurologist', ['MBBS', 'MD', 'DM'], 'STATE'],
  ['RMP', 'GEN_MED', 'General Physician', ['MBBS', 'MD'], 'STATE'],
  ['RMP', 'PSYCHIATRY', 'Psychiatrist', ['MBBS', 'MD'], 'STATE'],
  ['DENTAL', 'GEN_DENT', 'Dentist', ['BDS'], 'DCI'],
  ['AYUSH', 'AYURVEDA', 'Ayurveda Practitioner', ['BAMS'], 'NCISM'],
  ['PHYSIO', 'PHYSIOTHERAPY', 'Physiotherapist', ['BPT', 'MPT'], 'NONE'],
  ['PSYCH', 'CLIN_PSYCH', 'Clinical Psychologist', ['MPHIL_CP'], 'RCI'],
  ['NUTRITION', 'DIETETICS', 'Dietitian', ['MSC_ND'], 'NONE'],
];

const STATE_COUNCIL: Record<string, string> = { MH: 'MMC', KA: 'KMC', DL: 'DMC', TN: 'TNMC' };

const CITY_STATE: Record<string, string> = {
  mumbai: 'MH',
  pune: 'MH',
  bengaluru: 'KA',
  'new-delhi': 'DL',
  chennai: 'TN',
  hyderabad: 'TG',
  kolkata: 'WB',
};

export type GeneratedInstitution = {
  slug: string;
  name: string;
  type: 'HOSPITAL' | 'CLINIC' | 'DIAGNOSTIC_CENTRE' | 'PHYSIOTHERAPY_CENTRE';
  city: string;
  locality: string;
  departments: string[];
  facilities: string[];
  phone: string;
};

export const GENERATED_INSTITUTIONS: GeneratedInstitution[] = [
  {
    slug: 'sample-city-care-hospital-bengaluru',
    name: 'City Care Hospital Example',
    type: 'HOSPITAL',
    city: 'bengaluru',
    locality: 'indiranagar',
    departments: ['CARDIOLOGY', 'EMERGENCY', 'PAEDIATRICS', 'RADIOLOGY'],
    facilities: ['ICU', 'EMERGENCY_24X7', 'PHARMACY', 'CT', 'AMBULANCE', 'PARKING'],
    phone: '+918000000101',
  },
  {
    slug: 'sample-lakeside-hospital-hyderabad',
    name: 'Lakeside Hospital Example',
    type: 'HOSPITAL',
    city: 'hyderabad',
    locality: 'banjara-hills',
    departments: ['GENERAL_MEDICINE', 'ORTHOPAEDICS', 'OBGYN', 'PATHOLOGY'],
    facilities: ['ICU', 'LAB', 'XRAY', 'MRI', 'WHEELCHAIR'],
    phone: '+918000000102',
  },
  {
    slug: 'sample-riverside-hospital-kolkata',
    name: 'Riverside General Hospital Example',
    type: 'HOSPITAL',
    city: 'kolkata',
    locality: 'salt-lake',
    departments: ['GENERAL_MEDICINE', 'GENERAL_SURGERY', 'EMERGENCY'],
    facilities: ['EMERGENCY_24X7', 'PHARMACY', 'LAB', 'AMBULANCE'],
    phone: '+918000000103',
  },
  {
    slug: 'sample-capital-heart-centre-new-delhi',
    name: 'Capital Heart Centre Example',
    type: 'HOSPITAL',
    city: 'new-delhi',
    locality: 'saket',
    departments: ['CARDIOLOGY', 'RADIOLOGY'],
    facilities: ['ICU', 'CT', 'PARKING'],
    phone: '+918000000104',
  },
  {
    slug: 'sample-family-health-clinic-chennai',
    name: 'Family Health Clinic Example',
    type: 'CLINIC',
    city: 'chennai',
    locality: 'adyar',
    departments: ['GENERAL_MEDICINE', 'PAEDIATRICS'],
    facilities: ['PHARMACY', 'WHEELCHAIR'],
    phone: '+918000000105',
  },
  {
    slug: 'sample-skin-and-care-clinic-mumbai',
    name: 'Skin and Care Clinic Example',
    type: 'CLINIC',
    city: 'mumbai',
    locality: 'bandra',
    departments: ['GENERAL_MEDICINE'],
    facilities: ['WHEELCHAIR'],
    phone: '+918000000106',
  },
  {
    slug: 'sample-wellness-clinic-pune',
    name: 'Wellness Clinic Example',
    type: 'CLINIC',
    city: 'pune',
    locality: 'kothrud',
    departments: ['GENERAL_MEDICINE', 'PHYSIOTHERAPY'],
    facilities: ['PARKING'],
    phone: '+918000000107',
  },
  {
    slug: 'sample-precise-diagnostics-mumbai',
    name: 'Precise Diagnostics Example',
    type: 'DIAGNOSTIC_CENTRE',
    city: 'mumbai',
    locality: 'andheri',
    departments: ['RADIOLOGY', 'PATHOLOGY'],
    facilities: ['LAB', 'XRAY', 'CT', 'MRI'],
    phone: '+918000000108',
  },
  {
    slug: 'sample-motion-physio-centre-bengaluru',
    name: 'Motion Physio Centre Example',
    type: 'PHYSIOTHERAPY_CENTRE',
    city: 'bengaluru',
    locality: 'jayanagar',
    departments: ['PHYSIOTHERAPY'],
    facilities: ['WHEELCHAIR', 'PARKING'],
    phone: '+918000000109',
  },
];

export type GeneratedProfessional = {
  slug: string;
  name: string;
  title: string;
  category: string;
  specialty: string;
  qualifications: { code: string; year: number }[];
  registration?: { authority: string; number: string; year: number };
  city: string;
  institutionSlug?: string;
  experienceFrom: number;
  /** Which demo state this profile shows. Labels are still backed by records the seed creates. */
  state: 'VERIFIED' | 'UNCLAIMED' | 'SUBMITTED';
};

const CITIES = Object.keys(LOCALITIES);

export function generateProfessionals(): GeneratedProfessional[] {
  const out: GeneratedProfessional[] = [];
  FIRST_NAMES.forEach((first, i) => {
    const [category, specialty, title, quals, authorityRule] = PROFILES[i % PROFILES.length]!;
    const city = CITIES[(i * 3) % CITIES.length]!;
    const stateCode = CITY_STATE[city]!;
    const authority =
      authorityRule === 'STATE'
        ? (STATE_COUNCIL[stateCode] ?? 'NMC')
        : authorityRule === 'NONE'
          ? undefined
          : authorityRule;
    const startYear = 1995 + ((i * 7) % 22);
    const isDoctor = category === 'RMP' || category === 'DENTAL' || category === 'AYUSH';
    const institution = GENERATED_INSTITUTIONS.find((inst) => inst.city === city);
    const n = String(i + 101).padStart(4, '0');
    out.push({
      slug: `sample-${isDoctor ? 'dr-' : ''}${first.toLowerCase()}-example-${specialty.toLowerCase().replace(/_/g, '-')}-${city}`,
      name: `${isDoctor ? 'Dr. ' : ''}${first} Example`,
      title,
      category,
      specialty,
      qualifications: quals.map((code, q) => ({ code, year: startYear + q * 3 })),
      registration: authority
        ? { authority, number: `SAMPLE-${authority}-${n}`, year: startYear }
        : undefined,
      city,
      institutionSlug: i % 3 === 2 ? undefined : institution?.slug,
      experienceFrom: startYear,
      state: !authority ? 'SUBMITTED' : i % 4 === 1 ? 'UNCLAIMED' : 'VERIFIED',
    });
  });
  return out;
}
