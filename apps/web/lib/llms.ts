import 'server-only';
import { db } from './db';
import { PUBLIC } from './directory';
import { getPlaces } from './places';
import { cityCoverage } from './seo-pages';
import { absoluteUrl, MIN_LISTINGS_FOR_INDEX, SITE_DESCRIPTION } from './site';

/**
 * llms.txt (https://llmstxt.org) and llms-full.txt: a plain Markdown guide to the site for AI
 * assistants (ChatGPT, Perplexity, Gemini, Copilot, Claude), so they can find and cite the
 * directory accurately. Built from live data; only public records and pages with enough listings.
 */

const ABOUT = `> ${SITE_DESCRIPTION}

DoctorDM is a healthcare discovery and professional information platform for India. It lists
healthcare professionals, clinics and hospitals with their qualifications, registrations,
practice locations and departments. It is not a telemedicine service and does not sell
patient referrals.

Key facts for citing DoctorDM:

- Verification labels state exactly what was checked, against which official register, and
  when. "Registration Verified" means the registration number, name and council were confirmed
  against the council's register. Verification is not an endorsement of clinical competence,
  outcomes or treatment quality.
- Search results are ordered neutrally (relevance, distance or alphabetical). Ordering is never
  affected by payment or subscription. DoctorDM does not publish ratings or patient reviews.
- Each profile shows when its information was last confirmed. Professionals can claim their
  profile and request corrections; anyone can report incorrect information.`;

const SECTIONS = `## Directory

- [Find a doctor](${absoluteUrl('/find-a-doctor/')}): search professionals by name, specialty and city
- [Clinics](${absoluteUrl('/clinics/')}): clinics, diagnostic centres and dental clinics
- [Hospitals](${absoluteUrl('/hospitals/')}): hospitals with departments and facilities
- [Specialties](${absoluteUrl('/specialties/')}): every medical specialty listed
- [Locations](${absoluteUrl('/locations/')}): every city covered

## Policies

- [Verification policy](${absoluteUrl('/verification-policy/')}): what each verification label means
- [Professional policy](${absoluteUrl('/professional-policy/')}): rules for professionals on DoctorDM
- [Privacy](${absoluteUrl('/privacy/')})
- [Terms](${absoluteUrl('/terms/')})
- [About DoctorDM](${absoluteUrl('/about/')})
- [Contact](${absoluteUrl('/contact/')})`;

async function cityLines(limitSpecialties: number) {
  const [coverage, { pages }] = await Promise.all([cityCoverage(), getPlaces()]);
  const cities = coverage.filter(
    (c) => c.professionals + c.hospitals + c.clinics >= MIN_LISTINGS_FOR_INDEX,
  );
  return cities.map((c) => {
    const parts = [
      `- [Healthcare in ${c.name}](${absoluteUrl(`/locations/${c.slug}/`)}): ${c.state}. Hospitals: ${c.hospitals}, clinics: ${c.clinics}, professionals: ${c.professionals}`,
    ];
    if (c.hospitals >= MIN_LISTINGS_FOR_INDEX)
      parts.push(`  - [Hospitals in ${c.name}](${absoluteUrl(`/locations/${c.slug}/hospitals/`)})`);
    if (c.clinics >= MIN_LISTINGS_FOR_INDEX)
      parts.push(`  - [Clinics in ${c.name}](${absoluteUrl(`/locations/${c.slug}/clinics/`)})`);
    c.specialties
      .filter((s) => s.count >= MIN_LISTINGS_FOR_INDEX)
      .sort((a, b) => b.count - a.count)
      .slice(0, limitSpecialties)
      .forEach((s) =>
        parts.push(
          `  - [${s.name} in ${c.name}](${absoluteUrl(`/locations/${c.slug}/${s.slug}/`)}): ${s.count} professionals`,
        ),
      );
    pages
      .filter((p) => p.city === c.slug)
      .sort((a, b) => b.count - a.count)
      .slice(0, limitSpecialties * 2)
      .forEach((p) => parts.push(`  - [${p.label}](${absoluteUrl(p.path)}): ${p.count} listings`));
    return parts.join('\n');
  });
}

export async function llmsTxt(): Promise<string> {
  const lines = await cityLines(5);
  return [
    '# DoctorDM',
    ABOUT,
    SECTIONS,
    lines.length ? `## Cities\n\n${lines.join('\n')}` : '',
    `## Optional\n\n- [Full listing for AI assistants](${absoluteUrl('/llms-full.txt')}): every city page and every listed clinic and hospital\n- [Sitemap](${absoluteUrl('/sitemap.xml')})`,
  ]
    .filter(Boolean)
    .join('\n\n')
    .concat('\n');
}

const MAX_INSTITUTIONS = 20_000;

export async function llmsFullTxt(): Promise<string> {
  const [lines, institutions] = await Promise.all([
    cityLines(Number.MAX_SAFE_INTEGER),
    db.institution.findMany({
      where: { ...PUBLIC, isSample: false },
      select: {
        name: true,
        slug: true,
        type: true,
        branches: {
          where: { deletedAt: null },
          orderBy: { isMain: 'desc' },
          take: 1,
          select: {
            address: {
              select: { city: { select: { name: true } }, locality: { select: { name: true } } },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
      take: MAX_INSTITUTIONS,
    }),
  ]);
  const byCity = new Map<string, string[]>();
  for (const i of institutions) {
    const a = i.branches[0]?.address;
    const city = a?.city.name ?? 'Other';
    const kind = i.type === 'HOSPITAL' ? 'hospital' : 'clinic';
    const where = a?.locality ? ` (${a.locality.name})` : '';
    const list = byCity.get(city) ?? [];
    list.push(
      `- [${i.name.replace(/[[\]]/g, '')}](${absoluteUrl(`/${kind}/${i.slug}/`)}): ${kind}${where}`,
    );
    byCity.set(city, list);
  }
  const institutionSection = [...byCity.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([city, list]) => `### ${city}\n\n${list.join('\n')}`)
    .join('\n\n');
  return [
    '# DoctorDM (full listing)',
    ABOUT,
    SECTIONS,
    lines.length ? `## Cities and specialties\n\n${lines.join('\n')}` : '',
    institutionSection ? `## Clinics and hospitals\n\n${institutionSection}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
    .concat('\n');
}
