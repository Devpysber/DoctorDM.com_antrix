import { Button, Card } from '@doctordm/ui';
import {
  Ban,
  Building2,
  Clock,
  FileCheck2,
  Lock,
  PencilLine,
  Search,
  Stethoscope,
  UserPlus,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Section } from '@/components/section';

export const metadata: Metadata = {
  title: 'For Clinics and Hospitals',
  description:
    'Claim your clinic or hospital listing on DoctorDM for free: keep your address, timings, doctors and facilities correct. No paid rankings, no commissions.',
  alternates: { canonical: '/institutions/' },
};

const STEPS = [
  {
    icon: Search,
    title: 'Find your listing',
    text: 'Search for your clinic or hospital by name. If it is not on DoctorDM yet, register it instead.',
  },
  {
    icon: FileCheck2,
    title: 'Show that you represent it',
    text: "Upload an authorisation letter on your letterhead, the establishment's registration (Clinical Establishments Act, state registration or ABDM facility ID) and your photo ID.",
  },
  {
    icon: PencilLine,
    title: 'Manage it from your dashboard',
    text: 'Once our team approves the claim, you keep your timings, contacts, departments, facilities and doctors up to date.',
  },
] as const;

const BENEFITS = [
  {
    icon: Clock,
    title: 'Correct timings and contacts',
    text: 'Set hours and contact details for each branch, so patients reach you at the right time.',
  },
  {
    icon: Building2,
    title: 'Every branch in one account',
    text: 'Manage each location with its own address, hours and contacts.',
  },
  {
    icon: Stethoscope,
    title: 'Your doctors and facilities',
    text: 'List the doctors who practise with you and the departments and facilities you offer.',
  },
  {
    icon: Lock,
    title: 'Private documents',
    text: 'Claim documents are stored privately, seen only by our verification team, and never published.',
  },
] as const;

export default function ForInstitutionsPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-primary-soft via-primary-soft/60 to-background">
        <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-16 sm:px-6 sm:pt-20">
          <p className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-xs font-semibold text-primary shadow-sm ring-1 ring-primary/15">
            <Building2 className="h-3.5 w-3.5" /> For clinics, hospitals and diagnostic centres
          </p>
          <h1 className="mt-6 max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl">
            Claim your clinic&apos;s <span className="text-primary">free</span> DoctorDM listing.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
            Many clinics and hospitals are already listed from public sources. Claim yours to keep
            its address, timings, doctors and facilities correct. Claiming is free.
          </p>
          <form
            action="/claim-profile/#clinic"
            className="mt-8 flex max-w-2xl flex-col gap-3 sm:flex-row"
          >
            <label className="sr-only" htmlFor="clinic-search">
              Clinic or hospital name
            </label>
            <input
              id="clinic-search"
              name="clinic"
              required
              placeholder="Your clinic or hospital name"
              className="h-12 flex-1 rounded-md border border-input bg-card px-4 text-base focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <Button size="lg" type="submit">
              <Search className="h-4 w-4" /> Find my listing
            </Button>
          </form>
          <p className="mt-4 text-sm text-muted-foreground">
            Not listed yet?{' '}
            <Link
              href="/institution-registration/"
              className="font-semibold text-primary hover:underline"
            >
              Register your clinic or hospital
            </Link>
            . A doctor?{' '}
            <Link href="/professionals/" className="font-semibold text-primary hover:underline">
              Get your own profile
            </Link>
            .
          </p>
        </div>
      </section>

      <Section title="How claiming works" className="pt-12">
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <Card className="h-full p-6">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary font-heading text-sm font-bold text-primary-foreground">
                    {i + 1}
                  </span>
                  <s.icon className="h-5 w-5 text-primary" />
                </div>
                <h3 className="mt-4 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
              </Card>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="What you can manage">
        <ul className="grid gap-4 sm:grid-cols-2">
          {BENEFITS.map((b) => (
            <li key={b.title} className="flex gap-4 rounded-xl border border-border bg-card p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <b.icon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-semibold">{b.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{b.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <section className="mx-auto mt-20 max-w-7xl px-4 sm:px-6">
        <div className="rounded-xl bg-secondary p-8 text-secondary-foreground sm:p-10">
          <div className="flex items-start gap-4">
            <Ban className="mt-1 h-8 w-8 shrink-0 text-accent" />
            <div>
              <h2 className="text-2xl font-bold text-secondary-foreground">What we never do</h2>
              <p className="mt-2 max-w-3xl text-secondary-foreground/80">
                We never sell search rankings, boost paying listings, charge commissions on patient
                referrals, or publish patient ratings. Every listing is ordered the same way.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6">
        <Card className="flex flex-wrap items-center justify-between gap-6 p-8">
          <div>
            <h2 className="text-xl font-bold">Ready to claim your listing?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Keep your authorisation letter, establishment registration and photo ID ready.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/claim-profile/#clinic">
                <UserPlus className="h-4 w-4" /> Claim my listing
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/institution-registration/">Register a new clinic</Link>
            </Button>
          </div>
        </Card>
      </section>
    </>
  );
}
