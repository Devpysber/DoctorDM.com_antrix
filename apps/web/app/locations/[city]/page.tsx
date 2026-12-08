import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { InstitutionCard } from '@/components/institution-card';
import { PageHeader } from '@/components/page-header';
import { ProfessionalResults } from '@/components/professional-results';
import { listCities, listSpecialties, searchInstitutions } from '@/lib/directory';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ city: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city } = await params;
  const c = (await listCities()).find((x) => x.slug === city);
  return c
    ? {
        title: `Doctors, clinics and hospitals in ${c.name}`,
        alternates: { canonical: `/locations/${city}/` },
      }
    : { title: 'Not found' };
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
  return (
    <>
      <PageHeader
        title={`Healthcare in ${c.name}`}
        intro={`Professionals, clinics and hospitals in ${c.name}, ${c.state}.`}
        breadcrumbs={[{ href: '/locations/', label: 'Locations' }, { label: c.name }]}
      >
        <div className="flex flex-wrap gap-2">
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
