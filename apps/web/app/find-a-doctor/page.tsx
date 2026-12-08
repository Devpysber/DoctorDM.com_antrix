import type { Metadata } from 'next';
import { SearchX } from 'lucide-react';
import { FilterCheckbox, FilterPanel, FilterSelect } from '@/components/filter-panel';
import { OrderingNote } from '@/components/ordering-note';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { ProfessionalCard } from '@/components/professional-card';
import { ResultsAside } from '@/components/results-aside';
import { listCategories, listCities, listSpecialties, searchProfessionals } from '@/lib/directory';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Find a Doctor',
  description: 'Search healthcare professionals by name, specialty, city and locality.',
};

type Params = {
  q?: string;
  city?: string;
  locality?: string;
  specialty?: string;
  category?: string;
  verified?: string;
  page?: string;
};

export default async function FindADoctorPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams;
  const [cities, specialties, categories, result] = await Promise.all([
    listCities(),
    listSpecialties(),
    listCategories(),
    searchProfessionals({
      q: sp.q,
      city: sp.city,
      locality: sp.locality,
      specialty: sp.specialty,
      category: sp.category,
      verified: sp.verified === '1',
      page: Number(sp.page) || 1,
    }),
  ]);
  const city = cities.find((c) => c.slug === sp.city);
  const specialty = specialties.find((s) => s.slug === sp.specialty);
  const locality = city?.localities.find((l) => l.slug === sp.locality);
  const localities = city
    ? city.localities
    : cities.flatMap((c) => c.localities.map((l) => ({ ...l, name: `${l.name}, ${c.name}` })));
  const who = specialty
    ? `${specialty.name} professionals`
    : 'Doctors and healthcare professionals';
  const where = locality ? `${locality.name}, ${city?.name}` : city?.name;
  const title = where || specialty ? `${who}${where ? ` in ${where}` : ''}` : 'Find a Doctor';

  return (
    <>
      <PageHeader
        title={title}
        intro="Search doctors, dentists, therapists and other healthcare professionals. Each profile shows what has been verified."
        breadcrumbs={[
          { href: city ? '/find-a-doctor/' : undefined, label: 'Find a Doctor' },
          ...(city ? [{ label: city.name }] : []),
        ]}
      >
        <FilterPanel action="/find-a-doctor/" q={sp.q}>
          <FilterSelect
            name="city"
            label="City"
            value={sp.city}
            anyLabel="All cities"
            options={cities.map((c) => ({ value: c.slug, label: c.name }))}
          />
          <FilterSelect
            name="locality"
            label="Locality"
            value={sp.locality}
            anyLabel="Any locality"
            options={localities.map((l) => ({ value: l.slug, label: l.name }))}
          />
          <FilterSelect
            name="specialty"
            label="Specialty"
            value={sp.specialty}
            anyLabel="All specialties"
            options={specialties.map((s) => ({ value: s.slug, label: s.name }))}
          />
          <FilterSelect
            name="category"
            label="Category"
            value={sp.category}
            anyLabel="All categories"
            options={categories.map((c) => ({ value: c.slug, label: c.name }))}
          />
          <FilterCheckbox
            name="verified"
            label="Registration verified"
            checked={sp.verified === '1'}
          />
        </FilterPanel>
      </PageHeader>
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_300px]">
        <section aria-labelledby="results-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="results-heading" className="text-lg font-semibold">
              {result.total} professional{result.total === 1 ? '' : 's'} found
              {sp.q && <span className="font-normal text-muted-foreground"> for “{sp.q}”</span>}
            </h2>
            <OrderingNote />
          </div>
          {result.items.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-border bg-card p-12 text-center">
              <SearchX className="mx-auto h-10 w-10 text-muted-foreground" />
              <p className="mt-4 font-semibold text-secondary">
                No professionals match these filters.
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a broader search or clear a filter.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {result.items.map((p) => (
                <ProfessionalCard key={p.id} p={p} layout="row" />
              ))}
            </div>
          )}
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            basePath="/find-a-doctor/"
            params={{
              q: sp.q,
              city: sp.city,
              locality: sp.locality,
              specialty: sp.specialty,
              category: sp.category,
              verified: sp.verified,
            }}
          />
        </section>
        <ResultsAside />
      </div>
    </>
  );
}
