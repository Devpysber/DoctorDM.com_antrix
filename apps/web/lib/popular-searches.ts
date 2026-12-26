import 'server-only';
import { db } from './db';
import { getPlaces } from './places';

/**
 * Footer "popular searches": city, city × specialty and city × care landing pages that have enough listings
 * to be useful. Pages below MIN_LISTINGS are marked noindex by the SEO work, so we do not link
 * them site-wide. Counts mirror searchProfessionals (public records, any listed affiliation).
 */
export const MIN_LISTINGS = 3;

export type PopularLink = { href: string; label: string };

export async function popularSearches(limit = 12): Promise<{
  cities: PopularLink[];
  combos: PopularLink[];
}> {
  const [{ pages }, cityRows, comboRows] = await Promise.all([
    getPlaces(),
    db.$queryRaw<{ slug: string; name: string; n: bigint }[]>`
      SELECT c.slug, c.name, COUNT(DISTINCT p.id) AS n
      FROM professionals p
      JOIN professional_institutions pi ON pi.professional_id = p.id
      JOIN institution_branches b ON b.id = pi.branch_id
      JOIN addresses a ON a.id = b.address_id
      JOIN cities c ON c.id = a.city_id
      WHERE p.record_status = 'ACTIVE' AND p.visibility = 'PUBLIC' AND p.deleted_at IS NULL
      GROUP BY c.slug, c.name
      HAVING COUNT(DISTINCT p.id) >= ${MIN_LISTINGS}
      ORDER BY n DESC, c.name ASC
      LIMIT ${limit}`,
    db.$queryRaw<{ city_slug: string; city: string; spec_slug: string; spec: string; n: bigint }[]>`
      SELECT c.slug AS city_slug, c.name AS city, s.slug AS spec_slug, s.name AS spec,
             COUNT(DISTINCT p.id) AS n
      FROM professionals p
      JOIN professional_specialties ps ON ps.professional_id = p.id
      JOIN specialties s ON s.id = ps.specialty_id
      JOIN professional_institutions pi ON pi.professional_id = p.id
      JOIN institution_branches b ON b.id = pi.branch_id
      JOIN addresses a ON a.id = b.address_id
      JOIN cities c ON c.id = a.city_id
      WHERE p.record_status = 'ACTIVE' AND p.visibility = 'PUBLIC' AND p.deleted_at IS NULL
      GROUP BY c.slug, c.name, s.slug, s.name
      HAVING COUNT(DISTINCT p.id) >= ${MIN_LISTINGS}
      ORDER BY n DESC, c.name ASC, s.name ASC
      LIMIT ${limit}`,
  ]);
  return {
    cities: cityRows.map((r) => ({
      href: `/locations/${r.slug}/`,
      label: `Doctors in ${r.name}`,
    })),
    combos: [
      ...comboRows.map((r) => ({
        href: `/locations/${r.city_slug}/${r.spec_slug}/`,
        label: `${r.spec} in ${r.city}`,
      })),
      // At most three per city, so one large city does not fill the footer.
      ...pages
        .filter((p) => p.topic && !p.area)
        .sort((a, b) => b.count - a.count)
        .filter((p, _, all) => all.filter((x) => x.city === p.city).indexOf(p) < 3)
        .slice(0, limit)
        .map((p) => ({ href: p.path, label: p.label })),
    ],
  };
}
