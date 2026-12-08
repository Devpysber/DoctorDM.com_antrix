import type { Metadata } from 'next';
import { SearchX } from 'lucide-react';
import { FilterPanel, FilterSelect } from '@/components/filter-panel';
import { OrderingNote } from '@/components/ordering-note';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { ProfessionalCard } from '@/components/professional-card';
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
  const localities = city
    ? city.localities
    : cities.flatMap((c) => c.localities.map((l) => ({ ...l, name: `${l.name}, ${c.name}` })));

  return (
    <>
      <PageHeader
        title={city ? `Healthcare professionals in ${city.name}` : 'Find a Doctor'}
        intro="Search doctors, dentists, therapists and other healthcare professionals. Each profile shows what has been verified."
        breadcrumbs={[{ label: 'Find a Doctor' }]}
      />
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[280px_1fr]">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <FilterPanel action="/find-a-doctor/" q={sp.q}>
            <FilterSelect
              name="category"
              label="Category"
              value={sp.category}
              anyLabel="All categories"
              options={categories.map((c) => ({ value: c.slug, label: c.name }))}
            />
            <FilterSelect
              name="specialty"
              label="Specialty"
              value={sp.specialty}
              anyLabel="All specialties"
              options={specialties.map((s) => ({ value: s.slug, label: s.name }))}
            />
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
            <label className="flex items-center gap-2 text-sm font-medium text-secondary">
              <input
                type="checkbox"
                name="verified"
                value="1"
                defaultChecked={sp.verified === '1'}
                className="h-4 w-4 rounded border-input accent-[var(--primary)]"
              />
              Registration verified only
            </label>
          </FilterPanel>
        </aside>
        <section aria-labelledby="results-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="results-heading" className="text-lg font-semibold">
              {result.total} professional{result.total === 1 ? '' : 's'}
              {sp.q && <span className="font-normal text-muted-foreground"> for “{sp.q}”</span>}
            </h2>
            <OrderingNote />
          </div>
          {result.items.length === 0 ? (
            <div className="mt-8 rounded-lg border border-dashed border-border p-12 text-center">
              <SearchX className="mx-auto h-10 w-10 text-muted-foreground" />
              <p className="mt-4 font-semibold text-secondary">
                No professionals match these filters.
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a broader search or clear a filter.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {result.items.map((p) => (
                <ProfessionalCard key={p.id} p={p} />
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
      </div>
    </>
  );
}
