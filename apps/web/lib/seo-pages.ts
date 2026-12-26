import 'server-only';
import { db } from './db';
import { PUBLIC } from './directory';
import { getPlaces } from './places';
import { MIN_LISTINGS_FOR_INDEX } from './site';

/**
 * Coverage counts that decide which landing pages exist in the sitemap and are indexable:
 * "Cardiology in Mumbai", "Hospitals in Pune", "Clinics in Delhi" and so on. A page appears only
 * when enough real public listings back it (MIN_LISTINGS_FOR_INDEX), so thin pages are never
 * offered to search engines (PRD 4.7, 21.4).
 */

export type CityCoverage = {
  slug: string;
  name: string;
  state: string;
  professionals: number;
  hospitals: number;
  clinics: number;
  lastModified: Date | null;
  specialties: { slug: string; name: string; count: number }[];
};

export async function cityCoverage(): Promise<CityCoverage[]> {
  const [cities, specialtyRows, institutionRows, professionalRows] = await Promise.all([
    db.city.findMany({ include: { state: true }, orderBy: { name: 'asc' } }),
    db.$queryRaw<{ city_id: string; slug: string; name: string; n: bigint }[]>`
      SELECT a.city_id, s.slug, s.name, count(DISTINCT p.id) AS n
      FROM professionals p
      JOIN professional_specialties ps ON ps.professional_id = p.id
      JOIN specialties s ON s.id = ps.specialty_id
      JOIN professional_institutions pi ON pi.professional_id = p.id
      JOIN institution_branches b ON b.id = pi.branch_id
      JOIN addresses a ON a.id = b.address_id
      WHERE p.record_status = 'ACTIVE' AND p.visibility = 'PUBLIC' AND p.deleted_at IS NULL
        AND p.is_sample = false
      GROUP BY a.city_id, s.slug, s.name`,
    db.$queryRaw<{ city_id: string; hospital: boolean; n: bigint; last: Date | null }[]>`
      SELECT a.city_id, (i.type = 'HOSPITAL') AS hospital, count(DISTINCT i.id) AS n,
             max(i.updated_at) AS last
      FROM institutions i
      JOIN institution_branches b ON b.institution_id = i.id AND b.deleted_at IS NULL
      JOIN addresses a ON a.id = b.address_id
      WHERE i.record_status = 'ACTIVE' AND i.visibility = 'PUBLIC' AND i.deleted_at IS NULL
        AND i.is_sample = false
      GROUP BY a.city_id, (i.type = 'HOSPITAL')`,
    db.$queryRaw<{ city_id: string; n: bigint; last: Date | null }[]>`
      SELECT a.city_id, count(DISTINCT p.id) AS n, max(p.updated_at) AS last
      FROM professionals p
      JOIN professional_institutions pi ON pi.professional_id = p.id
      JOIN institution_branches b ON b.id = pi.branch_id
      JOIN addresses a ON a.id = b.address_id
      WHERE p.record_status = 'ACTIVE' AND p.visibility = 'PUBLIC' AND p.deleted_at IS NULL
        AND p.is_sample = false
      GROUP BY a.city_id`,
  ]);
  const latest = (...dates: (Date | null | undefined)[]) =>
    dates.reduce<Date | null>((m, d) => (d && (!m || d > m) ? d : m), null);
  return cities.map((c) => {
    const inst = institutionRows.filter((r) => r.city_id === c.id);
    const hosp = inst.find((r) => r.hospital);
    const clin = inst.find((r) => !r.hospital);
    const pros = professionalRows.find((r) => r.city_id === c.id);
    return {
      slug: c.slug,
      name: c.name,
      state: c.state.name,
      professionals: Number(pros?.n ?? 0),
      hospitals: Number(hosp?.n ?? 0),
      clinics: Number(clin?.n ?? 0),
      lastModified: latest(pros?.last, hosp?.last, clin?.last),
      specialties: specialtyRows
        .filter((r) => r.city_id === c.id)
        .map((r) => ({ slug: r.slug, name: r.name, count: Number(r.n) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  });
}

/** Every indexable landing-page path, with the last time its listings changed. */
export async function landingPages(): Promise<{ path: string; lastModified: Date | null }[]> {
  const [cities, places, specialties] = await Promise.all([
    cityCoverage(),
    getPlaces(),
    db.specialty.findMany({
      select: {
        slug: true,
        _count: {
          select: { professionals: { where: { professional: { ...PUBLIC, isSample: false } } } },
        },
      },
    }),
  ]);
  const enough = (n: number) => n >= MIN_LISTINGS_FOR_INDEX;
  const pages: { path: string; lastModified: Date | null }[] = [];
  for (const s of specialties)
    if (enough(s._count.professionals))
      pages.push({ path: `/specialties/${s.slug}/`, lastModified: null });
  for (const c of cities) {
    if (enough(c.professionals + c.hospitals + c.clinics))
      pages.push({ path: `/locations/${c.slug}/`, lastModified: c.lastModified });
    if (enough(c.hospitals))
      pages.push({ path: `/locations/${c.slug}/hospitals/`, lastModified: c.lastModified });
    if (enough(c.clinics))
      pages.push({ path: `/locations/${c.slug}/clinics/`, lastModified: c.lastModified });
    for (const s of c.specialties)
      if (enough(s.count))
        pages.push({ path: `/locations/${c.slug}/${s.slug}/`, lastModified: c.lastModified });
  }
  // Areas and kinds of care: "Andheri West", "Dental clinics in Mumbai" (lib/place-index.ts).
  for (const p of places.pages) pages.push({ path: p.path, lastModified: p.lastModified });
  return pages;
}
