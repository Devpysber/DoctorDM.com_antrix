import { baseArea, careOf, CARES, isServiceOnly, slugify, type Care } from './care';

/**
 * The city → area → care tree behind the landing pages, built in memory from the public
 * listings. Pure functions only; lib/places.ts loads the rows and caches the result.
 */

/** Area pages and care pages need more listings than a plain city page to be worth a visit. */
export const MIN_LISTINGS_FOR_CARE_PAGE = 5;
/** When one part of an area holds nearly all of its listings, both pages would be the same. */
const SAME_PAGE_SHARE = 0.9;

export type PlaceRow = {
  id: string;
  name: string;
  type: string;
  claimed: boolean;
  website: boolean;
  updatedAt: Date;
  citySlug: string;
  cityName: string;
  stateName: string;
  postalCode: string | null;
  areaName: string | null;
  departments: string[];
};

export type PlaceEntry = PlaceRow & { areaSlug: string | null; care: string[] };

export type Area = {
  slug: string;
  name: string;
  /** "Andheri" for "Andheri West". */
  parent: string | null;
  /** "Andheri West" and "Andheri East" for "Andheri". */
  children: string[];
  count: number;
};

export type CityPlaces = {
  slug: string;
  name: string;
  state: string;
  entries: PlaceEntry[];
  areas: Map<string, Area>;
  /** Slugs that lead to another area's page ("bandra" → "bandra-west"). */
  aliases: Map<string, string>;
};

/** Pages about hospitals or clinics in general, next to the specific kinds in CARES. */
export const KINDS = [
  { slug: 'hospitals', title: 'Hospitals', one: 'hospital', many: 'hospitals' },
  { slug: 'clinics', title: 'Clinics', one: 'clinic or centre', many: 'clinics and centres' },
] as const;
export type Topic = Pick<Care, 'slug' | 'title' | 'one' | 'many'> & { check?: string };
export const topicBySlug = (slug: string): Topic | undefined =>
  KINDS.find((k) => k.slug === slug) ?? CARES.find((c) => c.slug === slug);
export const ALL_TOPICS: readonly Topic[] = [...KINDS, ...CARES];

const isTopic = (e: PlaceEntry, topic: string) => {
  if (topic === 'hospitals') return e.type === 'HOSPITAL' && !isServiceOnly(e.care);
  if (topic === 'clinics') return e.type !== 'HOSPITAL' && !isServiceOnly(e.care);
  return e.care.includes(topic);
};

/** An institution with two branches in one place is one listing. Keeps the input order. */
function distinct(entries: PlaceEntry[]): PlaceEntry[] {
  const seen = new Set<string>();
  return entries.filter((e) => !seen.has(e.id) && seen.add(e.id));
}

export function buildPlaces(rows: PlaceRow[]): Map<string, CityPlaces> {
  const cities = new Map<string, CityPlaces>();
  for (const r of rows) {
    let c = cities.get(r.citySlug);
    if (!c) {
      c = {
        slug: r.citySlug,
        name: r.cityName,
        state: r.stateName,
        entries: [],
        areas: new Map(),
        aliases: new Map(),
      };
      cities.set(r.citySlug, c);
    }
    const areaSlug = r.areaName ? slugify(r.areaName) || null : null;
    c.entries.push({ ...r, areaSlug, care: careOf(r) });
  }
  for (const c of cities.values()) buildAreas(c);
  return cities;
}

function buildAreas(c: CityPlaces) {
  const area = (slug: string, name: string) => {
    let a = c.areas.get(slug);
    if (!a) c.areas.set(slug, (a = { slug, name, parent: null, children: [], count: 0 }));
    return a;
  };
  for (const e of c.entries) {
    if (!e.areaSlug || !e.areaName) continue;
    area(e.areaSlug, e.areaName);
    const base = baseArea(e.areaName);
    if (!base) continue;
    const parent = area(slugify(base), base);
    if (!parent.children.includes(e.areaSlug)) parent.children.push(e.areaSlug);
    area(e.areaSlug, e.areaName).parent = parent.slug;
  }
  for (const a of c.areas.values()) a.count = pick(c, { area: a.slug }).length;
  // "Bandra" is almost all "Bandra West": one page, under the name people see on the listings.
  for (const a of [...c.areas.values()]) {
    const child = a.children
      .map((s) => c.areas.get(s)!)
      .find((x) => x.count >= a.count * SAME_PAGE_SHARE);
    if (!child) continue;
    c.areas.delete(a.slug);
    c.aliases.set(a.slug, child.slug);
    for (const s of a.children) c.areas.get(s)!.parent = null;
  }
}

/** Listings in a city, optionally narrowed to an area and a topic, alphabetical by name. */
export function pick(c: CityPlaces, f: { area?: string; topic?: string }): PlaceEntry[] {
  const area = f.area ? c.areas.get(f.area) : undefined;
  return distinct(
    c.entries.filter(
      (e) =>
        (!f.area ||
          (e.areaSlug !== null &&
            (e.areaSlug === f.area || Boolean(area?.children.includes(e.areaSlug))))) &&
        (!f.topic || isTopic(e, f.topic)),
    ),
  );
}

export const placePath = (city: string, area?: string, topic?: string) =>
  `/locations/${[city, area, topic].filter(Boolean).join('/')}/`;

/**
 * The page a selection should be found under, so the same list is never indexed twice:
 * - "Skin clinics in Andheri" with every listing in Andheri West → the Andheri West page;
 * - "Clinics in Juhu" when Juhu has hardly any hospitals → the Juhu page.
 */
export function canonicalPlace(
  c: CityPlaces,
  area: string,
  topic?: string,
): { area: string; topic?: string } {
  const total = pick(c, { area, topic }).length;
  for (const child of c.areas.get(area)?.children ?? [])
    if (total > 0 && pick(c, { area: child, topic }).length >= total * SAME_PAGE_SHARE)
      return canonicalPlace(c, child, topic);
  if (topic && total >= pick(c, { area }).length * SAME_PAGE_SHARE) return { area };
  return { area, topic };
}

/** Path of the page a selection should be found under. */
export function canonicalPath(c: CityPlaces, area?: string, topic?: string): string {
  if (!area) return placePath(c.slug, undefined, topic);
  const to = canonicalPlace(c, area, topic);
  return placePath(c.slug, to.area, to.topic);
}

export type PlaceLink = { slug: string; label: string; href: string; count: number };

const byCount = (a: PlaceLink, b: PlaceLink) => b.count - a.count || a.label.localeCompare(b.label);

/** Topics with enough listings in a city or area. `kinds` adds plain hospitals and clinics. */
export function topicLinks(c: CityPlaces, area?: string, kinds = true): PlaceLink[] {
  return (kinds ? ALL_TOPICS : CARES)
    .map((t) => ({
      slug: t.slug,
      label: t.title,
      href: canonicalPath(c, area, t.slug),
      count: pick(c, { area, topic: t.slug }).length,
    }))
    .filter((l) => l.count >= MIN_LISTINGS_FOR_CARE_PAGE)
    .sort(byCount);
}

/** Areas with enough listings (for one topic when given), largest first. */
export function areaLinks(c: CityPlaces, topic?: string): PlaceLink[] {
  return [...c.areas.values()]
    .filter((a) => canonicalPlace(c, a.slug, topic).area === a.slug)
    .map((a) => ({
      slug: a.slug,
      label: a.name,
      href: canonicalPath(c, a.slug, topic),
      count: pick(c, { area: a.slug, topic }).length,
    }))
    .filter((l) => l.count >= MIN_LISTINGS_FOR_CARE_PAGE)
    .sort(byCount);
}

export type LandingPath = {
  path: string;
  city: string;
  area: string | null;
  topic: string | null;
  label: string;
  count: number;
  lastModified: Date | null;
};

/** Every area and care page with enough listings, for the sitemap, footer and llms.txt. */
export function placeLandingPages(cities: Map<string, CityPlaces>): LandingPath[] {
  const out: LandingPath[] = [];
  const latest = (es: PlaceEntry[]) =>
    es.reduce<Date | null>((m, e) => (!m || e.updatedAt > m ? e.updatedAt : m), null);
  for (const c of cities.values()) {
    const add = (area: Area | null, topic: Topic | null) => {
      const entries = pick(c, { area: area?.slug, topic: topic?.slug });
      if (entries.length < MIN_LISTINGS_FOR_CARE_PAGE) return;
      const path = placePath(c.slug, area?.slug, topic?.slug);
      if (canonicalPath(c, area?.slug, topic?.slug) !== path) return;
      out.push({
        path,
        city: c.slug,
        area: area?.slug ?? null,
        topic: topic?.slug ?? null,
        label: `${topic?.title ?? 'Clinics and hospitals'} in ${area?.name ?? c.name}`,
        count: entries.length,
        lastModified: latest(entries),
      });
    };
    // City-wide hospitals and clinics pages are listed by lib/seo-pages.ts.
    for (const t of CARES) add(null, t);
    for (const a of c.areas.values()) {
      if (a.count < MIN_LISTINGS_FOR_CARE_PAGE) continue;
      add(a, null);
      for (const t of ALL_TOPICS) add(a, t);
    }
  }
  return out;
}
