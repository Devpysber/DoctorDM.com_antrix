import { Button, Card } from '@doctordm/ui';
import {
  BadgeCheck,
  Ban,
  CalendarClock,
  FileCheck2,
  Lock,
  MapPin,
  MonitorSmartphone,
  PencilLine,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Section } from '@/components/section';

export const metadata: Metadata = {
  title: 'For Doctors and Healthcare Professionals',
  description:
    'Get a free, verified DoctorDM profile in three steps: create an account, verify your registration, and manage your practice details. No app download, no paid rankings.',
  alternates: { canonical: '/professionals/' },
};

const STEPS = [
  {
    icon: UserPlus,
    title: 'Create your free account',
    text: 'Sign up on the web with your email. No app to download. Find your existing profile, or apply for a new listing if you are not on DoctorDM yet.',
  },
  {
    icon: FileCheck2,
    title: 'Verify your registration',
    text: 'Enter your council registration number and upload your registration certificate, latest degree certificate and a photo ID. Our team checks them against the NMC or State Medical Council register.',
  },
  {
    icon: BadgeCheck,
    title: 'Go live and keep it accurate',
    text: 'Once approved, your profile shows a "Registration verified" label and you manage your practice locations, hours and details from your dashboard.',
  },
] as const;

const BENEFITS = [
  {
    icon: ShieldCheck,
    title: 'A label that says what was checked',
    text: 'Patients see exactly what we verified and when, never a vague "trusted" badge.',
  },
  {
    icon: MapPin,
    title: 'Every place you practise',
    text: 'List each clinic and hospital you work at, so patients find the right location.',
  },
  {
    icon: CalendarClock,
    title: 'Consultation hours',
    text: 'Keep your hours up to date for each practice location.',
  },
  {
    icon: PencilLine,
    title: 'Corrections in one place',
    text: 'Suggest a change from your dashboard and follow its review status.',
  },
  {
    icon: Lock,
    title: 'Private documents',
    text: 'Verification documents are stored privately, seen only by our verification team, and never published.',
  },
  {
    icon: MonitorSmartphone,
    title: 'Works on any device',
    text: 'Everything runs in the browser on your phone or computer.',
  },
] as const;

const FAQS = [
  {
    q: 'Is it free?',
    a: 'Yes. Getting listed, claiming your profile, verification and managing your details are free. Psyber Technologies offers optional paid practice software, which never affects where you appear in search.',
  },
  {
    q: 'What documents do I need?',
    a: 'Your council registration certificate, your latest degree certificate, and a government photo ID such as a masked Aadhaar, PAN, passport or driving licence. PDF, JPEG or PNG, up to 10 MB each. If you are claiming a profile that is already listed, the degree certificate is optional.',
  },
  {
    q: 'How do you verify me?',
    a: 'A member of our verification team checks your registration number, name and council on the official register (the NMC Indian Medical Register or your State Medical Council), compares them with your documents, and records which register was checked. Your profile label shows that check and its date.',
  },
  {
    q: 'I am already on DoctorDM. What should I do?',
    a: 'Claim your existing profile instead of applying for a new one. If you apply with a registration number that is already listed, we will point you to that profile.',
  },
  {
    q: 'Can I pay to appear higher in search?',
    a: 'No. Search results are ordered by relevance, distance or name only. There are no paid rankings, sponsored placements or referral commissions on DoctorDM.',
  },
  {
    q: 'Does DoctorDM show patient ratings or reviews?',
    a: 'No. DoctorDM shows factual information only, and each profile says what has been verified and what has not.',
  },
  {
    q: 'Can patients consult me online through DoctorDM?',
    a: 'No. DoctorDM is a directory, not a telemedicine or prescription service. Patients use your listed practice details to find and contact you. If you already consult online through your own service, you can list that on your profile once your registration is verified.',
  },
  {
    q: 'Who can see my registration number and documents?',
    a: 'Your documents are visible only to our verification team. Your registration number and council are shown on your public profile so patients can check them on the official register.',
  },
] as const;

export default function ForProfessionalsPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-primary-soft via-primary-soft/60 to-background">
        <div
          aria-hidden="true"
          className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-primary/10 blur-3xl"
        />
        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-16 sm:px-6 sm:pt-20">
          <p className="inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-xs font-semibold text-primary shadow-sm ring-1 ring-primary/15">
            <BadgeCheck className="h-3.5 w-3.5" /> For doctors and healthcare professionals
          </p>
          <h1 className="mt-6 max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl">
            Your practice, <span className="text-primary">verified</span> and easy to find.
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-muted-foreground">
            Get a free DoctorDM profile that patients can trust. We check your registration with the
            official council register, and you keep your practice details accurate.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/claim-profile/new/">Get listed free</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/claim-profile/">Already listed? Claim your profile</Link>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            No app download. No paid rankings. No ratings or reviews.
          </p>
        </div>
      </section>

      <Section
        title="Get started in 3 steps"
        intro="Everything happens on the web, and you can follow your application at every step."
        className="pt-12"
      >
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

      <Section
        title="What you get"
        intro="A factual profile that shows patients what matters: who you are, what you are registered for, and where you practise."
      >
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                We never sell search rankings, boost paying profiles, charge commissions on patient
                referrals, or publish patient ratings. Every profile is ordered the same way.
              </p>
            </div>
          </div>
        </div>
      </section>

      <Section title="Frequently asked questions">
        <div className="grid gap-3 lg:grid-cols-2">
          {FAQS.map((f) => (
            <details key={f.q} className="group rounded-xl border border-border bg-card p-5">
              <summary className="cursor-pointer list-none font-semibold text-secondary marker:hidden">
                {f.q}
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      <section className="mx-auto max-w-7xl px-4 pb-20 pt-16 sm:px-6">
        <Card className="flex flex-wrap items-center justify-between gap-6 p-8">
          <div>
            <h2 className="text-xl font-bold">Ready to get listed?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Have your registration certificate, degree certificate and photo ID ready before you
              start.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" asChild>
              <Link href="/claim-profile/new/">Get listed free</Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/claim-profile/">Claim your profile</Link>
            </Button>
          </div>
        </Card>
      </section>
    </>
  );
}
