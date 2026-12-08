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
          {result.total} professional{result.total === 1 ? '' : 's'}
        </h2>
        <OrderingNote />
      </div>
      {result.total === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-border p-10 text-center text-muted-foreground">
          No professionals are listed here yet.
        </p>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {result.items.map((p) => (
            <ProfessionalCard key={p.id} p={p} />
          ))}
        </div>
      )}
      <Pagination page={result.page} pageCount={result.pageCount} basePath={basePath} params={{}} />
    </section>
  );
}
