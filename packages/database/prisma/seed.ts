/* eslint-disable no-console -- CLI script: progress output is intended. */
/**
 * Development seed.
 *
 * 1. Reference data (taxonomies, authorities, verification sources, roles and permissions)
 *    is upserted, so the seed can run any number of times.
 * 2. Sample directory records are created once. Every sample record:
 *      - has a name starting with "[SAMPLE]",
 *      - has is_sample = true,
 *      - uses registration numbers starting with "SAMPLE-",
 *      - is linked to the SAMPLE data source.
 *    They are not real people or institutions and must never reach production.
 *
 * The seed refuses to run when NODE_ENV=production.
 * Set SEED_SAMPLE_DATA=false to load reference data only.
 * To rebuild sample data from scratch run `pnpm db:reset` (drops and recreates the dev database).
 */
import { formatClaimReference } from '@doctordm/shared';
import { normalizeRegistrationNumber } from '@doctordm/validation';
import { config } from 'dotenv';
import path from 'node:path';
import { createPrismaClient } from '../src/client';
import type { PrismaClient } from '../src/generated/prisma/client';
import {
  CITIES,
  DEPARTMENTS,
  FACILITIES,
  LOCALITIES,
  PERMISSIONS,
  PLANS,
  PROFESSIONAL_CATEGORIES,
  QUALIFICATIONS,
  REGISTRATION_AUTHORITIES,
  ROLES,
  SPECIALTIES,
  STATES,
  VERIFICATION_SOURCES,
} from './seed-data/reference';
import { GENERATED_INSTITUTIONS, generateProfessionals } from './seed-data/samples';

config({ path: path.resolve(__dirname, '../../../.env'), quiet: true });

export const SAMPLE_PREFIX = '[SAMPLE]';
/** Sample users can never log in: this is not a valid argon2 hash. */
const NO_LOGIN_HASH = '!sample-account-no-login';

type Ids = Record<string, string>;

export async function seedReference(prisma: PrismaClient) {
  const country = await prisma.country.upsert({
    where: { isoCode: 'IN' },
    update: { name: 'India' },
    create: { isoCode: 'IN', name: 'India' },
  });

  const categories: Ids = {};
  for (const [i, c] of PROFESSIONAL_CATEGORIES.entries()) {
    const row = await prisma.professionalCategory.upsert({
      where: { code: c.code },
      update: { name: c.name, slug: c.slug, sortOrder: i },
      create: { code: c.code, name: c.name, slug: c.slug, sortOrder: i },
    });
    categories[c.code] = row.id;
  }

  const states: Ids = {};
  for (const s of STATES) {
    const row = await prisma.state.upsert({
      where: { countryId_code: { countryId: country.id, code: s.code } },
      update: { name: s.name, slug: s.slug },
      create: { countryId: country.id, code: s.code, name: s.name, slug: s.slug },
    });
    states[s.code] = row.id;
  }

  const cities: Ids = {};
  for (const c of CITIES) {
    const row = await prisma.city.upsert({
      where: { slug: c.slug },
      update: { name: c.name, latitude: c.lat, longitude: c.lng },
      create: {
        stateId: states[c.state]!,
        name: c.name,
        slug: c.slug,
        latitude: c.lat,
        longitude: c.lng,
      },
    });
    cities[c.slug] = row.id;
  }

  const localities: Ids = {};
  for (const [citySlug, list] of Object.entries(LOCALITIES)) {
    for (const l of list) {
      const row = await prisma.locality.upsert({
        where: { cityId_slug: { cityId: cities[citySlug]!, slug: l.slug } },
        update: { name: l.name, postalCode: l.postalCode },
        create: { cityId: cities[citySlug]!, name: l.name, slug: l.slug, postalCode: l.postalCode },
      });
      localities[`${citySlug}/${l.slug}`] = row.id;
    }
  }

  const authorities: Ids = {};
  for (const a of REGISTRATION_AUTHORITIES) {
    const data = {
      name: a.name,
      shortName: a.shortName,
      countryId: country.id,
      stateId: a.state ? states[a.state]! : null,
    };
    const row = await prisma.registrationAuthority.upsert({
      where: { code: a.code },
      update: data,
      create: { code: a.code, ...data },
    });
    authorities[a.code] = row.id;
    for (const cat of a.categories) {
      await prisma.registrationAuthorityCategory.upsert({
        where: { authorityId_categoryId: { authorityId: row.id, categoryId: categories[cat]! } },
        update: {},
        create: { authorityId: row.id, categoryId: categories[cat]! },
      });
    }
  }

  const qualifications: Ids = {};
  for (const q of QUALIFICATIONS) {
    const data = {
      name: q.name,
      abbreviation: q.abbreviation,
      level: q.level,
      categoryId: categories[q.category]!,
    };
    const row = await prisma.qualification.upsert({
      where: { code: q.code },
      update: data,
      create: { code: q.code, ...data },
    });
    qualifications[q.code] = row.id;
  }

  const specialties: Ids = {};
  for (const s of SPECIALTIES) {
    const data = {
      name: s.name,
      slug: s.slug,
      synonyms: [...s.synonyms],
      categoryId: categories[s.category]!,
    };
    const row = await prisma.specialty.upsert({
      where: { code: s.code },
      update: data,
      create: { code: s.code, ...data },
    });
    specialties[s.code] = row.id;
  }

  const departments: Ids = {};
  for (const [code, name] of DEPARTMENTS) {
    const slug = code.toLowerCase().replace(/_/g, '-');
    const row = await prisma.department.upsert({
      where: { code },
      update: { name, slug },
      create: { code, name, slug },
    });
    departments[code] = row.id;
  }

  const facilities: Ids = {};
  for (const [code, name] of FACILITIES) {
    const row = await prisma.facility.upsert({
      where: { code },
      update: { name },
      create: { code, name },
    });
    facilities[code] = row.id;
  }

  const sources: Ids = {};
  for (const s of VERIFICATION_SOURCES) {
    const data = {
      name: s.name,
      kind: s.kind,
      authorityId: s.authority ? authorities[s.authority]! : null,
    };
    const row = await prisma.verificationSource.upsert({
      where: { code: s.code },
      update: data,
      create: { code: s.code, ...data },
    });
    sources[s.code] = row.id;
  }

  const sampleDataSource = await prisma.dataSource.upsert({
    where: { code: 'SAMPLE' },
    update: {},
    create: {
      code: 'SAMPLE',
      name: `${SAMPLE_PREFIX} Development sample data`,
      kind: 'SAMPLE',
      licenceNotes: 'Invented for local development and tests. Not real people or institutions.',
    },
  });

  const permissions: Ids = {};
  for (const [code, description] of PERMISSIONS) {
    const row = await prisma.permission.upsert({
      where: { code },
      update: { description },
      create: { code, description },
    });
    permissions[code] = row.id;
  }

  for (const plan of PLANS) {
    const data = { ...plan, features: [...plan.features] };
    await prisma.plan.upsert({ where: { code: plan.code }, update: data, create: data });
  }

  const roles: Ids = {};
  for (const [code, role] of Object.entries(ROLES)) {
    const row = await prisma.role.upsert({
      where: { code },
      update: { name: role.name },
      create: { code, name: role.name },
    });
    roles[code] = row.id;
    const granted = role.permissions === 'ALL' ? Object.keys(permissions) : role.permissions;
    for (const p of granted) {
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: row.id, permissionId: permissions[p]! } },
        update: {},
        create: { roleId: row.id, permissionId: permissions[p]! },
      });
    }
  }

  return {
    countryId: country.id,
    states,
    cities,
    localities,
    categories,
    authorities,
    qualifications,
    specialties,
    departments,
    facilities,
    sources,
    roles,
    sampleDataSourceId: sampleDataSource.id,
  };
}

type Reference = Awaited<ReturnType<typeof seedReference>>;

export async function seedSamples(prisma: PrismaClient, ref: Reference) {
  const existing = await prisma.professional.count({ where: { isSample: true } });
  if (existing > 0) {
    // Core sample set exists. Add the generated set if an older seed created only the core set.
    const generated = await prisma.institution.findUnique({
      where: { slug: GENERATED_INSTITUTIONS[0]!.slug },
    });
    const reviewer = await prisma.user.findUnique({
      where: { email: 'sample.reviewer@example.test' },
    });
    if (!generated && reviewer) {
      await seedGeneratedSamples(prisma, ref, reviewer.id, new Date());
      console.log('Added the generated sample set.');
      return;
    }
    console.log(
      `Sample data already present (${existing} sample professionals); skipping. Use pnpm db:reset to rebuild.`,
    );
    return;
  }

  const now = new Date();
  const recordSource = {
    dataSourceId: ref.sampleDataSourceId,
    collectedAt: now,
    sourceReference: 'seed',
  };
  const cityState = (slug: string) => {
    const city = CITIES.find((c) => c.slug === slug)!;
    return {
      cityId: ref.cities[slug]!,
      stateId: ref.states[city.state]!,
      countryId: ref.countryId,
      lat: city.lat,
      lng: city.lng,
    };
  };
  const address = (slug: string, line1: string, postalCode: string, dLat = 0, dLng = 0) => {
    const c = cityState(slug);
    return prisma.address.create({
      data: {
        line1: `${SAMPLE_PREFIX} ${line1}`,
        cityId: c.cityId,
        stateId: c.stateId,
        countryId: c.countryId,
        postalCode,
        latitude: c.lat + dLat,
        longitude: c.lng + dLng,
      },
    });
  };

  // ── Institutions ──────────────────────────────────────────────────────────────
  const hospital = await prisma.institution.create({
    data: {
      slug: 'sample-example-multispeciality-hospital',
      name: `${SAMPLE_PREFIX} Example Multispeciality Hospital`,
      type: 'HOSPITAL',
      about: 'Sample institution for local development. Not a real hospital.',
      isSample: true,
      recordSources: { create: recordSource },
    },
  });
  const mumbaiAddress = await address('mumbai', '1 Example Road', '400001', 0.01, 0.01);
  const puneAddress = await address('pune', '2 Example Lane', '411001', 0.01, 0.01);
  const hospitalMain = await prisma.institutionBranch.create({
    data: {
      institutionId: hospital.id,
      name: 'Mumbai (main)',
      slug: 'mumbai',
      isMain: true,
      addressId: mumbaiAddress.id,
    },
  });
  const hospitalPune = await prisma.institutionBranch.create({
    data: { institutionId: hospital.id, name: 'Pune', slug: 'pune', addressId: puneAddress.id },
  });
  await prisma.institutionDepartment.createMany({
    data: [
      { institutionId: hospital.id, departmentId: ref.departments.CARDIOLOGY! },
      { institutionId: hospital.id, departmentId: ref.departments.GENERAL_MEDICINE! },
      {
        institutionId: hospital.id,
        branchId: hospitalMain.id,
        departmentId: ref.departments.EMERGENCY!,
      },
      {
        institutionId: hospital.id,
        branchId: hospitalPune.id,
        departmentId: ref.departments.ORTHOPAEDICS!,
      },
    ],
  });
  await prisma.institutionFacility.createMany({
    data: [
      { institutionId: hospital.id, facilityId: ref.facilities.PHARMACY! },
      { institutionId: hospital.id, branchId: hospitalMain.id, facilityId: ref.facilities.ICU! },
      { institutionId: hospital.id, branchId: hospitalMain.id, facilityId: ref.facilities.MRI! },
      { institutionId: hospital.id, branchId: hospitalPune.id, facilityId: ref.facilities.XRAY! },
    ],
  });

  const clinic = await prisma.institution.create({
    data: {
      slug: 'sample-example-dental-clinic',
      name: `${SAMPLE_PREFIX} Example Dental Clinic`,
      type: 'DENTAL_CLINIC',
      about: 'Sample institution for local development. Not a real clinic.',
      isSample: true,
      recordSources: { create: recordSource },
    },
  });
  const blrAddress = await address('bengaluru', '3 Example Street', '560001', 0.01, 0.01);
  const clinicMain = await prisma.institutionBranch.create({
    data: {
      institutionId: clinic.id,
      name: 'Bengaluru',
      slug: 'bengaluru',
      isMain: true,
      addressId: blrAddress.id,
    },
  });
  await prisma.institutionDepartment.create({
    data: { institutionId: clinic.id, departmentId: ref.departments.DENTAL! },
  });

  // ── Professionals ─────────────────────────────────────────────────────────────
  type SampleProfessional = {
    slug: string;
    name: string;
    title: string;
    category: string;
    registration?: { authority: string; number: string; year: number };
    qualifications: { code: string; year: number }[];
    specialties: { code: string; primary: boolean }[];
    affiliation?: { institutionId: string; branchId: string; department?: string; role: string };
  };
  const people: SampleProfessional[] = [
    {
      slug: 'sample-dr-asha-example-cardiology-mumbai',
      name: 'Dr. Asha Example',
      title: 'Consultant Cardiologist',
      category: 'RMP',
      registration: { authority: 'MMC', number: 'SAMPLE-MMC-0001', year: 2010 },
      qualifications: [
        { code: 'MBBS', year: 2009 },
        { code: 'MD', year: 2013 },
        { code: 'DM', year: 2016 },
      ],
      specialties: [{ code: 'CARDIO', primary: true }],
      affiliation: {
        institutionId: hospital.id,
        branchId: hospitalMain.id,
        department: 'CARDIOLOGY',
        role: 'Consultant',
      },
    },
    {
      slug: 'sample-dr-ravi-example-general-medicine-pune',
      name: 'Dr. Ravi Example',
      title: 'Physician',
      category: 'RMP',
      registration: { authority: 'NMC', number: 'SAMPLE-NMC-0002', year: 2012 },
      qualifications: [
        { code: 'MBBS', year: 2011 },
        { code: 'MD', year: 2015 },
      ],
      specialties: [{ code: 'GEN_MED', primary: true }],
      affiliation: {
        institutionId: hospital.id,
        branchId: hospitalPune.id,
        department: 'GENERAL_MEDICINE',
        role: 'Physician',
      },
    },
    {
      slug: 'sample-dr-meera-example-dentist-bengaluru',
      name: 'Dr. Meera Example',
      title: 'Dental Surgeon',
      category: 'DENTAL',
      registration: { authority: 'DCI', number: 'SAMPLE-DCI-0003', year: 2015 },
      qualifications: [
        { code: 'BDS', year: 2014 },
        { code: 'MDS', year: 2018 },
      ],
      specialties: [
        { code: 'ORTHODONT', primary: true },
        { code: 'GEN_DENT', primary: false },
      ],
      affiliation: {
        institutionId: clinic.id,
        branchId: clinicMain.id,
        department: 'DENTAL',
        role: 'Orthodontist',
      },
    },
    {
      slug: 'sample-kiran-example-physiotherapist-mumbai',
      name: 'Kiran Example',
      title: 'Physiotherapist',
      category: 'PHYSIO',
      qualifications: [{ code: 'BPT', year: 2019 }],
      specialties: [{ code: 'PHYSIOTHERAPY', primary: true }],
    },
  ];

  const professionals: Ids = {};
  const registrations: Ids = {};
  for (const p of people) {
    const professional = await prisma.professional.create({
      data: {
        slug: p.slug,
        fullName: `${SAMPLE_PREFIX} ${p.name}`,
        professionalTitle: p.title,
        categoryId: ref.categories[p.category]!,
        about: 'Sample profile for local development. Not a real person.',
        isSample: true,
        recordSources: { create: recordSource },
      },
    });
    professionals[p.slug] = professional.id;

    if (p.registration) {
      const reg = await prisma.professionalRegistration.create({
        data: {
          professionalId: professional.id,
          authorityId: ref.authorities[p.registration.authority]!,
          registrationNumber: p.registration.number,
          registrationNumberNormalized: normalizeRegistrationNumber(p.registration.number),
          registrationYear: p.registration.year,
        },
      });
      registrations[p.slug] = reg.id;
    }

    const quals: Ids = {};
    for (const q of p.qualifications) {
      const row = await prisma.professionalQualification.create({
        data: {
          professionalId: professional.id,
          qualificationId: ref.qualifications[q.code]!,
          completionYear: q.year,
        },
      });
      quals[q.code] = row.id;
    }
    for (const s of p.specialties) {
      await prisma.professionalSpecialty.create({
        data: {
          professionalId: professional.id,
          specialtyId: ref.specialties[s.code]!,
          isPrimary: s.primary,
        },
      });
    }
    if (p.affiliation) {
      await prisma.professionalInstitution.create({
        data: {
          professionalId: professional.id,
          institutionId: p.affiliation.institutionId,
          branchId: p.affiliation.branchId,
          departmentId: p.affiliation.department
            ? ref.departments[p.affiliation.department]!
            : null,
          role: p.affiliation.role,
          status: 'PROPOSED_BY_PROFESSIONAL',
          isPrimary: true,
        },
      });
    }
  }

  // ── Sample accounts (cannot log in) ────────────────────────────────────────────
  const reviewer = await prisma.user.create({
    data: {
      email: 'sample.reviewer@example.test',
      passwordHash: NO_LOGIN_HASH,
      roles: { create: { roleId: ref.roles.VERIFICATION_EXECUTIVE! } },
    },
  });
  const claimant = await prisma.user.create({
    data: { email: 'sample.claimant@example.test', passwordHash: NO_LOGIN_HASH },
  });

  // A claim under review for Dr. Asha Example.
  const asha = professionals['sample-dr-asha-example-cardiology-mumbai']!;
  const [row] = await prisma.$queryRaw<
    { seq: bigint }[]
  >`SELECT nextval('claim_reference_seq') AS seq`;
  const reference = formatClaimReference(now.getUTCFullYear(), Number(row!.seq));
  await prisma.claim.create({
    data: {
      reference,
      type: 'PROFESSIONAL',
      professionalId: asha,
      claimantUserId: claimant.id,
      status: 'UNDER_REVIEW',
      submittedFullName: `${SAMPLE_PREFIX} Asha Example`,
      submittedEmail: claimant.email,
      submittedMobile: '+919999900001',
      submittedCity: 'Mumbai',
      registrationAuthorityId: ref.authorities.MMC!,
      submittedRegistrationNumber: 'SAMPLE-MMC-0001',
      declarationAcceptedAt: now,
      privacyNoticeAcceptedAt: now,
      contactVerifiedAt: now,
      submittedAt: now,
    },
  });
  await prisma.professional.update({
    where: { id: asha },
    data: { verificationLabel: 'CLAIM_UNDER_REVIEW' },
  });

  // A sample registration check for Dr. Ravi Example, recorded against the SAMPLE source.
  const ravi = 'sample-dr-ravi-example-general-medicine-pune';
  await prisma.verificationRecord.create({
    data: {
      registrationId: registrations[ravi]!,
      sourceId: ref.sources.SAMPLE_SOURCE!,
      sourceReference: 'seed',
      scope: ['registration_number', 'name', 'authority'],
      result: 'CONFIRMED',
      reviewerId: reviewer.id,
      checkedAt: now,
      notes: `${SAMPLE_PREFIX} Not a real verification. Development data only.`,
    },
  });
  await prisma.professional.update({
    where: { id: professionals[ravi]! },
    data: { verificationLabel: 'REGISTRATION_VERIFIED', lastVerifiedAt: now },
  });

  await seedGeneratedSamples(prisma, ref, reviewer.id, now);

  console.log(
    `Created sample data: ${2 + GENERATED_INSTITUTIONS.length} institutions, ${people.length + generateProfessionals().length} professionals, 1 claim (${reference}).`,
  );
}

/** A larger generated [SAMPLE] set so directory pages have enough to show. */
async function seedGeneratedSamples(
  prisma: PrismaClient,
  ref: Reference,
  reviewerId: string,
  now: Date,
) {
  const recordSource = {
    dataSourceId: ref.sampleDataSourceId,
    collectedAt: now,
    sourceReference: 'seed:generated',
  };
  const institutionBranch: Record<string, { institutionId: string; branchId: string }> = {};

  for (const [i, inst] of GENERATED_INSTITUTIONS.entries()) {
    const cityRef = CITIES.find((c) => c.slug === inst.city)!;
    const loc = LOCALITIES[inst.city]!.find((l) => l.slug === inst.locality)!;
    const address = await prisma.address.create({
      data: {
        line1: `${SAMPLE_PREFIX} ${10 + i} Example Avenue`,
        localityId: ref.localities[`${inst.city}/${loc.slug}`]!,
        cityId: ref.cities[inst.city]!,
        stateId: ref.states[cityRef.state]!,
        countryId: ref.countryId,
        postalCode: loc.postalCode,
        latitude: cityRef.lat + loc.dLat,
        longitude: cityRef.lng + loc.dLng,
      },
    });
    const institution = await prisma.institution.create({
      data: {
        slug: inst.slug,
        name: `${SAMPLE_PREFIX} ${inst.name}`,
        type: inst.type,
        about: 'Sample institution for local development. Not a real healthcare provider.',
        isSample: true,
        lastVerifiedAt: i % 2 === 0 ? now : null,
        verificationLabel: i % 2 === 0 ? 'PARTIALLY_VERIFIED' : 'PROFILE_UNCLAIMED',
        recordSources: { create: recordSource },
      },
    });
    const branch = await prisma.institutionBranch.create({
      data: {
        institutionId: institution.id,
        name: loc.name,
        slug: loc.slug,
        isMain: true,
        addressId: address.id,
        phone: inst.phone,
        operatingHours:
          inst.type === 'HOSPITAL'
            ? { open24x7: true }
            : { 'mon-sat': '09:00-20:00', sun: 'closed' },
      },
    });
    institutionBranch[inst.slug] = { institutionId: institution.id, branchId: branch.id };
    await prisma.institutionDepartment.createMany({
      data: inst.departments.map((d) => ({
        institutionId: institution.id,
        departmentId: ref.departments[d]!,
      })),
    });
    await prisma.institutionFacility.createMany({
      data: inst.facilities.map((f) => ({
        institutionId: institution.id,
        facilityId: ref.facilities[f]!,
      })),
    });
    if (i % 2 === 0) {
      await prisma.verificationRecord.create({
        data: {
          branchId: branch.id,
          sourceId: ref.sources.SAMPLE_SOURCE!,
          sourceReference: 'seed:generated',
          scope: ['name', 'address'],
          result: 'CONFIRMED',
          reviewerId,
          checkedAt: now,
          notes: `${SAMPLE_PREFIX} Not a real verification. Development data only.`,
        },
      });
    }
  }

  for (const p of generateProfessionals()) {
    const professional = await prisma.professional.create({
      data: {
        slug: p.slug,
        fullName: `${SAMPLE_PREFIX} ${p.name}`,
        professionalTitle: p.title,
        categoryId: ref.categories[p.category]!,
        about: 'Sample profile for local development. Not a real person.',
        isSample: true,
        verificationLabel:
          p.state === 'VERIFIED'
            ? 'REGISTRATION_VERIFIED'
            : p.state === 'SUBMITTED'
              ? 'INFORMATION_SUBMITTED'
              : 'PROFILE_UNCLAIMED',
        lastVerifiedAt: p.state === 'VERIFIED' ? now : null,
        recordSources: { create: recordSource },
      },
    });
    for (const q of p.qualifications) {
      await prisma.professionalQualification.create({
        data: {
          professionalId: professional.id,
          qualificationId: ref.qualifications[q.code]!,
          completionYear: q.year,
        },
      });
    }
    await prisma.professionalSpecialty.create({
      data: {
        professionalId: professional.id,
        specialtyId: ref.specialties[p.specialty]!,
        isPrimary: true,
      },
    });
    if (p.registration) {
      const reg = await prisma.professionalRegistration.create({
        data: {
          professionalId: professional.id,
          authorityId: ref.authorities[p.registration.authority]!,
          registrationNumber: p.registration.number,
          registrationNumberNormalized: normalizeRegistrationNumber(p.registration.number),
          registrationYear: p.registration.year,
          status: p.state === 'VERIFIED' ? 'ACTIVE' : 'UNKNOWN',
          verifiedAt: p.state === 'VERIFIED' ? now : null,
        },
      });
      if (p.state === 'VERIFIED') {
        await prisma.verificationRecord.create({
          data: {
            registrationId: reg.id,
            sourceId: ref.sources.SAMPLE_SOURCE!,
            sourceReference: 'seed:generated',
            scope: ['registration_number', 'name', 'authority'],
            result: 'CONFIRMED',
            reviewerId,
            checkedAt: now,
            notes: `${SAMPLE_PREFIX} Not a real verification. Development data only.`,
          },
        });
      }
    }
    const link = p.institutionSlug ? institutionBranch[p.institutionSlug] : undefined;
    if (link) {
      await prisma.professionalInstitution.create({
        data: {
          professionalId: professional.id,
          institutionId: link.institutionId,
          branchId: link.branchId,
          role: 'Consultant',
          status: 'CONFIRMED',
          isPrimary: true,
          confirmedAt: now,
          consultationHours: { 'mon-fri': '10:00-14:00', sat: '10:00-13:00' },
        },
      });
    }
  }
}

export function assertNotProduction(env = process.env) {
  if (env.NODE_ENV === 'production') {
    throw new Error(
      'Refusing to seed: NODE_ENV=production. The seed is for development and test databases only.',
    );
  }
}

async function main() {
  assertNotProduction();
  const prisma = createPrismaClient();
  try {
    const ref = await seedReference(prisma);
    console.log('Reference data upserted.');
    if (process.env.SEED_SAMPLE_DATA !== 'false') await seedSamples(prisma, ref);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
