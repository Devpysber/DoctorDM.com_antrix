import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { SpecialtyIcon } from '@/components/specialty-icon';
import { listSpecialties } from '@/lib/directory';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Specialties',
  alternates: { canonical: '/specialties/' },
};

export default async function SpecialtiesPage() {
  const specialties = await listSpecialties();
  const groups = new Map<string, typeof specialties>();
  for (const s of specialties) {
    const key = s.category ?? 'Other';
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  return (
    <>
      <PageHeader
        title="Specialties"
        intro="Browse healthcare professionals by the area they practise in."
        breadcrumbs={[{ label: 'Specialties' }]}
      />
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6">
        {[...groups.entries()].map(([group, items]) => (
          <section key={group}>
            <h2 className="text-xl font-semibold">{group}</h2>
            <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((s) => (
                <li key={s.slug}>
                  <Link
                    href={`/specialties/${s.slug}/`}
                    className="group flex items-center gap-3 rounded-lg border border-border bg-card p-4 transition hover:border-primary/40 hover:shadow-md"
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-soft text-primary group-hover:bg-primary group-hover:text-primary-foreground">
                      <SpecialtyIcon slug={s.slug} className="h-5 w-5" />
                    </span>
                    <span className="flex-1">
                      <span className="block font-semibold text-secondary">{s.name}</span>
                      {s.synonyms.length > 0 && (
                        <span className="text-xs text-muted-foreground">
                          Also: {s.synonyms.join(', ')}
                        </span>
                      )}
                    </span>
                    <span className="text-sm text-muted-foreground">{s.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
