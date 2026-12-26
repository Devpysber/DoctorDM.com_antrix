import 'server-only';
import { liveSubscriptionWhere, type Prisma } from '@doctordm/database';
import { PlanFeature } from '@doctordm/shared';
import { db } from './db';

/**
 * Public directory reads. Ordering is always neutral (PRD 9.4): alphabetical by name.
 * There is no field, parameter or join here that could boost a listing for payment.
 */

export const PUBLIC = { recordStatus: 'ACTIVE', visibility: 'PUBLIC', deletedAt: null } as const;
export const PAGE_SIZE = 12;

// ── Reference data ────────────────────────────────────────────────────────────────

export async function listCities() {
  const cities = await db.city.findMany({
    orderBy: { name: 'asc' },
    include: { localities: { orderBy: { name: 'asc' } }, state: true },
  });
  const counts = await db.$queryRaw<
    { city_id: string; professionals: bigint; institutions: bigint }[]
  >`
    SELECT a.city_id,
           count(DISTINCT pi.professional_id) AS professionals,
           count(DISTINCT b.institution_id)   AS institutions
    FROM institution_branches b
    JOIN addresses a ON a.id = b.address_id
    JOIN institutions i ON i.id = b.institution_id AND i.record_status = 'ACTIVE' AND i.visibility = 'PUBLIC' AND i.deleted_at IS NULL
    LEFT JOIN professional_institutions pi ON pi.branch_id = b.id AND pi.status = 'CONFIRMED'
    WHERE b.deleted_at IS NULL
    GROUP BY a.city_id`;
  const byCity = new Map(counts.map((c) => [c.city_id, c]));
  return (
    cities
      // A town added by a listing applicant appears only once a listing there is live.
      .filter((c) => !c.isUserSubmitted || byCity.has(c.id))
      .map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        state: c.state.name,
        localities: c.localities.map((l) => ({ id: l.id, name: l.name, slug: l.slug })),
        professionals: Number(byCity.get(c.id)?.professionals ?? 0),
        institutions: Number(byCity.get(c.id)?.institutions ?? 0),
      }))
  );
}

export async function listSpecialties() {
  const rows = await db.specialty.findMany({
    orderBy: { name: 'asc' },
    include: {
      category: true,
      _count: { select: { professionals: { where: { professional: PUBLIC } } } },
    },
  });
  return rows.map((s) => ({
    name: s.name,
    slug: s.slug,
    category: s.category?.name ?? null,
    synonyms: s.synonyms,
    count: s._count.professionals,
  }));
}

export async function listCategories() {
  return db.professionalCategory.findMany({
    orderBy: { sortOrder: 'asc' },
    select: { name: true, slug: true, code: true },
  });
}

// ── Professionals ─────────────────────────────────────────────────────────────────

const professionalCardInclude = {
  category: true,
  specialties: { include: { specialty: true }, orderBy: { isPrimary: 'desc' } },
  qualifications: { include: { qualification: true }, orderBy: { completionYear: 'asc' } },
  affiliations: {
    where: { status: { in: ['CONFIRMED', 'PROPOSED_BY_PROFESSIONAL', 'FROM_SOURCE'] } },
    orderBy: { isPrimary: 'desc' },
    include: {
      institution: { select: { name: true, slug: true, type: true } },
      branch: { include: { address: { include: { city: true, locality: true } } } },
    },
  },
} satisfies Prisma.ProfessionalInclude;

export type ProfessionalCardData = Prisma.ProfessionalGetPayload<{
  include: typeof professionalCardInclude;
}>;

export type ProfessionalSearch = {
  q?: string;
  city?: string;
  locality?: string;
  specialty?: string;
  category?: string;
  verified?: boolean;
  page?: number;
};

export async function searchProfessionals(params: ProfessionalSearch) {
  const q = params.q?.trim();
  const where: Prisma.ProfessionalWhereInput = {
    ...PUBLIC,
    ...(params.category ? { category: { slug: params.category } } : {}),
    ...(params.verified ? { verificationLabel: 'REGISTRATION_VERIFIED' } : {}),
    ...(params.specialty
      ? { specialties: { some: { specialty: { slug: params.specialty } } } }
      : {}),
    ...(params.city || params.locality
      ? {
          affiliations: {
            some: {
              branch: {
                address: {
                  ...(params.city ? { city: { slug: params.city } } : {}),
                  ...(params.locality ? { locality: { slug: params.locality } } : {}),
                },
              },
            },
          },
        }
      : {}),
    ...(q
      ? {
          OR: [
            { fullName: { contains: q, mode: 'insensitive' } },
            { professionalTitle: { contains: q, mode: 'insensitive' } },
            {
              specialties: { some: { specialty: { name: { contains: q, mode: 'insensitive' } } } },
            },
            { specialties: { some: { specialty: { synonyms: { has: q.toLowerCase() } } } } },
            { category: { name: { contains: q, mode: 'insensitive' } } },
            {
              affiliations: {
                some: { institution: { name: { contains: q, mode: 'insensitive' } } },
              },
            },
          ],
        }
      : {}),
  };
  const page = Math.max(1, params.page ?? 1);
  const [total, items] = await Promise.all([
    db.professional.count({ where }),
    db.professional.findMany({
      where,
      include: professionalCardInclude,
      // Neutral ordering: alphabetical by the name shown (sample prefix is the same for every sample row).
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  return { total, items, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getProfessional(slug: string) {
  return db.professional.findFirst({
    where: { slug, ...PUBLIC },
    include: {
      ...professionalCardInclude,
      registrations: {
        where: { deletedAt: null },
        include: {
          authority: true,
          verificationRecords: { orderBy: { checkedAt: 'desc' }, include: { source: true } },
        },
      },
      affiliations: {
        where: { status: { in: ['CONFIRMED', 'PROPOSED_BY_PROFESSIONAL', 'FROM_SOURCE'] } },
        orderBy: { isPrimary: 'desc' },
        include: {
          institution: { select: { name: true, slug: true, type: true } },
          department: true,
          branch: {
            include: { address: { include: { city: true, locality: true, state: true } } },
          },
        },
      },
    },
  });
}

// ── Institutions ──────────────────────────────────────────────────────────────────

export type InstitutionKind = 'hospital' | 'clinic';
const kindTypes = (kind?: InstitutionKind): Prisma.InstitutionWhereInput =>
  kind === 'hospital'
    ? { type: 'HOSPITAL' }
    : kind === 'clinic'
      ? { type: { not: 'HOSPITAL' } }
      : {};

/** Institution types listed on the Clinics page, in the order the type filter shows them. */
export const CLINIC_TYPES = [
  'CLINIC',
  'DENTAL_CLINIC',
  'DIAGNOSTIC_CENTRE',
  'PHYSIOTHERAPY_CENTRE',
  'HEALTHCARE_CENTRE',
  'OTHER',
] as const;
export type ClinicType = (typeof CLINIC_TYPES)[number];
export const isClinicType = (v: string | undefined): v is ClinicType =>
  (CLINIC_TYPES as readonly string[]).includes(v ?? '');

const institutionCardInclude = {
  branches: {
    where: { deletedAt: null },
    orderBy: { isMain: 'desc' },
    include: { address: { include: { city: true, locality: true } } },
  },
  departments: { include: { department: true } },
  facilities: { include: { facility: true } },
  _count: { select: { affiliations: { where: { status: 'CONFIRMED' } } } },
} satisfies Prisma.InstitutionInclude;

export type InstitutionCardData = Prisma.InstitutionGetPayload<{
  include: typeof institutionCardInclude;
}>;

export type InstitutionSearch = {
  kind?: InstitutionKind;
  /** Narrows the Clinics page to one type (dental clinic, diagnostic centre...). */
  type?: string;
  q?: string;
  city?: string;
  locality?: string;
  department?: string;
  page?: number;
};

export async function searchInstitutions(params: InstitutionSearch) {
  const q = params.q?.trim();
  const where: Prisma.InstitutionWhereInput = {
    ...PUBLIC,
    ...kindTypes(params.kind),
    ...(params.kind === 'clinic' && isClinicType(params.type) ? { type: params.type } : {}),
    ...(params.city || params.locality
      ? {
          branches: {
            some: {
              address: {
                ...(params.city ? { city: { slug: params.city } } : {}),
                ...(params.locality ? { locality: { slug: params.locality } } : {}),
              },
            },
          },
        }
      : {}),
    ...(params.department
      ? { departments: { some: { department: { slug: params.department } } } }
      : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            {
              departments: { some: { department: { name: { contains: q, mode: 'insensitive' } } } },
            },
          ],
        }
      : {}),
  };
  const page = Math.max(1, params.page ?? 1);
  const [total, items] = await Promise.all([
    db.institution.count({ where }),
    db.institution.findMany({
      where,
      include: institutionCardInclude,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  return { total, items, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Cards for known listings, in the order given. Listings no longer public are left out. */
export async function institutionCardsByIds(ids: string[]): Promise<InstitutionCardData[]> {
  if (!ids.length) return [];
  const rows = await db.institution.findMany({
    where: { ...PUBLIC, id: { in: ids } },
    include: institutionCardInclude,
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter((r): r is InstitutionCardData => Boolean(r));
}

export async function getInstitution(slug: string, kind: InstitutionKind) {
  return db.institution.findFirst({
    where: { slug, ...PUBLIC, ...kindTypes(kind) },
    include: {
      ...institutionCardInclude,
      branches: {
        where: { deletedAt: null },
        orderBy: { isMain: 'desc' },
        include: {
          address: { include: { city: true, locality: true, state: true } },
          verificationRecords: { orderBy: { checkedAt: 'desc' }, include: { source: true } },
          departments: { include: { department: true } },
          facilities: { include: { facility: true } },
        },
      },
      affiliations: {
        where: { status: 'CONFIRMED', professional: PUBLIC },
        include: {
          professional: { include: professionalCardInclude },
          department: true,
        },
      },
    },
  });
}

export async function directoryTotals() {
  const [professionals, institutions, cities] = await Promise.all([
    db.professional.count({ where: PUBLIC }),
    db.institution.count({ where: PUBLIC }),
    db.city.count(),
  ]);
  return { professionals, institutions, cities };
}

/** Public listing counts by page: Clinics (every non-hospital type) and Hospitals. */
export async function institutionKindTotals() {
  const [clinics, hospitals] = await Promise.all([
    db.institution.count({ where: { ...PUBLIC, ...kindTypes('clinic') } }),
    db.institution.count({ where: { ...PUBLIC, ...kindTypes('hospital') } }),
  ]);
  return { clinics, hospitals };
}

/**
 * What the Clinics or Hospitals filters can usefully offer: the departments and localities that
 * at least one public listing of that kind has. Offering a choice that always returns nothing
 * (the imported listings have neither yet) only frustrates people.
 */
export async function institutionFilterFacets(kind: InstitutionKind) {
  const listing = { ...PUBLIC, ...kindTypes(kind) };
  const [departments, branches] = await Promise.all([
    db.department.findMany({
      where: { institutions: { some: { institution: listing } } },
      orderBy: { name: 'asc' },
    }),
    db.institutionBranch.findMany({
      where: { deletedAt: null, institution: listing, address: { localityId: { not: null } } },
      select: { address: { select: { localityId: true } } },
      distinct: ['addressId'],
    }),
  ]);
  const localityIds = new Set(branches.map((b) => b.address?.localityId).filter(Boolean));
  return { departments, localityIds };
}

export async function listDepartments() {
  return db.department.findMany({ orderBy: { name: 'asc' }, select: { name: true, slug: true } });
}

/** Councils that register professionals of a category (for the claim form). */
export async function listAuthoritiesForCategory(categoryId: string) {
  const rows = await db.registrationAuthorityCategory.findMany({
    where: { categoryId },
    include: { authority: { include: { state: true } } },
  });
  return rows
    .map((r) => ({
      id: r.authority.id,
      name: r.authority.name,
      state: r.authority.state?.name ?? null,
    }))
    .sort((a, b) => (a.state === null ? -1 : b.state === null ? 1 : a.name.localeCompare(b.name)));
}

/** A clinic or hospital for the claim form, any type (PRD 8.4). */
export async function getInstitutionForClaim(slug: string) {
  return db.institution.findFirst({
    where: { slug, ...PUBLIC },
    include: {
      branches: {
        where: { deletedAt: null },
        orderBy: { isMain: 'desc' },
        include: { address: { include: { city: true } } },
      },
    },
  });
}

/** States and their known cities, for the clinic and hospital registration form. */
export async function listRegistrationLocations() {
  const states = await db.state.findMany({
    orderBy: { name: 'asc' },
    select: {
      id: true,
      name: true,
      cities: {
        where: { isUserSubmitted: false },
        orderBy: { name: 'asc' },
        select: { name: true },
      },
    },
  });
  return states.map((s) => ({ id: s.id, name: s.name, cities: s.cities.map((c) => c.name) }));
}

/** Reference data for the new-listing form: categories, their councils and specialties. */
export async function listNewListingOptions() {
  const [categories, links, specialties] = await Promise.all([
    db.professionalCategory.findMany({
      orderBy: { sortOrder: 'asc' },
      select: { id: true, name: true },
    }),
    db.registrationAuthorityCategory.findMany({
      include: { authority: { include: { state: true } } },
    }),
    db.specialty.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, categoryId: true },
    }),
  ]);
  return {
    categories: categories.map((c) => ({
      ...c,
      authorities: links
        .filter((l) => l.categoryId === c.id)
        .map((l) => ({
          id: l.authority.id,
          name: l.authority.name,
          state: l.authority.state?.name ?? null,
        }))
        .sort((a, b) =>
          a.state === null ? -1 : b.state === null ? 1 : a.name.localeCompare(b.name),
        ),
    })),
    specialties,
  };
}

// ── Plans ────────────────────────────────────────────────────────────────────────

/**
 * Whether a profile shows the enquiry form (a DoctorDM Pro feature). Never used for search
 * ordering or labels: Pro and Free profiles look and rank the same apart from this form.
 */
export async function acceptsEnquiries(
  subject: { professionalId: string } | { institutionId: string },
) {
  const row = await db.subscription.findFirst({
    where: { ...subject, ...liveSubscriptionWhere(PlanFeature.ENQUIRIES) },
    select: { id: true },
  });
  return row !== null;
}

// ── Callback leads ───────────────────────────────────────────────────────────────

/**
 * How many patients asked this listing for a callback (spam excluded). Shown on unclaimed
 * listings as the reason to claim; the leads themselves are only visible after a claim is APPROVED.
 */
export async function leadCount(subject: { professionalId: string } | { institutionId: string }) {
  return db.lead.count({ where: { ...subject, status: 'NEW' } });
}
