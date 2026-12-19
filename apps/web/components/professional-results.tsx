import Link from 'next/link';
import { OrderingNote } from '@/components/ordering-note';
import { Pagination } from '@/components/pagination';
import { ProfessionalCard } from '@/components/professional-card';
import { type ProfessionalSearch, searchProfessionals } from '@/lib/directory';

/** A professional result grid for a fixed filter (specialty and/or city landing pages). */
export async function ProfessionalResults({
  filter,
  page,
  basePath,
}: {
  filter: ProfessionalSearch;
  page: number;
  basePath: string;
}) {
  const result = await searchProfessionals({ ...filter, page });
  return (
    <section aria-labelledby="results-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="results-heading" className="text-lg font-semibold">
          {result.total === 0
            ? 'Doctors and healthcare professionals'
            : `${result.total} professional${result.total === 1 ? '' : 's'}`}
        </h2>
        {result.total > 0 && <OrderingNote />}
      </div>
      {result.total === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-border p-8 text-center">
          <p className="text-muted-foreground">No professionals are listed here yet.</p>
          <p className="mt-2 font-medium">
            Are you a doctor or healthcare professional practising here? Get a free, verified
            profile.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3 text-sm">
            <Link
              href="/claim-profile/new/"
              className="rounded-md bg-primary px-4 py-2 font-medium text-primary-foreground hover:bg-primary/90"
            >
              Get listed free
            </Link>
            <Link
              href="/claim-profile/"
              className="rounded-md border border-border px-4 py-2 font-medium hover:border-primary/40 hover:text-primary"
            >
              Claim an existing profile
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {result.items.map((p) => (
            <ProfessionalCard key={p.id} p={p} layout="row" />
          ))}
        </div>
      )}
      <Pagination page={result.page} pageCount={result.pageCount} basePath={basePath} params={{}} />
    </section>
  );
}
