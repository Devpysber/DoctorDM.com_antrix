import { SearchX } from 'lucide-react';
import { FilterPanel, FilterSelect } from '@/components/filter-panel';
import { InstitutionCard } from '@/components/institution-card';
import { OrderingNote } from '@/components/ordering-note';
import { PageHeader } from '@/components/page-header';
import { ResultsAside } from '@/components/results-aside';
import { Pagination } from '@/components/pagination';
import {
  type InstitutionKind,
  listCities,
  listDepartments,
  searchInstitutions,
} from '@/lib/directory';

export type InstitutionParams = {
  q?: string;
  city?: string;
  locality?: string;
  department?: string;
  page?: string;
};

const COPY: Record<
  InstitutionKind,
  { title: string; noun: string; plural: string; intro: string; path: string }
> = {
  hospital: {
    title: 'Find a Hospital',
    noun: 'hospital',
    plural: 'hospitals',
    intro: 'Hospitals with their locations, departments, facilities and affiliated professionals.',
    path: '/hospitals/',
  },
  clinic: {
    title: 'Find a Clinic',
    noun: 'clinic or centre',
    plural: 'clinics and centres',
    intro: 'Clinics, diagnostic centres and therapy centres near you.',
    path: '/clinics/',
  },
};

export async function InstitutionDirectory({
  kind,
  sp,
}: {
  kind: InstitutionKind;
  sp: InstitutionParams;
}) {
  const copy = COPY[kind];
  const [cities, departments, result] = await Promise.all([
    listCities(),
    listDepartments(),
    searchInstitutions({
      kind,
      q: sp.q,
      city: sp.city,
      locality: sp.locality,
      department: sp.department,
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
        title={city ? `${copy.title} in ${city.name}` : copy.title}
        intro={copy.intro}
        breadcrumbs={[{ label: copy.title }]}
      >
        <FilterPanel action={copy.path} q={sp.q}>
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
            name="department"
            label="Department"
            value={sp.department}
            anyLabel="Any department"
            options={departments.map((d) => ({ value: d.slug, label: d.name }))}
          />
        </FilterPanel>
      </PageHeader>
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_300px]">
        <section aria-labelledby="results-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="results-heading" className="text-lg font-semibold">
              {result.total} {result.total === 1 ? copy.noun : copy.plural}
            </h2>
            <OrderingNote />
          </div>
          {result.items.length === 0 ? (
            <div className="mt-8 rounded-lg border border-dashed border-border p-12 text-center">
              <SearchX className="mx-auto h-10 w-10 text-muted-foreground" />
              <p className="mt-4 font-semibold text-secondary">Nothing matches these filters.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a broader search or clear a filter.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {result.items.map((i) => (
                <InstitutionCard key={i.id} i={i} />
              ))}
            </div>
          )}
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            basePath={copy.path}
            params={{ q: sp.q, city: sp.city, locality: sp.locality, department: sp.department }}
          />
        </section>
        <ResultsAside audience="institution" />
      </div>
    </>
  );
}
