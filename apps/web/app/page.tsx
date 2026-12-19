import { Button, Card } from '@doctordm/ui';
import {
  ArrowRight,
  BadgeCheck,
  Building,
  Building2,
  Hospital,
  Navigation,
  Search,
  Stethoscope,
  ClipboardCheck,
  FileSearch,
  HeartHandshake,
  MapPin,
  MessageSquareWarning,
  ShieldCheck,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { InstitutionCard } from '@/components/institution-card';
import { SearchForm } from '@/components/search-form';
import { Section } from '@/components/section';
import { SpecialtyIcon } from '@/components/specialty-icon';
import { directoryTotals, listCities, listSpecialties, searchInstitutions } from '@/lib/directory';
import { OccasionBanner } from '@/components/occasion-theme';
import { openGraph, SITE_DESCRIPTION, SITE_NAME } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  alternates: { canonical: '/' },
  openGraph: openGraph({ path: '/', title: SITE_NAME, description: SITE_DESCRIPTION }),
};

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

/** Quick-pick tiles under the hero search. */
const SERVICES = [
  {
    href: '/find-a-doctor/',
    title: 'Find a doctor',
    text: 'By name, specialty or area',
    icon: Stethoscope,
    tone: 'bg-primary-soft text-primary',
  },
  {
    href: '/clinics/',
    title: 'Clinics',
    text: 'Clinics, dental and diagnostic centres',
    icon: Building,
    tone: 'bg-sky-100 text-sky-700',
  },
  {
    href: '/hospitals/',
    title: 'Hospitals',
    text: 'Departments and facilities',
    icon: Hospital,
    tone: 'bg-indigo-100 text-indigo-700',
  },
  {
    href: '/claim-profile/',
    title: 'Claim your profile',
    text: 'For doctors and professionals',
    icon: BadgeCheck,
    tone: 'bg-orange-100 text-orange-700',
  },
];

/**
 * Plain-language concerns mapped to the specialty that usually helps. Navigation only: no
 * symptom checking, diagnosis or consultation (DoctorDM is not a telemedicine product).
 */
const CONCERNS = [
  { label: 'Tooth pain or braces', who: 'Dentists, orthodontists', specialty: 'general-dentistry' },
  { label: 'Skin, hair or acne', who: 'Dermatologists', specialty: 'dermatology' },
  { label: 'Child health', who: 'Paediatricians', specialty: 'paediatrics' },
  { label: 'Pregnancy and periods', who: 'Gynaecologists', specialty: 'obstetrics-gynaecology' },
  { label: 'Joint or back pain', who: 'Orthopaedic specialists', specialty: 'orthopaedics' },
  { label: 'Anxiety or low mood', who: 'Psychiatrists', specialty: 'psychiatry' },
  { label: 'Eye problems', who: 'Ophthalmologists', specialty: 'ophthalmology' },
  { label: 'Fever, cold or check-up', who: 'General physicians', specialty: 'general-medicine' },
];

const STEPS = [
  {
    icon: Search,
    title: 'Search near you',
    text: 'Look up a professional, a specialty, a clinic or a hospital in your city and locality.',
  },
  {
    icon: ShieldCheck,
    title: 'Check what is verified',
    text: 'Each profile shows qualifications and registration, and says exactly what DoctorDM checked and when.',
  },
  {
    icon: Navigation,
    title: 'Contact or visit',
    text: 'Get the practice address, hours, directions and phone number. DoctorDM never charges for referrals.',
  },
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
      {/* Section 2 — Hero: search first */}
      <section className="relative isolate overflow-hidden bg-gradient-to-b from-primary-soft via-primary-soft/50 to-background">
        <div
          aria-hidden="true"
          className="absolute -right-32 -top-40 -z-10 h-[32rem] w-[32rem] rounded-full bg-primary/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute -left-40 top-24 -z-10 h-96 w-96 rounded-full bg-sky-300/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_1px_1px,var(--border)_1px,transparent_0)] [background-size:28px_28px] [mask-image:linear-gradient(to_bottom,black,transparent_75%)]"
        />
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-20">
          <div className="mx-auto max-w-4xl text-center">
            <p className="inline-flex items-center gap-2 rounded-full bg-card/80 px-3.5 py-1.5 text-xs font-semibold text-primary shadow-sm ring-1 ring-primary/15 backdrop-blur">
              <ShieldCheck className="h-3.5 w-3.5" /> Every verified label says exactly what was
              checked
            </p>
            <h1 className="mt-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Find the right doctor,
              <br className="hidden sm:block" />{' '}
              <span className="bg-gradient-to-r from-primary to-sky-500 bg-clip-text text-transparent">
                with the facts checked.
              </span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">
              Search healthcare professionals, clinics and hospitals across India. See their
              qualifications, registration and practice locations in one place.
            </p>
          </div>
          <div className="mx-auto mt-9 max-w-5xl">
            <SearchForm cities={cities} />
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm">
              <span className="text-muted-foreground">Popular:</span>
              {featured.slice(0, 6).map((s) => (
                <Link
                  key={s.slug}
                  href={`/specialties/${s.slug}/`}
                  className="rounded-full bg-card/80 px-3 py-1 font-medium text-secondary ring-1 ring-border transition hover:text-primary hover:ring-primary/40"
                >
                  {s.name}
                </Link>
              ))}
            </div>
          </div>

          {/* Quick-pick service tiles */}
          <ul className="mx-auto mt-12 grid max-w-5xl grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {SERVICES.map(({ href, title, text, icon: Icon, tone }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="group flex h-full flex-col rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/10 sm:p-5"
                >
                  <span className={`flex h-11 w-11 items-center justify-center rounded-xl ${tone}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="mt-4 flex items-center gap-1 font-heading font-bold text-secondary">
                    {title}
                    <ArrowRight className="h-4 w-4 -translate-x-1 opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100" />
                  </span>
                  <span className="mt-1 text-sm text-muted-foreground">{text}</span>
                </Link>
              </li>
            ))}
          </ul>

          <dl className="mx-auto mt-10 flex max-w-5xl flex-wrap justify-center gap-x-10 gap-y-3 text-sm">
            {[
              [totals.professionals, 'healthcare professionals'],
              [totals.institutions, 'clinics and hospitals'],
              [totals.cities, 'cities'],
              [0, 'paid rankings'],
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

      <OccasionBanner className="mt-8" />

      {/* Common concerns: plain-language entry points to the right specialty */}
      <Section
        title="Not sure which specialist you need?"
        intro="Start with what is bothering you. These link to the kind of professional who usually helps. This is a guide to finding care, not medical advice."
        className="pt-16"
      >
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CONCERNS.map((c) => (
            <li key={c.label}>
              <Link
                href={`/find-a-doctor/?specialty=${c.specialty}`}
                className="group flex h-full items-center gap-3 rounded-2xl border border-border bg-card p-3.5 transition hover:border-primary/40 hover:shadow-md sm:p-4"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary-soft to-sky-100 text-primary transition group-hover:from-primary group-hover:to-primary group-hover:text-primary-foreground">
                  <SpecialtyIcon slug={c.specialty} className="h-5 w-5" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold leading-snug text-secondary">{c.label}</span>
                  <span className="text-xs text-muted-foreground">{c.who}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {/* Section 3 — Browse specialties */}
      <Section
        title="Browse by specialty"
        intro="Find professionals by the area of healthcare they practise in."
        action={{ href: '/specialties/', label: 'All specialties' }}
        className="pt-16"
      >
        <ul className="grid grid-cols-4 gap-x-3 gap-y-6 sm:grid-cols-4 lg:grid-cols-8">
          {featured.map((s) => (
            <li key={s.slug}>
              <Link
                href={`/specialties/${s.slug}/`}
                className="group flex flex-col items-center gap-3 text-center"
              >
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary-soft text-primary ring-1 ring-primary/10 transition group-hover:-translate-y-0.5 group-hover:bg-primary group-hover:text-primary-foreground group-hover:shadow-lg group-hover:shadow-primary/25 sm:h-20 sm:w-20">
                  <SpecialtyIcon slug={s.slug} className="h-7 w-7 sm:h-8 sm:w-8" />
                </span>
                <span>
                  <span className="block text-sm font-semibold leading-tight text-secondary group-hover:text-primary">
                    {s.name}
                  </span>
                  <span className="text-xs text-muted-foreground">{s.count} listed</span>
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
        <ul className="flex flex-wrap gap-2.5">
          {activeCities.map((c) => (
            <li key={c.slug}>
              <Link
                href={`/locations/${c.slug}/`}
                className="flex items-center gap-2 rounded-full border border-border bg-card py-2 pl-3 pr-4 text-sm transition hover:border-primary/40 hover:text-primary hover:shadow-md"
              >
                <MapPin className="h-4 w-4 text-primary" />
                <span className="font-semibold text-secondary">{c.name}</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                  {c.institutions + c.professionals}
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

      {/* How it works */}
      <Section title="How DoctorDM works" intro="Three steps from search to the right door.">
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map(({ icon: Icon, title, text }, n) => (
            <li key={title} className="relative rounded-2xl border border-border bg-card p-6">
              <span className="absolute right-6 top-5 font-heading text-5xl font-extrabold text-primary/10">
                {n + 1}
              </span>
              <Icon className="h-8 w-8 text-primary" />
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Sections 6 & 7 — Professionals and institutions */}
      <section className="mx-auto mt-20 grid max-w-7xl gap-4 px-4 sm:px-6 lg:grid-cols-2">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-secondary to-[oklch(0.33_0.09_258)] p-8 text-secondary-foreground sm:p-10">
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
        <div className="relative overflow-hidden rounded-3xl border border-border bg-gradient-to-br from-card to-primary-soft p-8 sm:p-10">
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
            <Card key={title} className="rounded-2xl p-6">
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
              <div key={title as string} className="rounded-2xl border border-border bg-card p-6">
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
