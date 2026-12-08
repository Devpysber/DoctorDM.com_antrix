import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { ProfessionalResults } from '@/components/professional-results';
import { listCities, listSpecialties } from '@/lib/directory';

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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, specialty } = await params;
  const { c, s } = await load(city, specialty);
  return c && s
    ? {
        title: `${s.name} in ${c.name}`,
        alternates: { canonical: `/locations/${city}/${specialty}/` },
      }
    : { title: 'Not found' };
}

export default async function CitySpecialtyPage({ params, searchParams }: Props) {
  const { city, specialty } = await params;
  const { c, s } = await load(city, specialty);
  if (!c || !s) notFound();
  return (
    <>
      <PageHeader
        title={`${s.name} in ${c.name}`}
        breadcrumbs={[
          { href: '/locations/', label: 'Locations' },
          { href: `/locations/${c.slug}/`, label: c.name },
          { label: s.name },
        ]}
      />
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <ProfessionalResults
          filter={{ city, specialty }}
          page={Number((await searchParams).page) || 1}
          basePath={`/locations/${city}/${specialty}/`}
        />
      </div>
    </>
  );
}
