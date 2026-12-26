import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LandingLinks } from '@/components/landing-links';
import { LandingFaq } from '@/components/landing-faq';
import { PageHeader } from '@/components/page-header';
import { isArea, PlaceLanding, placeMetadata, type PlaceTarget } from '@/components/place-landing';
import { ProfessionalResults } from '@/components/professional-results';
import { careBySlug, caresForSpecialty } from '@/lib/care';
import { listCities, listSpecialties } from '@/lib/directory';
import { landingRobots, professionalStats, specialtyInCityCopy } from '@/lib/landing';
import { topicLinks } from '@/lib/place-index';
import { getCityPlaces } from '@/lib/places';
import { openGraph } from '@/lib/site';

export const dynamic = 'force-dynamic';
type Props = {
  params: Promise<{ city: string; specialty: string }>;
  searchParams: Promise<{ page?: string }>;
};

/**
 * This segment is a kind of care ("dental-clinics"), a specialty ("cardiology") or an area
 * ("andheri-west"), in that order. Null means a specialty (or nothing we know).
 */
async function placeTarget(city: string, segment: string): Promise<PlaceTarget | null> {
  if (careBySlug(segment)) return { city, topic: segment };
  const specialties = await listSpecialties();
  if (specialties.some((s) => s.slug === segment)) return null;
  return (await isArea(city, segment)) ? { city, area: segment } : null;
}

async function load(city: string, specialty: string) {
  const [cities, specialties] = await Promise.all([listCities(), listSpecialties()]);
  return {
    c: cities.find((x) => x.slug === city),
    s: specialties.find((x) => x.slug === specialty),
  };
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { city, specialty } = await params;
  const place = await placeTarget(city, specialty);
  if (place) return placeMetadata(place, Number((await searchParams).page) || 1);
  const { c, s } = await load(city, specialty);
  if (!c || !s) return { title: 'Not found' };
  const stats = await professionalStats({ city, specialty });
  const { intro } = specialtyInCityCopy(s.name, c.name, c.state, stats);
  const path = `/locations/${city}/${specialty}/`;
  return {
    title: `${s.name} in ${c.name}`,
    description: intro,
    alternates: { canonical: path },
    openGraph: openGraph({ path, title: `${s.name} in ${c.name} | DoctorDM`, description: intro }),
    robots: landingRobots(stats.total, Number((await searchParams).page) || 1),
  };
}

export default async function CitySpecialtyPage({ params, searchParams }: Props) {
  const { city, specialty } = await params;
  const place = await placeTarget(city, specialty);
  if (place) return <PlaceLanding target={place} page={Number((await searchParams).page) || 1} />;
  const { c, s } = await load(city, specialty);
  if (!c || !s) notFound();
  // Clinics for this specialty, useful while few doctors are listed.
  const places = await getCityPlaces(city);
  const cares = caresForSpecialty(specialty).map((x) => x.slug);
  const clinics = places ? topicLinks(places).filter((l) => cares.includes(l.slug)) : [];
  const stats = await professionalStats({ city, specialty });
  const copy = specialtyInCityCopy(s.name, c.name, c.state, stats);
  return (
    <>
      <PageHeader
        title={`${s.name} in ${c.name}`}
        intro={copy.intro}
        breadcrumbs={[
          { href: '/locations/', label: 'Locations' },
          { href: `/locations/${c.slug}/`, label: c.name },
          { label: s.name },
        ]}
      />
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        <LandingLinks title={`Clinics and hospitals in ${c.name}`} links={clinics} />
        <ProfessionalResults
          filter={{ city, specialty }}
          page={Number((await searchParams).page) || 1}
          basePath={`/locations/${city}/${specialty}/`}
        />
        <LandingFaq faqs={copy.faqs} />
      </div>
    </>
  );
}
