import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { LandingFaq } from '@/components/landing-faq';
import { PageHeader } from '@/components/page-header';
import { ProfessionalResults } from '@/components/professional-results';
import { listCities, listSpecialties } from '@/lib/directory';
import { landingRobots, professionalStats, specialtyInCityCopy } from '@/lib/landing';
import { openGraph } from '@/lib/site';

export const dynamic = 'force-dynamic';
type Props = {
  params: Promise<{ city: string; specialty: string }>;
  searchParams: Promise<{ page?: string }>;
};

async function load(city: string, specialty: string) {
  const [cities, specialties] = await Promise.all([listCities(), listSpecialties()]);
  return {
    c: cities.find((x) => x.slug === city),
    s: specialties.find((x) => x.slug === specialty),
  };
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { city, specialty } = await params;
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
  const { c, s } = await load(city, specialty);
  if (!c || !s) notFound();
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
