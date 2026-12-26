import { describe, expect, it } from 'vitest';
import { areaFromAddress, careOf, CARES } from './care';
import {
  areaLinks,
  buildPlaces,
  canonicalPlace,
  pick,
  placeLandingPages,
  type PlaceRow,
  topicLinks,
} from './place-index';

const care = (name: string, type = 'CLINIC', departments: string[] = []) =>
  careOf({ name, type, departments });

describe('careOf', () => {
  it('uses the type, the name and the departments', () => {
    expect(care('Smile Studio', 'DENTAL_CLINIC')).toEqual(['dental-clinics']);
    expect(care('Dr Rao Skin & Hair Clinic')).toEqual(['skin-clinics', 'hair-clinics']);
    expect(care('City Hospital', 'HOSPITAL', ['cardiology'])).toEqual(['heart-clinics']);
    expect(care('𝗗𝗿 𝗣𝗮𝘁𝗲𝗹 𝗢𝗿𝘁𝗵𝗼𝗽𝗲𝗱𝗶𝗰 𝗛𝗼𝘀𝗽𝗶𝘁𝗮𝗹', 'HOSPITAL')).toEqual(['orthopaedic-clinics']);
  });

  it('does not guess', () => {
    expect(care("Dr Mehta's Clinic")).toEqual([]);
    expect(care('Centre for Patient Care')).not.toContain('ent-clinics');
    expect(care('Paediatric Dentist', 'DENTAL_CLINIC')).toEqual(['dental-clinics']);
    expect(care('Blossom Hair Salon')).toEqual([]);
  });

  it('keeps ambulances and blood banks out of medical care pages', () => {
    expect(care('Cardiac Ambulance Service', 'HOSPITAL')).toEqual(['ambulance-services']);
    expect(care('Red Cross Blood Bank', 'HOSPITAL')).toEqual(['blood-banks']);
  });

  it('has unique URL segments that do not clash with fixed ones', () => {
    const slugs = CARES.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs).not.toContain('hospitals');
    expect(slugs).not.toContain('clinics');
  });
});

describe('areaFromAddress', () => {
  it.each([
    ['Aston, 302, Lokhandwala Rd, Shastri Nagar, Andheri West', 'Mumbai', 'Andheri West'],
    ['Shop 4, Sahayog Nagar, Andheri West, Andheri', 'Mumbai', 'Andheri West'],
    ['Ground Floor, 15th Rd, Bandra West, W', 'Mumbai', 'Bandra West'],
    ['1/B, 4-8-138, Attapur, Hyderabad', 'Hyderabad', 'Attapur'],
    ['12, Linking Rd, Santacruz (West)', 'Mumbai', 'Santacruz West'],
    ['Postal Colony, Wakad, Pune', 'Pimpri-Chinchwad', 'Wakad'],
  ])('%s', (line, city, area) => expect(areaFromAddress(line, city)).toBe(area));

  it.each([
    ['717, Infinity Tower, near Ayurvedic College', 'Surat'],
    ['3, Dr Gopalrao Deshmukh Marg', 'Mumbai'],
    ['Andheri West', 'Mumbai'],
    ['12, Mumbai', 'Mumbai'],
  ])('is null for %s', (line, city) => expect(areaFromAddress(line, city)).toBeNull());
});

let n = 0;
const rows = (count: number, areaName: string | null, name = 'Dental Clinic'): PlaceRow[] =>
  Array.from({ length: count }, () => ({
    id: String(++n),
    name: `${name} ${n}`,
    type: 'CLINIC',
    claimed: false,
    website: false,
    updatedAt: new Date('2026-12-01'),
    citySlug: 'mumbai',
    cityName: 'Mumbai',
    stateName: 'Maharashtra',
    postalCode: '400053',
    areaName,
    departments: [],
  }));

describe('place index', () => {
  it('groups East and West, and folds an area that is nearly all one side', () => {
    const c = buildPlaces([
      ...rows(12, 'Andheri West'),
      ...rows(6, 'Andheri East', 'Skin Clinic'),
      ...rows(20, 'Bandra West'),
      ...rows(1, 'Bandra East'),
    ]).get('mumbai')!;
    expect(c.areas.get('andheri')!.count).toBe(18);
    expect(c.aliases.get('bandra')).toBe('bandra-west');
    expect(c.areas.has('bandra')).toBe(false);
    // Every dental clinic in Andheri is in Andheri West, so that is the page to index.
    expect(canonicalPlace(c, 'andheri', 'dental-clinics').area).toBe('andheri-west');
    expect(canonicalPlace(c, 'andheri').area).toBe('andheri');
    expect(areaLinks(c, 'dental-clinics').map((a) => a.slug)).toEqual([
      'bandra-west',
      'andheri-west',
    ]);
  });

  it('counts a listing with two branches in one city once', () => {
    const [a] = rows(1, 'Powai');
    const c = buildPlaces([a!, { ...a!, areaName: 'Juhu' }]).get('mumbai')!;
    expect(pick(c, {})).toHaveLength(1);
    expect(pick(c, { area: 'juhu' })).toHaveLength(1);
  });

  it('only publishes pages with enough listings, and no two with the same list', () => {
    const cities = buildPlaces([...rows(5, 'Powai'), ...rows(4, 'Juhu', 'Skin Clinic')]);
    const paths = placeLandingPages(cities).map((p) => p.path);
    expect(paths).toEqual(['/locations/mumbai/dental-clinics/', '/locations/mumbai/powai/']);
    expect(topicLinks(cities.get('mumbai')!).map((t) => t.slug)).toEqual([
      'clinics',
      'dental-clinics',
    ]);
  });
});
