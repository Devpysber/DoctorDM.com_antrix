import { Button, Card, VerificationBadge } from '@doctordm/ui';
import type { VerificationLabel } from '@doctordm/shared';
import {
  FileCheck2,
  LayoutDashboard,
  MailCheck,
  Search,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { SampleTag } from '@/components/sample-tag';
import { listRegistrationLocations, searchInstitutions } from '@/lib/directory';
import { institutionTypeText, splitSampleName } from '@/lib/format';
import { InstitutionRegistrationForm } from './registration-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Register your clinic or hospital',
  description:
    'List a clinic, hospital, diagnostic centre or other healthcare establishment on DoctorDM for free. Every registration is checked by our verification team before it goes live.',
  // Search variants (?q=) fold into the one page.
  alternates: { canonical: '/institution-registration/' },
};

const STEPS = [
  [Search, 'Check that your establishment is not already listed. If it is, claim it instead.'],
  [UserPlus, 'Create your DoctorDM login and verify your email.'],
  [
    MailCheck,
    'Enter the establishment and its registration details, and confirm your official email.',
  ],
  [
    FileCheck2,
    'Upload the registration certificate or licence, an authorisation letter and your photo ID. They stay private.',
  ],
  [ShieldCheck, 'Our team checks the registration and emails you the decision.'],
  [
    LayoutDashboard,
    'Once approved, the listing goes live and you manage it from the clinic dashboard.',
  ],
] as const;

export default async function InstitutionRegistrationPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const q = (await searchParams).q?.trim().slice(0, 100);
  const [results, states] = await Promise.all([
    q ? searchInstitutions({ q }) : null,
    listRegistrationLocations(),
  ]);

  return (
    <>
      <PageHeader
        title="Register your clinic or hospital"
        intro="List a clinic, hospital, diagnostic centre or other healthcare establishment on DoctorDM. Listing is free, and every registration is checked by hand before it goes live."
        breadcrumbs={[{ label: 'Institution Registration' }]}
      />
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_340px]">
        <section className="space-y-8">
          <Card className="p-6">
            <h2 className="text-lg font-semibold">1. Is it already on DoctorDM?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Many clinics and hospitals are already listed from public sources. If yours is, claim
              that listing so patients keep finding the same page.
            </p>
            <form
              action="/institution-registration/"
              className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
            >
              <label className="block text-sm font-medium text-secondary">
                Clinic or hospital name
                <input
                  name="q"
                  defaultValue={q}
                  required
                  placeholder="e.g. Wellness Clinic"
                  className="mt-1.5 h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </label>
              <Button type="submit" variant="outline">
                <Search className="h-4 w-4" /> Search
              </Button>
            </form>
            {results && (
              <ul className="mt-5 space-y-3">
                {results.items.map((c) => {
                  const { name, isSample } = splitSampleName(c.name);
                  return (
                    <li
                      key={c.id}
                      className="flex flex-wrap items-center gap-4 rounded-md border border-border p-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {isSample && <SampleTag />}
                          <VerificationBadge label={c.verificationLabel as VerificationLabel} />
                        </div>
                        <p className="mt-1 font-semibold text-secondary">{name}</p>
                        <p className="text-sm text-muted-foreground">
                          {[institutionTypeText(c.type), c.branches[0]?.address?.city.name]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      {c.isClaimed ? (
                        <span className="text-sm text-muted-foreground">Already claimed</span>
                      ) : (
                        <Button asChild>
                          <Link href={`/claim-profile/clinic/${c.slug}/`}>Claim this listing</Link>
                        </Button>
                      )}
                    </li>
                  );
                })}
                <li className="text-sm text-muted-foreground">
                  {results.total === 0
                    ? 'No listing matches. '
                    : results.total > results.items.length
                      ? `Showing ${results.items.length} of ${results.total}. Add the area to narrow it down. `
                      : ''}
                  Not listed?{' '}
                  <a href="#register" className="font-semibold text-primary hover:underline">
                    Register it below
                  </a>
                  .
                </li>
              </ul>
            )}
          </Card>

          <div id="register" className="scroll-mt-24 space-y-4">
            <h2 className="text-lg font-semibold">2. Register a new listing</h2>
            <InstitutionRegistrationForm states={states} />
          </div>
        </section>

        <aside className="space-y-4">
          <Card className="p-6">
            <h2 className="text-base font-semibold">How registration works</h2>
            <ol className="mt-4 space-y-4 text-sm">
              {STEPS.map(([Icon, text]) => (
                <li key={text} className="flex gap-3 text-muted-foreground">
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  {text}
                </li>
              ))}
            </ol>
          </Card>
          <Card className="p-6 text-sm text-muted-foreground">
            <h2 className="text-base font-semibold text-secondary">What you will need</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5">
              <li>
                The establishment&apos;s registration certificate under the Clinical Establishments
                Act, 2010 or your state&apos;s act, or its current licence to operate.
              </li>
              <li>
                A letter on the establishment&apos;s letterhead authorising you to manage the
                listing, signed by the owner or head of the establishment.
              </li>
              <li>Your photo ID (masked Aadhaar, PAN, passport or driving licence).</li>
            </ul>
            <p className="mt-4 border-t border-border pt-4 text-xs">
              Documents are stored privately, seen only by our verification team, and never
              published. Verification confirms the registration we checked. It is not an endorsement
              of clinical quality. Listing is free and search order is never paid for. Read the{' '}
              <Link
                href="/verification-policy/"
                className="font-semibold text-primary hover:underline"
              >
                verification policy
              </Link>
              .
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
