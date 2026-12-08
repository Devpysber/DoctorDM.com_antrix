import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { ProfessionalResults } from '@/components/professional-results';
import { listCities, listSpecialties } from '@/lib/directory';
import { landingRobots } from '@/lib/landing';
import Link from 'next/link';
import { openGraph } from '@/lib/site';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const s = (await listSpecialties()).find((x) => x.slug === slug);
  if (!s) return { title: 'Not found' };
  const description = `${s.count} ${s.name.toLowerCase()} professionals listed on DoctorDM across India, with qualifications, practice locations and registration verification status.`;
  const path = `/specialties/${slug}/`;
  return {
    title: `${s.name} specialists in India`,
    description,
    alternates: { canonical: path },
    openGraph: openGraph({ path, title: `${s.name} specialists | DoctorDM`, description }),
    robots: landingRobots(s.count, Number((await searchParams).page) || 1),
  };
}

export default async function SpecialtyPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const [specialties, cities] = await Promise.all([listSpecialties(), listCities()]);
  const s = specialties.find((x) => x.slug === slug);
  if (!s) notFound();
  return (
    <>
      <PageHeader
        title={s.name}
        intro={`Healthcare professionals practising ${s.name.toLowerCase()}.`}
        breadcrumbs={[{ href: '/specialties/', label: 'Specialties' }, { label: s.name }]}
      >
        <div className="flex flex-wrap gap-2">
          {cities
            .filter((c) => c.professionals > 0)
            .map((c) => (
              <Link
                key={c.slug}
                href={`/locations/${c.slug}/${s.slug}/`}
                className="rounded-full border border-border bg-card px-3 py-1 text-sm hover:border-primary/40 hover:text-primary"
              >
                {s.name} in {c.name}
              </Link>
            ))}
        </div>
      </PageHeader>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <ProfessionalResults
          filter={{ specialty: slug }}
          page={Number((await searchParams).page) || 1}
          basePath={`/specialties/${slug}/`}
        />
      </div>
    </>
  );
}
