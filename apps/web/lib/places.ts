import 'server-only';
import { areaFromAddress } from './care';
import { db } from './db';
import { institutionCardsByIds, PAGE_SIZE } from './directory';
import {
  buildPlaces,
  type CityPlaces,
  type LandingPath,
  type PlaceEntry,
  placeLandingPages,
  type PlaceRow,
} from './place-index';

/**
 * Loads the city → area → care tree (lib/place-index.ts). It reads every public listing once,
 * so it is kept in memory and refreshed every few minutes; a newly approved listing shows on
 * its own profile at once and on these pages within TTL_MS.
 */
const TTL_MS = 5 * 60_000;
type Places = { cities: Map<string, CityPlaces>; pages: LandingPath[] };
const cache = globalThis as unknown as {
  ddmPlaces?: { at: number; value: Promise<Places> };
};

async function load(): Promise<Places> {
  const rows = await db.$queryRaw<
    (Omit<PlaceRow, 'areaName' | 'departments'> & {
      line1: string;
      locality: string | null;
      departments: string | null;
    })[]
  >`
    SELECT i.id::text AS id, i.name, i.type::text AS type, i.is_claimed AS claimed,
           (i.website IS NOT NULL OR b.website IS NOT NULL) AS website,
           i.updated_at AS "updatedAt", c.slug AS "citySlug", c.name AS "cityName",
           s.name AS "stateName", a.postal_code AS "postalCode", a.line1, l.name AS locality,
           (SELECT string_agg(DISTINCT d.slug, ',') FROM institution_departments x
              JOIN departments d ON d.id = x.department_id
              WHERE x.institution_id = i.id AND (x.branch_id IS NULL OR x.branch_id = b.id)
           ) AS departments
    FROM institutions i
    JOIN institution_branches b ON b.institution_id = i.id AND b.deleted_at IS NULL
    JOIN addresses a ON a.id = b.address_id
    JOIN cities c ON c.id = a.city_id
    JOIN states s ON s.id = c.state_id
    LEFT JOIN localities l ON l.id = a.locality_id
    WHERE i.record_status = 'ACTIVE' AND i.visibility = 'PUBLIC' AND i.deleted_at IS NULL
      AND i.is_sample = false
    ORDER BY i.name, i.id`;
  const cities = buildPlaces(
    rows.map(({ line1, locality, departments, ...r }) => ({
      ...r,
      areaName: locality ?? areaFromAddress(line1, r.cityName),
      departments: departments?.split(',') ?? [],
    })),
  );
  return { cities, pages: placeLandingPages(cities) };
}

export function getPlaces(): Promise<Places> {
  const hit = cache.ddmPlaces;
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = load();
  cache.ddmPlaces = { at: Date.now(), value };
  // Never keep a failure.
  value.catch(() => {
    if (cache.ddmPlaces?.value === value) cache.ddmPlaces = undefined;
  });
  return value;
}

export async function getCityPlaces(city: string): Promise<CityPlaces | undefined> {
  return (await getPlaces()).cities.get(city);
}

/** One page of listing cards for a selection. The order is the selection's: alphabetical. */
export async function placeCards(entries: PlaceEntry[], page: number) {
  const pageCount = Math.max(1, Math.ceil(entries.length / PAGE_SIZE));
  const current = Math.min(Math.max(1, page), pageCount);
  const ids = entries.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((e) => e.id);
  return { items: await institutionCardsByIds(ids), page: current, pageCount };
}
