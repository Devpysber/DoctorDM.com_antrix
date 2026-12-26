import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { InstitutionCard } from './institution-card';
import { JsonLd } from './json-ld';
import { LandingFaq } from './landing-faq';
import { LandingLinks } from './landing-links';
import { OrderingNote } from './ordering-note';
import { PageHeader } from './page-header';
import { Pagination } from './pagination';
import { type InstitutionKind, listCities, PAGE_SIZE, searchInstitutions } from '@/lib/directory';
import { institutionsInCityCopy, landingRobots } from '@/lib/landing';
import { institutionHref, splitSampleName } from '@/lib/format';
import { itemListJsonLd } from '@/lib/jsonld';
import { areaLinks, topicLinks } from '@/lib/place-index';
import { getCityPlaces } from '@/lib/places';
import { openGraph } from '@/lib/site';

/** "Hospitals in Pune" / "Clinics in Mumbai" landing pages (/locations/[city]/hospitals|clinics/). */

export async function cityInstitutionsMetadata(
  kind: InstitutionKind,
  city: string,
  page: number,
): Promise<Metadata> {
  const c = (await listCities()).find((x) => x.slug === city);
  if (!c) return { title: 'Not found' };
  const r = await searchInstitutions({ kind, city, page: 1 });
  const copy = institutionsInCityCopy(kind, c.name, c.state, { total: r.total });
  const path = `/locations/${city}/${kind === 'hospital' ? 'hospitals' : 'clinics'}/`;
  return {
    title: copy.title,
    description: copy.intro,
    alternates: { canonical: path },
    openGraph: openGraph({ path, title: `${copy.title} | DoctorDM`, description: copy.intro }),
    robots: landingRobots(r.total, page),
  };
}

export async function CityInstitutions({
  kind,
  city,
  page,
}: {
  kind: InstitutionKind;
  city: string;
  page: number;
}) {
  const c = (await listCities()).find((x) => x.slug === city);
  if (!c) notFound();
  const result = await searchInstitutions({ kind, city, page });
  const copy = institutionsInCityCopy(kind, c.name, c.state, { total: result.total });
  const segment = kind === 'hospital' ? 'hospitals' : 'clinics';
  const other = kind === 'hospital' ? 'clinics' : 'hospitals';
  const places = await getCityPlaces(city);
  return (
    <>
      <PageHeader
        title={copy.title}
        intro={copy.intro}
        breadcrumbs={[
          { href: '/locations/', label: 'Locations' },
          { href: `/locations/${c.slug}/`, label: c.name },
          { label: kind === 'hospital' ? 'Hospitals' : 'Clinics' },
        ]}
      >
        <Link
          href={`/locations/${c.slug}/${other}/`}
          className="rounded-full border border-border bg-card px-3 py-1 text-sm hover:border-primary/40 hover:text-primary"
        >
          {other === 'hospitals' ? 'Hospitals' : 'Clinics'} in {c.name}
        </Link>
      </PageHeader>
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        <section aria-labelledby="results-heading">
          {result.items.length > 0 && (
            <JsonLd
              data={itemListJsonLd({
                name: copy.title,
                path: `/locations/${c.slug}/${segment}/`,
                total: result.total,
                firstPosition: (result.page - 1) * PAGE_SIZE + 1,
                items: result.items.map((i) => ({
                  name: splitSampleName(i.name).name,
                  path: institutionHref(i.type, i.slug),
                })),
              })}
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="results-heading" className="text-lg font-semibold">
              {result.total} {kind === 'hospital' ? 'hospitals' : 'clinics and centres'}
            </h2>
            <OrderingNote />
          </div>
          {result.total === 0 ? (
            <p className="mt-6 rounded-lg border border-dashed border-border p-10 text-center text-muted-foreground">
              None are listed here yet.
            </p>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {result.items.map((i) => (
                <InstitutionCard key={i.id} i={i} />
              ))}
            </div>
          )}
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            basePath={`/locations/${c.slug}/${segment}/`}
            params={{}}
          />
        </section>
        {places && (
          <>
            <LandingLinks
              title={`${kind === 'hospital' ? 'Hospitals' : 'Clinics'} by area of ${c.name}`}
              links={areaLinks(places, segment)}
              max={60}
            />
            <LandingLinks
              title={`By type of care in ${c.name}`}
              links={topicLinks(places, undefined, false)}
            />
          </>
        )}
        <LandingFaq faqs={copy.faqs} />
      </div>
    </>
  );
}
