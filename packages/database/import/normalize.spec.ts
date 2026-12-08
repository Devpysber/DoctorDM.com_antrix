import { describe, expect, it } from 'vitest';
import {
  classify,
  cleanListingName,
  looksLikeIndividual,
  nameSimilarity,
  normalizeListing,
  normalizePhone,
  normalizeWebsite,
  parseIndianAddressTail,
  stateFromPin,
} from './normalize';
import { googleCidRef } from './readers';

describe('cleanListingName', () => {
  it('cuts keyword stuffing after a pipe', () => {
    expect(
      cleanListingName(
        'Dr.Kunal Sayani | Best Plastic Surgeon in Mumbai, Gynecomastia, Rhinoplasty',
      ),
    ).toBe('Dr.Kunal Sayani');
  });
  it('drops a trailing advert and decorations', () => {
    expect(cleanListingName('✅Skinwood Aesthetics - Best Skin Clinic in Mumbai')).toBe(
      'Skinwood Aesthetics',
    );
  });
  it('handles separators without spaces', () => {
    expect(cleanListingName('Dr. Apurva Samant-Best plastic surgeon|Hair transplant')).toBe(
      'Dr. Apurva Samant',
    );
    expect(
      cleanListingName('Inaysha Laser Skin Care Clinic—Rich and Famous Celebrity Clinic'),
    ).toBe('Inaysha Laser Skin Care Clinic');
  });
  it('drops comma adverts and stray quotes or asterisks', () => {
    expect(
      cleanListingName(
        "*Dr.Ankur Jain – Mumbai Sugar & Heart Clinic*, Mumbai's Best MD Physician,Cardio",
      ),
    ).toBe('Dr.Ankur Jain – Mumbai Sugar & Heart Clinic');
    expect(cleanListingName("'Skinfinitii Aesthetic skin amd laser clinic")).toBe(
      'Skinfinitii Aesthetic skin amd laser clinic',
    );
  });
  it('keeps ordinary names unchanged', () => {
    expect(cleanListingName('Dr Vrushni’s Women’s Care & Fertility Clinic')).toBe(
      'Dr Vrushni’s Women’s Care & Fertility Clinic',
    );
  });
});

describe('normalizePhone', () => {
  it.each([
    ['098676 70762', '+919867670762'],
    ['080 6927 0035', '+918069270035'],
    ['+91 98330 80689', '+919833080689'],
    ['1800 268 4000', '1800 268 4000'],
    ['12345', null],
    ['', null],
  ])('%s → %s', (raw, out) => expect(normalizePhone(raw)).toBe(out));
});

describe('normalizeWebsite', () => {
  it('strips tracking parameters', () => {
    expect(
      normalizeWebsite('https://progenesisivf.com/?utm_source=gmb&utm_medium=organic'),
    ).toEqual({
      url: 'https://progenesisivf.com',
      domain: 'progenesisivf.com',
    });
  });
  it('takes the first of several URLs and ignores social links', () => {
    expect(normalizeWebsite('https://a.example.in/x,https://b.example.in')?.domain).toBe(
      'a.example.in',
    );
    expect(normalizeWebsite('https://www.facebook.com/someclinic')).toBeNull();
  });
});

describe('address and state', () => {
  it('reads city, state and PIN from the tail', () => {
    expect(
      parseIndianAddressTail('Shop 2, Girnar Galaxy, Malad West, Mumbai, Maharashtra 400064'),
    ).toEqual({
      line: 'Shop 2, Girnar Galaxy, Malad West',
      city: 'Mumbai',
      stateLabel: 'Maharashtra',
      pin: '400064',
    });
    expect(
      parseIndianAddressTail('Mahalaxmi Chamber, Mahalaxmi Mandir Marg, Mumbai, MH 400026').city,
    ).toBe('Mumbai');
  });
  it('maps PIN prefixes to states', () => {
    expect(stateFromPin('400049')?.code).toBe('MH');
    expect(stateFromPin('403001')?.code).toBe('GA');
    expect(stateFromPin('500001')?.code).toBe('TG');
    expect(stateFromPin('110096')?.code).toBe('DL');
  });
});

describe('classify', () => {
  it('keeps healthcare and drops other businesses', () => {
    expect(classify('Dentist Mumbai', 'Kids Dental care')).toBe('DENTAL_CLINIC');
    expect(classify('Multi-specialty Hospitals', 'Lilavati Hospital')).toBe('HOSPITAL');
    expect(classify('Hydrafacial clinic in 400001', 'Luxur Thai Spa')).toBeNull();
    expect(classify('Health Insurance Companies', 'Star Health')).toBeNull();
    expect(classify('Real estate', 'Nahar Group')).toBeNull();
    // "Day-care Clinics" searches return children's day care centres too.
    expect(classify('Day-care Clinics', 'Little Champs Day Care centre')).toBeNull();
    expect(classify('Day-care Clinics', 'Shishoo Care Clinic and Vaccination Center')).toBe(
      'CLINIC',
    );
    expect(classify('Home Healthcare Services', 'Mumbai Wellness Centre')).toBeNull();
    expect(classify('Skin clinic', 'Dr Pooja Skin Clinic')).toBe('CLINIC');
  });
  it('flags single-doctor listing names', () => {
    expect(looksLikeIndividual('Dr. Ravindra L. Yadav')).toBe(true);
    expect(looksLikeIndividual("DR. SHRADDHA'S CLINIC")).toBe(false);
  });
});

describe('normalizeListing', () => {
  const base = {
    category: 'General Physicians',
    name: 'Dr. Anantpal Singh',
    address: 'Creado Apartments, 7, Juhu Rd, Market, Juhu, Mumbai, Maharashtra 400049',
    phone: '093222 45341',
  };
  it('produces a complete Indian listing', () => {
    const r = normalizeListing(base);
    expect(r.ok && r.listing).toMatchObject({
      cityName: 'Mumbai',
      stateCode: 'MH',
      postalCode: '400049',
      phone: '+919322245341',
      type: 'CLINIC',
      looksLikeIndividual: true,
    });
  });
  it('skips listings outside India', () => {
    expect(
      normalizeListing({ ...base, address: 'Marasi Drive - Dubai - United Arab Emirates' }),
    ).toEqual({ ok: false, reason: 'OUTSIDE_INDIA' });
  });
  it('uses the city column when the address has no state', () => {
    const r = normalizeListing({
      ...base,
      address: 'Near station, Andheri 400053',
      city: 'Mumbai',
    });
    expect(r.ok && r.listing.cityName).toBe('Mumbai');
  });
  it('takes the metro city from the PIN when the address ends in a locality', () => {
    const delhi = normalizeListing({ ...base, address: 'B-12, Sector 7, Rohini, Delhi, 110085' });
    expect(delhi.ok && delhi.listing).toMatchObject({ cityName: 'New Delhi', stateCode: 'DL' });
    const mumbai = normalizeListing({ ...base, address: 'Shop 4, Kurla West, Maharashtra 400070' });
    expect(mumbai.ok && mumbai.listing.cityName).toBe('Mumbai');
    const sec = normalizeListing({ ...base, address: 'SD Road, Secunderabad, Telangana 500003' });
    expect(sec.ok && sec.listing.cityName).toBe('Secunderabad');
  });
  it('skips rows without a PIN code instead of guessing', () => {
    expect(
      normalizeListing({ ...base, address: 'Yashwant Niwas, M Karve Road, Thane, MH' }),
    ).toEqual({ ok: false, reason: 'NO_POSTAL_CODE' });
  });
});

describe('ids and similarity', () => {
  it('rejects Excel-mangled Google CIDs', () => {
    expect(googleCidRef('9482668215915827986')).toBe('google-cid:9482668215915827986');
    expect(googleCidRef('9.203E+18')).toBeUndefined();
  });
  it('scores near-identical names high', () => {
    expect(nameSimilarity('envi aesthetics', 'envi aesthetics juhu')).toBeGreaterThan(0.6);
    expect(nameSimilarity('envi aesthetics', 'kids dental care')).toBeLessThan(0.2);
  });
});
