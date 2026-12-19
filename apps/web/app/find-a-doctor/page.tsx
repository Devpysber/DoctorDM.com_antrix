import type { Metadata } from 'next';
import { Building2, Hospital, SearchX, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@doctordm/ui';
import { FilterCheckbox, FilterPanel, FilterSelect } from '@/components/filter-panel';
import { OrderingNote } from '@/components/ordering-note';
import { OccasionBanner } from '@/components/occasion-theme';
import { PageHeader } from '@/components/page-header';
import { Pagination } from '@/components/pagination';
import { ProfessionalCard } from '@/components/professional-card';
import { ResultsAside } from '@/components/results-aside';
import {
  directoryTotals,
  institutionKindTotals,
  listCategories,
  listCities,
  listSpecialties,
  searchProfessionals,
} from '@/lib/directory';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Find a Doctor',
  description: 'Search healthcare professionals by name, specialty, city and locality.',
  alternates: { canonical: '/find-a-doctor/' },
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
  // With no results, tell apart "nothing matches these filters" from "no doctor profiles are
  // published yet" (the first import was clinics and hospitals only).
  const directoryEmpty = result.total === 0 && (await directoryTotals()).professionals === 0;
  const kindTotals = directoryEmpty ? await institutionKindTotals() : null;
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
      <OccasionBanner className="mt-6" />
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <section aria-labelledby="results-heading" className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="results-heading" className="text-lg font-semibold">
              {kindTotals
                ? 'Doctor profiles'
                : `${result.total.toLocaleString('en-IN')} professional${result.total === 1 ? '' : 's'} found`}
              {sp.q && <span className="font-normal text-muted-foreground"> for “{sp.q}”</span>}
            </h2>
            <OrderingNote />
          </div>
          {kindTotals ? (
            <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-card">
              <div className="bg-gradient-to-br from-primary-soft/70 to-card p-8 sm:p-10">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Coming soon
                </p>
                <p className="mt-2 font-heading text-xl font-bold text-secondary sm:text-2xl">
                  Doctor profiles are being added
                </p>
                <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                  DoctorDM has started with clinics and hospitals. Individual doctor profiles are
                  published as doctors join and their registration is checked, so none are listed
                  yet. In the meantime, you can find a clinic or hospital near you.
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  <Button asChild>
                    <Link href="/clinics/">
                      <Building2 className="h-4 w-4" /> Browse{' '}
                      {kindTotals.clinics.toLocaleString('en-IN')} clinics
                    </Link>
                  </Button>
                  <Button variant="outline" asChild>
                    <Link href="/hospitals/">
                      <Hospital className="h-4 w-4" /> Browse{' '}
                      {kindTotals.hospitals.toLocaleString('en-IN')} hospitals
                    </Link>
                  </Button>
                </div>
              </div>
              <div className="flex flex-col gap-3 border-t border-border p-6 sm:flex-row sm:items-center sm:justify-between sm:px-10">
                <p className="flex items-start gap-3 text-sm text-muted-foreground">
                  <UserPlus className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <span>
                    <span className="font-semibold text-secondary">Are you a doctor?</span> Be among
                    the first listed. It is free, and your registration is checked before your
                    profile goes live.
                  </span>
                </p>
                <Button variant="accent" className="shrink-0" asChild>
                  <Link href="/claim-profile/new/">Get listed</Link>
                </Button>
              </div>
            </div>
          ) : result.items.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-border bg-card p-12 text-center">
              <SearchX className="mx-auto h-10 w-10 text-muted-foreground" />
              <p className="mt-4 font-semibold text-secondary">
                No professionals match these filters.
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a broader search or{' '}
                <Link href="/find-a-doctor/" className="font-medium text-primary hover:underline">
                  clear all filters
                </Link>
                .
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
