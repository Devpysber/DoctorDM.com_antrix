import { SearchX } from 'lucide-react';
import Link from 'next/link';
import { FilterPanel, FilterSelect } from '@/components/filter-panel';
import { InstitutionCard } from '@/components/institution-card';
import { OrderingNote } from '@/components/ordering-note';
import { OccasionBanner } from '@/components/occasion-theme';
import { PageHeader } from '@/components/page-header';
import { ResultsAside } from '@/components/results-aside';
import { Pagination } from '@/components/pagination';
import { institutionTypeText } from '@/lib/format';
import {
  CLINIC_TYPES,
  isClinicType,
  type InstitutionKind,
  PAGE_SIZE,
  listCities,
  institutionFilterFacets,
  searchInstitutions,
} from '@/lib/directory';

export type InstitutionParams = {
  q?: string;
  city?: string;
  locality?: string;
  department?: string;
  type?: string;
  page?: string;
};

const COPY: Record<
  InstitutionKind,
  { title: string; titlePlural: string; noun: string; plural: string; intro: string; path: string }
> = {
  hospital: {
    title: 'Find a Hospital',
    titlePlural: 'Hospitals',
    noun: 'hospital',
    plural: 'hospitals',
    intro:
      'Hospitals across India with their address, contact details and departments. Each listing shows whether it has been claimed and what has been verified.',
    path: '/hospitals/',
  },
  clinic: {
    title: 'Find a Clinic',
    titlePlural: 'Clinics and centres',
    noun: 'clinic or centre',
    plural: 'clinics and centres',
    intro:
      'Clinics, dental clinics, diagnostic and physiotherapy centres near you. Each listing shows whether it has been claimed and what has been verified.',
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
  const [cities, { departments, localityIds }, result] = await Promise.all([
    listCities(),
    institutionFilterFacets(kind),
    searchInstitutions({
      kind,
      type: sp.type,
      q: sp.q,
      city: sp.city,
      locality: sp.locality,
      department: sp.department,
      page: Number(sp.page) || 1,
    }),
  ]);
  const city = cities.find((c) => c.slug === sp.city);
  const typeLabel =
    kind === 'clinic' && isClinicType(sp.type) ? `${institutionTypeText(sp.type)}s` : undefined;
  const first = (result.page - 1) * PAGE_SIZE + 1;
  const last = Math.min(result.page * PAGE_SIZE, result.total);
  const localities = (
    city
      ? city.localities
      : cities.flatMap((c) => c.localities.map((l) => ({ ...l, name: `${l.name}, ${c.name}` })))
  ).filter((l) => localityIds.has(l.id) || l.slug === sp.locality);
  return (
    <>
      <PageHeader
        title={
          typeLabel || city
            ? `${typeLabel ?? copy.titlePlural}${city ? ` in ${city.name}` : ''}`
            : copy.title
        }
        intro={copy.intro}
        breadcrumbs={[{ label: copy.title }]}
      >
        <FilterPanel action={copy.path} q={sp.q}>
          <FilterSelect
            name="city"
            label="City"
            value={sp.city}
            anyLabel="All cities"
            options={cities
              .filter((c) => c.institutions > 0 || c.slug === sp.city)
              .map((c) => ({ value: c.slug, label: c.name }))}
          />
          {kind === 'clinic' && (
            <FilterSelect
              name="type"
              label="Type"
              value={sp.type}
              anyLabel="All types"
              options={CLINIC_TYPES.filter((t) => t !== 'OTHER').map((t) => ({
                value: t,
                label: institutionTypeText(t),
              }))}
            />
          )}
          {/* Hide filters that have nothing to choose from yet (imported listings have no
              localities or departments), so the bar only offers choices that work. */}
          {localities.length > 0 && (
            <FilterSelect
              name="locality"
              label="Locality"
              value={sp.locality}
              anyLabel="Any locality"
              options={localities.map((l) => ({ value: l.slug, label: l.name }))}
            />
          )}
          {departments.length > 0 && (
            <FilterSelect
              name="department"
              label="Department"
              value={sp.department}
              anyLabel="Any department"
              options={departments.map((d) => ({ value: d.slug, label: d.name }))}
            />
          )}
        </FilterPanel>
      </PageHeader>
      <OccasionBanner className="mt-6" />
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-labelledby="results-heading" className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="results-heading" className="text-lg font-semibold">
              {result.total.toLocaleString('en-IN')} {result.total === 1 ? copy.noun : copy.plural}
              {sp.q && <span className="font-normal text-muted-foreground"> for “{sp.q}”</span>}
              {result.total > PAGE_SIZE && (
                <span className="block text-sm font-normal text-muted-foreground">
                  Showing {first.toLocaleString('en-IN')}–{last.toLocaleString('en-IN')}
                </span>
              )}
            </h2>
            <OrderingNote />
          </div>
          {result.items.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-border bg-card p-12 text-center">
              <SearchX className="mx-auto h-10 w-10 text-muted-foreground" />
              <p className="mt-4 font-semibold text-secondary">Nothing matches these filters.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a broader search or{' '}
                <Link href={copy.path} className="font-medium text-primary hover:underline">
                  clear all filters
                </Link>
                .
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {result.items.map((i) => (
                <InstitutionCard key={i.id} i={i} layout="row" />
              ))}
            </div>
          )}
          <Pagination
            page={result.page}
            pageCount={result.pageCount}
            basePath={copy.path}
            params={{
              q: sp.q,
              city: sp.city,
              type: sp.type,
              locality: sp.locality,
              department: sp.department,
            }}
          />
        </section>
        <ResultsAside audience="institution" />
      </div>
    </>
  );
}
