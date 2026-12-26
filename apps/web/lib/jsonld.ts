import type { getInstitution, getProfessional } from './directory';
import { publicAddressLine, splitSampleName } from './format';
import { absoluteUrl, SITE_DESCRIPTION, SITE_NAME } from './site';

/**
 * schema.org structured data (PRD 21.3). Only types that describe what the page really shows:
 * Organization, WebSite, Person (with MedicalSpecialty), Hospital / MedicalClinic, FAQPage,
 * ItemList and BreadcrumbList. Never AggregateRating or Review: DoctorDM does not publish ratings or reviews.
 */

type Thing = Record<string, unknown>;
const CONTEXT = 'https://schema.org';

/** Drops undefined, null, empty strings and empty arrays so the output stays clean. */
function clean<T extends Thing>(obj: T): T {
  return Object.fromEntries(
    Object.entries(obj).filter(
      ([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length),
    ),
  ) as T;
}

export function organizationJsonLd(): Thing {
  return {
    '@context': CONTEXT,
    '@type': 'Organization',
    '@id': absoluteUrl('/#organization'),
    name: SITE_NAME,
    url: absoluteUrl('/'),
    logo: absoluteUrl('/logo.png'),
    description: SITE_DESCRIPTION,
    areaServed: { '@type': 'Country', name: 'India' },
  };
}

export function websiteJsonLd(): Thing {
  return {
    '@context': CONTEXT,
    '@type': 'WebSite',
    '@id': absoluteUrl('/#website'),
    name: SITE_NAME,
    url: absoluteUrl('/'),
    inLanguage: 'en-IN',
    publisher: { '@id': absoluteUrl('/#organization') },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${absoluteUrl('/find-a-doctor/')}?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function breadcrumbJsonLd(
  items: { href?: string; label: string }[],
  currentPath?: string,
): Thing {
  const all = [{ href: '/', label: 'Home' }, ...items];
  return {
    '@context': CONTEXT,
    '@type': 'BreadcrumbList',
    itemListElement: all.map((item, i) =>
      clean({
        '@type': 'ListItem',
        position: i + 1,
        name: item.label,
        item: item.href
          ? absoluteUrl(item.href)
          : currentPath
            ? absoluteUrl(currentPath)
            : undefined,
      }),
    ),
  };
}

export function faqJsonLd(faqs: { question: string; answer: string }[]): Thing {
  return {
    '@context': CONTEXT,
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
}

/** The listings shown on a landing page, in the order shown. Names and links only. */
export function itemListJsonLd(o: {
  name: string;
  path: string;
  total: number;
  firstPosition: number;
  items: { name: string; path: string }[];
}): Thing {
  return {
    '@context': CONTEXT,
    '@type': 'ItemList',
    name: o.name,
    url: absoluteUrl(o.path),
    numberOfItems: o.total,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: o.items.map((i, n) => ({
      '@type': 'ListItem',
      position: o.firstPosition + n,
      name: i.name,
      url: absoluteUrl(i.path),
    })),
  };
}

type Address = {
  line1: string;
  line2: string | null;
  postalCode: string;
  latitude: unknown;
  longitude: unknown;
  city: { name: string };
  locality: { name: string } | null;
  state?: { name: string } | null;
};

function postalAddress(a: Address): Thing {
  return clean({
    '@type': 'PostalAddress',
    streetAddress: [a.line1, a.line2]
      .filter((l) => l !== null)
      .map(publicAddressLine)
      .filter(Boolean)
      .join(', '),
    addressLocality: a.locality ? `${a.locality.name}, ${a.city.name}` : a.city.name,
    addressRegion: a.state?.name,
    postalCode: a.postalCode,
    addressCountry: 'IN',
  });
}

function geo(a: Address): Thing | undefined {
  if (a.latitude == null || a.longitude == null) return undefined;
  return {
    '@type': 'GeoCoordinates',
    latitude: Number(a.latitude),
    longitude: Number(a.longitude),
  };
}

type ProfessionalData = NonNullable<Awaited<ReturnType<typeof getProfessional>>>;

/**
 * A professional as a Person. Registration numbers are not included: the page shows the
 * verification status and the council, which is what search engines need.
 */
export function professionalJsonLd(p: ProfessionalData): Thing {
  const { name } = splitSampleName(p.fullName);
  const url = absoluteUrl(`/professional/${p.slug}/`);
  return clean({
    '@context': CONTEXT,
    '@type': 'Person',
    '@id': `${url}#person`,
    name,
    url,
    jobTitle: p.professionalTitle ?? p.category.name,
    description: p.about ?? undefined,
    knowsAbout: p.specialties.map((s) => s.specialty.name),
    hasCredential: p.qualifications.map((q) =>
      clean({
        '@type': 'EducationalOccupationalCredential',
        name: q.qualification.name,
        credentialCategory: 'degree',
        recognizedBy: q.awardingInstitution
          ? { '@type': 'EducationalOrganization', name: q.awardingInstitution }
          : undefined,
      }),
    ),
    memberOf: p.registrations.map((r) => ({ '@type': 'Organization', name: r.authority.name })),
    // Only affiliations the institution has confirmed; proposals are not stated as fact.
    worksFor: p.affiliations
      .filter((a) => a.status === 'CONFIRMED')
      .map((a) =>
        clean({
          '@type': a.institution.type === 'HOSPITAL' ? 'Hospital' : 'MedicalClinic',
          name: splitSampleName(a.institution.name).name,
          url: absoluteUrl(
            `/${a.institution.type === 'HOSPITAL' ? 'hospital' : 'clinic'}/${a.institution.slug}/`,
          ),
          address: a.branch?.address ? postalAddress(a.branch.address) : undefined,
        }),
      ),
    mainEntityOfPage: url,
  });
}

type InstitutionData = NonNullable<Awaited<ReturnType<typeof getInstitution>>>;

export function institutionJsonLd(i: InstitutionData): Thing {
  const { name } = splitSampleName(i.name);
  const path = `/${i.type === 'HOSPITAL' ? 'hospital' : 'clinic'}/${i.slug}/`;
  const url = absoluteUrl(path);
  const type =
    i.type === 'HOSPITAL'
      ? 'Hospital'
      : i.type === 'DIAGNOSTIC_CENTRE'
        ? 'DiagnosticLab'
        : i.type === 'DENTAL_CLINIC'
          ? 'Dentist'
          : 'MedicalClinic';
  const main = i.branches[0];
  const departments = [
    ...new Set(
      [...i.departments, ...i.branches.flatMap((b) => b.departments)].map((d) => d.department.name),
    ),
  ];
  return clean({
    '@context': CONTEXT,
    '@type': type,
    '@id': `${url}#organization`,
    name,
    legalName: i.legalName ?? undefined,
    url,
    sameAs: i.website ? [i.website] : undefined,
    description: i.about ?? undefined,
    address: main?.address ? postalAddress(main.address) : undefined,
    geo: main?.address ? geo(main.address) : undefined,
    medicalSpecialty: departments,
    department: i.branches.slice(1).map((b) =>
      clean({
        '@type': type,
        name: b.name,
        address: b.address ? postalAddress(b.address) : undefined,
      }),
    ),
    mainEntityOfPage: url,
  });
}

/** Serialises JSON-LD safely for a <script> tag (no closing-tag or comment breakout). */
export function serializeJsonLd(data: Thing | Thing[]): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}
