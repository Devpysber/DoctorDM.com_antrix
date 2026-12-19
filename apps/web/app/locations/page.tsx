import type { Metadata } from 'next';
import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { listCities } from '@/lib/directory';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Locations',
  alternates: { canonical: '/locations/' },
};

export default async function LocationsPage() {
  const cities = await listCities();
  return (
    <>
      <PageHeader
        title="Locations"
        intro="Find healthcare professionals and institutions by city."
        breadcrumbs={[{ label: 'Locations' }]}
      />
      <ul className="mx-auto grid max-w-7xl gap-4 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
        {cities.map((c) => (
          <li key={c.slug} className="rounded-lg border border-border bg-card p-5">
            <Link
              href={`/locations/${c.slug}/`}
              className="flex items-center gap-2 text-lg font-semibold text-secondary hover:text-primary"
            >
              <MapPin className="h-5 w-5 text-primary" /> {c.name}
            </Link>
            <p className="mt-1 text-sm text-muted-foreground">
              {c.state} · {c.professionals} professionals · {c.institutions} institutions
            </p>
            {c.localities.length > 0 && (
              <p className="mt-3 text-xs text-muted-foreground">
                {c.localities.map((l) => l.name).join(' · ')}
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
