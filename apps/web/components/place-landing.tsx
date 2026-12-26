import { Info } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { InstitutionCard } from './institution-card';
import { JsonLd } from './json-ld';
import { LandingFaq } from './landing-faq';
import { LandingLinks } from './landing-links';
import { OrderingNote } from './ordering-note';
import { PageHeader } from './page-header';
import { Pagination } from './pagination';
import { PAGE_SIZE } from '@/lib/directory';
import { institutionHref, splitSampleName } from '@/lib/format';
import { itemListJsonLd } from '@/lib/jsonld';
import { placeCopy } from '@/lib/landing';
import {
  areaLinks,
  canonicalPath,
  type CityPlaces,
  MIN_LISTINGS_FOR_CARE_PAGE,
  pick,
  placePath,
  topicBySlug,
  topicLinks,
} from '@/lib/place-index';
import { getCityPlaces, getPlaces, placeCards } from '@/lib/places';
import { openGraph } from '@/lib/site';

/**
 * Area and care landing pages:
 *   /locations/mumbai/dental-clinics/               a kind of care in a city
 *   /locations/mumbai/andheri-west/                 everything in an area
 *   /locations/mumbai/andheri-west/dental-clinics/  a kind of care in an area
 */
export type PlaceTarget = { city: string; area?: string; topic?: string };

/** Whether a segment under /locations/<city>/ is an area (or an old name for one). */
export async function isArea(city: string, segment: string): Promise<boolean> {
  const c = await getCityPlaces(city);
  return Boolean(c && (c.areas.has(segment) || c.aliases.has(segment)));
}

function resolve(c: CityPlaces | undefined, t: PlaceTarget) {
  if (!c) return null;
  const topic = t.topic ? topicBySlug(t.topic) : undefined;
  if (t.topic && !topic) return null;
  const area = t.area ? c.areas.get(t.area) : undefined;
  if (t.area && !area) return null;
  const entries = pick(c, { area: t.area, topic: t.topic });
  return entries.length ? { c, topic, area, entries } : null;
}

export async function placeMetadata(t: PlaceTarget, page: number): Promise<Metadata> {
  const found = resolve(await getCityPlaces(t.city), t);
  if (!found) return { title: 'Not found' };
  const { c, topic, area, entries } = found;
  const copy = placeCopy({ city: c, area, topic, entries });
  const path = canonicalPath(c, area?.slug, topic?.slug);
  const thin = entries.length < MIN_LISTINGS_FOR_CARE_PAGE || page > 1;
  return {
    title: copy.title,
    description: copy.intro,
    alternates: { canonical: path },
    openGraph: openGraph({ path, title: `${copy.title} | DoctorDM`, description: copy.intro }),
    ...(thin ? { robots: { index: false, follow: true } } : {}),
  };
}

export async function PlaceLanding({ target: t, page }: { target: PlaceTarget; page: number }) {
  const { cities, pages } = await getPlaces();
  const city = cities.get(t.city);
  const alias = t.area && city?.aliases.get(t.area);
  if (alias) permanentRedirect(placePath(t.city, alias, t.topic));
  const found = resolve(city, t);
  if (!found) notFound();
  const { c, topic, area, entries } = found;
  const copy = placeCopy({ city: c, area, topic, entries });
  const cards = await placeCards(entries, page);
  const path = placePath(c.slug, area?.slug, topic?.slug);

  const parts = area ? areaLinks(c, topic?.slug).filter((l) => area.children.includes(l.slug)) : [];
  const otherAreas = areaLinks(c, topic?.slug).filter(
    (l) => l.slug !== area?.slug && !parts.some((p) => p.slug === l.slug),
  );
  const otherTopics = topicLinks(c, area?.slug).filter(
    (l) => l.slug !== topic?.slug && l.href !== path,
  );
  const otherCities = topic
    ? pages
        .filter((p) => p.topic === topic.slug && !p.area && p.city !== c.slug)
        .sort((a, b) => b.count - a.count)
        .map((p) => ({ slug: p.city, label: p.label, href: p.path, count: p.count }))
    : [];
  const here = area?.name ?? c.name;

  return (
    <>
      <PageHeader
        title={copy.title}
        intro={copy.intro}
        breadcrumbs={[
          { href: '/locations/', label: 'Locations' },
          { href: placePath(c.slug), label: c.name },
          ...(area
            ? [
                topic
                  ? { href: placePath(c.slug, area.slug), label: area.name }
                  : { label: area.name },
              ]
            : []),
          ...(topic ? [{ label: topic.title }] : []),
        ]}
      />
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        <LandingLinks
          title={`${topic?.title ?? 'Clinics and hospitals'} by part of ${here}`}
          links={parts}
        />
        {!topic && (
          <LandingLinks title={`What are you looking for in ${here}?`} links={otherTopics} />
        )}
        <section aria-labelledby="results-heading">
          <JsonLd
            data={itemListJsonLd({
              name: copy.title,
              path,
              total: entries.length,
              firstPosition: (cards.page - 1) * PAGE_SIZE + 1,
              items: cards.items.map((i) => ({
                name: splitSampleName(i.name).name,
                path: institutionHref(i.type, i.slug),
              })),
            })}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="results-heading" className="text-lg font-semibold">
              {entries.length.toLocaleString('en-IN')}{' '}
              {entries.length === 1
                ? (topic?.one ?? 'clinic or hospital')
                : (topic?.many ?? 'clinics and hospitals')}
            </h2>
            <OrderingNote />
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {cards.items.map((i) => (
              <InstitutionCard key={i.id} i={i} />
            ))}
          </div>
          <Pagination page={cards.page} pageCount={cards.pageCount} basePath={path} params={{}} />
        </section>
        {topic?.check && (
          <section className="flex gap-4 rounded-2xl border border-primary/15 bg-primary-soft/60 p-6">
            <Info className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h2 className="font-semibold">Before you visit</h2>
              <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{topic.check}</p>
            </div>
          </section>
        )}
        <LandingLinks
          title={topic ? `${topic.title} in other areas of ${c.name}` : `Other areas of ${c.name}`}
          links={otherAreas}
        />
        {topic && <LandingLinks title={`More in ${here}`} links={otherTopics} />}
        <LandingLinks title={`${topic?.title} in other cities`} links={otherCities} />
        <LandingFaq faqs={copy.faqs} />
      </div>
    </>
  );
}
