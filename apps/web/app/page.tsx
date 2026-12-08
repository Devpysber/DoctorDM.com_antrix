import { Button, Card } from '@doctordm/ui';
import {
  BadgeCheck,
  Building2,
  ClipboardCheck,
  FileSearch,
  HeartHandshake,
  MapPin,
  MessageSquareWarning,
  ShieldCheck,
} from 'lucide-react';
import Link from 'next/link';
import { InstitutionCard } from '@/components/institution-card';
import { SearchForm } from '@/components/search-form';
import { Section } from '@/components/section';
import { SpecialtyIcon } from '@/components/specialty-icon';
import { directoryTotals, listCities, listSpecialties, searchInstitutions } from '@/lib/directory';

export const dynamic = 'force-dynamic';

/** PRD 5.2, section 3: the specialties featured on the homepage. */
const FEATURED_SPECIALTIES = [
  'cardiology',
  'dermatology',
  'general-dentistry',
  'orthopaedics',
  'paediatrics',
  'neurology',
  'ophthalmology',
  'physiotherapy',
];

export default async function HomePage() {
  const [cities, specialties, institutions, totals] = await Promise.all([
    listCities(),
    listSpecialties(),
    searchInstitutions({}),
    directoryTotals(),
  ]);
  const featured = FEATURED_SPECIALTIES.map((slug) =>
    specialties.find((s) => s.slug === slug),
  ).filter((s): s is NonNullable<typeof s> => Boolean(s));
  const activeCities = cities.filter((c) => c.institutions > 0 || c.professionals > 0);

  return (
    <>
      {/* Section 2 — Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-primary-soft via-primary-soft/60 to-background">
        <div
          aria-hidden="true"
          className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -left-32 top-40 h-80 w-80 rounded-full bg-accent/10 blur-3xl"
        />
        <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
          <p className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-xs font-semibold text-primary shadow-sm ring-1 ring-primary/15">
            <ShieldCheck className="h-3.5 w-3.5" /> Every verified label says exactly what was
            checked
          </p>
          <h1 className="mt-6 max-w-4xl text-4xl font-extrabold leading-tight sm:text-5xl lg:text-6xl">
            Find the Right Healthcare Information.{' '}
            <span className="text-primary">All in One Place.</span>
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
            Discover healthcare professionals, clinics and hospitals. Access accurate professional
            and institutional information.
          </p>
          <div className="mt-10 max-w-5xl">
            <SearchForm cities={cities} />
          </div>
          <dl className="mt-10 flex flex-wrap gap-x-10 gap-y-4 text-sm">
            {[
              [totals.professionals, 'healthcare professionals'],
              [totals.institutions, 'clinics and hospitals'],
              [totals.cities, 'cities'],
            ].map(([n, label]) => (
              <div key={label} className="flex items-baseline gap-2">
                <dt className="sr-only">{label}</dt>
                <dd className="font-heading text-2xl font-bold text-secondary">{n}</dd>
                <span className="text-muted-foreground">{label}</span>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Section 3 — Browse specialties */}
      <Section
        title="Browse by specialty"
        intro="Find professionals by the area of healthcare they practise in."
        action={{ href: '/specialties/', label: 'All specialties' }}
        className="pt-16"
      >
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {featured.map((s) => (
            <li key={s.slug}>
              <Link
                href={`/specialties/${s.slug}/`}
                className="group flex h-full flex-col items-start gap-3 rounded-lg border border-border bg-card p-4 transition sm:flex-row sm:items-center hover:border-primary/40 hover:shadow-md"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary transition group-hover:bg-primary group-hover:text-primary-foreground">
                  <SpecialtyIcon slug={s.slug} className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold text-secondary">{s.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {s.count} professional{s.count === 1 ? '' : 's'}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {/* Section 4 — Browse by city */}
      <Section
        title="Browse by city"
        intro="Cities with listings in the DoctorDM directory."
        action={{ href: '/locations/', label: 'All locations' }}
      >
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {activeCities.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/locations/${c.slug}/`}
                className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3.5 transition hover:border-primary/40 hover:shadow-md"
              >
                <span className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 text-primary" />
                  <span>
                    <span className="block font-semibold text-secondary">{c.name}</span>
                    <span className="text-xs text-muted-foreground">{c.state}</span>
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {c.institutions + c.professionals} listings
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {/* Section 5 — Healthcare institutions */}
      <Section
        title="Clinics and hospitals"
        intro="Institutions listed with their locations, departments and facilities."
        action={{ href: '/hospitals/', label: 'Browse hospitals' }}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {institutions.items.slice(0, 6).map((i) => (
            <InstitutionCard key={i.id} i={i} />
          ))}
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button variant="outline" asChild>
            <Link href="/hospitals/">All hospitals</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/clinics/">All clinics and centres</Link>
          </Button>
        </div>
      </Section>

      {/* Sections 6 & 7 — Professionals and institutions */}
      <section className="mx-auto mt-20 grid max-w-7xl gap-4 px-4 sm:px-6 lg:grid-cols-2">
        <div className="relative overflow-hidden rounded-xl bg-secondary p-8 text-secondary-foreground sm:p-10">
          <div
            aria-hidden="true"
            className="absolute -bottom-16 -right-16 h-56 w-56 rounded-full bg-primary/40 blur-2xl"
          />
          <BadgeCheck className="relative h-10 w-10 text-accent" />
          <h2 className="relative mt-5 text-2xl font-bold text-secondary-foreground sm:text-3xl">
            Are You a Healthcare Professional?
          </h2>
          <p className="relative mt-3 max-w-md text-secondary-foreground/80">
            Your profile may already be listed. Claim it to keep your qualifications, registration
            and practice details accurate. Claims are reviewed against official registers.
          </p>
          <Button variant="accent" size="lg" className="relative mt-7" asChild>
            <Link href="/claim-profile/">Find and Claim Your Profile</Link>
          </Button>
        </div>
        <div className="relative overflow-hidden rounded-xl border border-border bg-card p-8 sm:p-10">
          <Building2 className="h-10 w-10 text-primary" />
          <h2 className="mt-5 text-2xl font-bold sm:text-3xl">For clinics and hospitals</h2>
          <p className="mt-3 max-w-md text-muted-foreground">
            Manage every location, department, facility and affiliated professional from one
            account, with software built for healthcare teams by Psyber Technologies.
          </p>
          <Button size="lg" className="mt-7" asChild>
            <Link href="/institutions/">Explore institution tools</Link>
          </Button>
        </div>
      </section>

      {/* Section 8 — Healthcare resources */}
      <Section
        title="Healthcare resources"
        intro="Educational articles reviewed by qualified medical reviewers. Coming soon."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            [
              'Understanding medical registration in India',
              'What a registration number tells you, and how to check it.',
            ],
            [
              'Choosing the right specialist',
              'How specialties differ, and when a referral from a GP helps.',
            ],
            [
              'Preparing for a consultation',
              'Questions to ask and documents to bring to an appointment.',
            ],
          ].map(([title, text]) => (
            <Card key={title} className="p-6">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Coming soon
              </span>
              <h3 className="mt-2 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{text}</p>
            </Card>
          ))}
        </div>
      </Section>

      {/* Section 9 — Trust and transparency */}
      <Section
        title="Trust and transparency"
        intro="How DoctorDM collects, checks and corrects information."
        action={{ href: '/verification-policy/', label: 'Read the verification policy' }}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [
              ShieldCheck,
              'What verification means',
              'A label lists exactly what was checked, against which source, and when. It is not an endorsement of clinical skill.',
            ],
            [
              FileSearch,
              'How information is collected',
              'From official registers, institutions and professionals themselves. Each record keeps its source.',
            ],
            [
              ClipboardCheck,
              'How profiles are claimed',
              'Professionals verify their contact details and submit documents. Our team reviews every claim.',
            ],
            [
              MessageSquareWarning,
              'How corrections work',
              'Anyone can report incorrect information. Reports are reviewed and changes are recorded.',
            ],
          ].map(([Icon, title, text]) => {
            const I = Icon as typeof ShieldCheck;
            return (
              <div key={title as string} className="rounded-lg bg-muted p-6">
                <I className="h-7 w-7 text-primary" />
                <h3 className="mt-4 font-semibold">{title as string}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{text as string}</p>
              </div>
            );
          })}
        </div>
        <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <HeartHandshake className="h-4 w-4 text-primary" />
          Listings are ordered by relevance, location or name. DoctorDM never sells rankings or
          patient referrals.
        </p>
      </Section>
    </>
  );
}
