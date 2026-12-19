import { Button, Card, VerificationBadge } from '@doctordm/ui';
import type { VerificationLabel } from '@doctordm/shared';
import { Building2, FileCheck2, MailCheck, Search, ShieldCheck, UserPlus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ClaimSteps } from '@/components/claim-steps';
import { FilterSelect } from '@/components/filter-panel';
import { PageHeader } from '@/components/page-header';
import { SampleTag } from '@/components/sample-tag';
import { listCategories, searchInstitutions, searchProfessionals } from '@/lib/directory';
import { initials, institutionTypeText, splitSampleName } from '@/lib/format';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Claim Your Profile',
  description:
    'Find your DoctorDM profile and claim it to keep your professional information accurate.',
};

export default async function ClaimProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; institution?: string; clinic?: string }>;
}) {
  const sp = await searchParams;
  // "Claim this listing" on a clinic or hospital page links here.
  if (sp.institution && /^[a-z0-9-]{1,200}$/.test(sp.institution))
    redirect(`/claim-profile/clinic/${sp.institution}/`);
  const clinicQuery = sp.clinic?.trim();
  const clinics = clinicQuery ? await searchInstitutions({ q: clinicQuery }) : null;
  const categories = await listCategories();
  const searched = Boolean(sp.q?.trim());
  const results = searched ? await searchProfessionals({ q: sp.q, category: sp.category }) : null;

  return (
    <>
      <PageHeader
        title="Claim Your Profile"
        intro="Take ownership of your DoctorDM profile so your qualifications, registration and practice details stay accurate."
        breadcrumbs={[{ label: 'Claim Your Profile' }]}
      >
        <ClaimSteps current={0} />
      </PageHeader>
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_340px]">
        <section>
          <Card className="p-6">
            <h2 className="text-lg font-semibold">Find your profile</h2>
            <form
              action="/claim-profile/"
              className="mt-4 grid gap-4 sm:grid-cols-[220px_1fr_auto] sm:items-end"
            >
              <FilterSelect
                name="category"
                label="Professional category"
                value={sp.category}
                anyLabel="Any category"
                options={categories.map((c) => ({ value: c.slug, label: c.name }))}
              />
              <label className="block text-sm font-medium text-secondary">
                Your name
                <input
                  name="q"
                  defaultValue={sp.q}
                  required
                  placeholder="e.g. Ravi Example"
                  className="mt-1.5 h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </label>
              <Button type="submit">
                <Search className="h-4 w-4" /> Search
              </Button>
            </form>
          </Card>

          {results && (
            <div className="mt-6">
              <h3 className="text-sm font-semibold text-muted-foreground">
                {results.total} matching profile{results.total === 1 ? '' : 's'}
              </h3>
              <ul className="mt-3 space-y-3">
                {results.items.map((p) => {
                  const { name, isSample } = splitSampleName(p.fullName);
                  const aff = p.affiliations[0];
                  return (
                    <li key={p.id}>
                      <Card className="flex flex-wrap items-center gap-4 p-4">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft font-heading font-bold text-primary">
                          {initials(p.fullName)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {isSample && <SampleTag />}
                            <VerificationBadge label={p.verificationLabel as VerificationLabel} />
                          </div>
                          <p className="mt-1 font-semibold text-secondary">{name}</p>
                          <p className="text-sm text-muted-foreground">
                            {[p.professionalTitle, aff?.branch?.address?.city.name]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        {p.isClaimed ? (
                          <span className="text-sm text-muted-foreground">Already claimed</span>
                        ) : (
                          <Button asChild>
                            <Link href={`/claim-profile/${p.slug}/`}>This is me</Link>
                          </Button>
                        )}
                      </Card>
                    </li>
                  );
                })}
              </ul>
              {results.total === 0 && (
                <Card className="p-6">
                  <p className="font-semibold text-secondary">You are not on DoctorDM yet.</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Check the spelling, or create your free profile now. Our team checks your
                    registration against the official council register before it goes live.
                  </p>
                  <Button asChild className="mt-4">
                    <Link href="/claim-profile/new/">Create my free profile</Link>
                  </Button>
                </Card>
              )}
              {results.total > 0 && (
                <p className="mt-4 text-sm text-muted-foreground">
                  Not in this list?{' '}
                  <Link
                    href="/claim-profile/new/"
                    className="font-semibold text-primary hover:underline"
                  >
                    Apply for a new listing
                  </Link>
                  .
                </p>
              )}
            </div>
          )}
          <Card className="mt-6 p-6" id="clinic">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Building2 className="h-5 w-5 text-primary" /> Representing a clinic or hospital?
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Authorised representatives can claim their listing to manage timings, contact details,
              departments, facilities and doctors from the clinic dashboard.
            </p>
            <form
              action="/claim-profile/#clinic"
              className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
            >
              <label className="block text-sm font-medium text-secondary">
                Clinic or hospital name
                <input
                  name="clinic"
                  defaultValue={sp.clinic}
                  required
                  placeholder="e.g. Wellness Clinic"
                  className="mt-1.5 h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </label>
              <Button type="submit" variant="outline">
                <Search className="h-4 w-4" /> Find listing
              </Button>
            </form>
            {clinics && (
              <ul className="mt-5 space-y-3">
                {clinics.items.map((c) => {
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
                {clinics.total > 0 && (
                  <li className="text-sm text-muted-foreground">
                    Not in this list?{' '}
                    <Link
                      href="/institution-registration/#register"
                      className="font-semibold text-primary hover:underline"
                    >
                      Register your clinic or hospital
                    </Link>
                    .
                  </li>
                )}
                {clinics.total === 0 && (
                  <li className="text-sm text-muted-foreground">
                    No listing matches. Check the spelling, or{' '}
                    <Link
                      href="/institution-registration/#register"
                      className="font-semibold text-primary hover:underline"
                    >
                      register your clinic or hospital
                    </Link>
                    .
                  </li>
                )}
              </ul>
            )}
          </Card>
        </section>

        <aside>
          <Card className="p-6">
            <h2 className="text-base font-semibold">How claiming works</h2>
            <ul className="mt-4 space-y-4 text-sm">
              {[
                [Search, 'Find and select your profile.'],
                [UserPlus, 'Create an account or log in, and verify your email.'],
                [MailCheck, 'Enter your registration details and confirm your contact email.'],
                [
                  FileCheck2,
                  'Upload your registration certificate and a photo ID. They stay private.',
                ],
                [ShieldCheck, 'Our team checks the official register and emails you the decision.'],
              ].map(([Icon, text]) => {
                const I = Icon as typeof Search;
                return (
                  <li key={text as string} className="flex gap-3 text-muted-foreground">
                    <I className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {text as string}
                  </li>
                );
              })}
            </ul>
            <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">
              Every claim gets a reference such as DDM-CLM-2026-000123. Claiming is free.
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Not on DoctorDM yet?{' '}
              <Link
                href="/claim-profile/new/"
                className="font-semibold text-primary hover:underline"
              >
                Apply for a new listing
              </Link>
              .
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
