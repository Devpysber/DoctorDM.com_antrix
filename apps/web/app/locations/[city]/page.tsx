import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LandingLinks } from '@/components/landing-links';
import { InstitutionCard } from '@/components/institution-card';
import { PageHeader } from '@/components/page-header';
import { ProfessionalResults } from '@/components/professional-results';
import { listCities, listSpecialties, searchInstitutions } from '@/lib/directory';
import { landingRobots } from '@/lib/landing';
import { areaLinks, topicLinks } from '@/lib/place-index';
import { getCityPlaces } from '@/lib/places';
import { openGraph } from '@/lib/site';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ city: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { city } = await params;
  const c = (await listCities()).find((x) => x.slug === city);
  if (!c) return { title: 'Not found' };
  const listed = [
    c.professionals > 0
      ? `${c.professionals} healthcare professional${c.professionals === 1 ? '' : 's'}`
      : '',
    c.institutions > 0 ? `${c.institutions} clinics and hospitals` : '',
  ]
    .filter(Boolean)
    .join(' and ');
  const description = `Find doctors, clinics and hospitals in ${c.name}, ${c.state}${listed ? `: ${listed} listed` : ''}, with addresses, timings, qualifications and verification status.`;
  const path = `/locations/${city}/`;
  return {
    title: `Doctors, clinics and hospitals in ${c.name}`,
    description,
    alternates: { canonical: path },
    openGraph: openGraph({
      path,
      title: `Doctors, clinics and hospitals in ${c.name} | DoctorDM`,
      description,
    }),
    robots: landingRobots(c.professionals + c.institutions, Number((await searchParams).page) || 1),
  };
}

export default async function CityPage({ params, searchParams }: Props) {
  const { city } = await params;
  const [cities, specialties, institutions] = await Promise.all([
    listCities(),
    listSpecialties(),
    searchInstitutions({ city }),
  ]);
  const c = cities.find((x) => x.slug === city);
  if (!c) notFound();
  const places = await getCityPlaces(city);
  return (
    <>
      <PageHeader
        title={`Healthcare in ${c.name}`}
        intro={`Professionals, clinics and hospitals in ${c.name}, ${c.state}.`}
        breadcrumbs={[{ href: '/locations/', label: 'Locations' }, { label: c.name }]}
      >
        <div className="flex flex-wrap gap-2">
          {(['hospitals', 'clinics'] as const).map((k) => (
            <Link
              key={k}
              href={`/locations/${c.slug}/${k}/`}
              className="rounded-full border border-primary/30 bg-primary-soft px-3 py-1 text-sm font-medium text-primary hover:border-primary"
            >
              {k === 'hospitals' ? 'Hospitals' : 'Clinics'} in {c.name}
            </Link>
          ))}
          {specialties
            .filter((s) => s.count > 0)
            .slice(0, 10)
            .map((s) => (
              <Link
                key={s.slug}
                href={`/locations/${c.slug}/${s.slug}/`}
                className="rounded-full border border-border bg-card px-3 py-1 text-sm hover:border-primary/40 hover:text-primary"
              >
                {s.name}
              </Link>
            ))}
        </div>
      </PageHeader>
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        {places && (
          <>
            <LandingLinks
              title={`What are you looking for in ${c.name}?`}
              links={topicLinks(places)}
            />
            <LandingLinks title={`Areas of ${c.name}`} links={areaLinks(places)} max={60} />
          </>
        )}
        {institutions.total > 0 && (
          <section>
            <h2 className="text-lg font-semibold">{institutions.total} clinics and hospitals</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {institutions.items.map((i) => (
                <InstitutionCard key={i.id} i={i} />
              ))}
            </div>
          </section>
        )}
        <ProfessionalResults
          filter={{ city }}
          page={Number((await searchParams).page) || 1}
          basePath={`/locations/${city}/`}
        />
      </div>
    </>
  );
}
