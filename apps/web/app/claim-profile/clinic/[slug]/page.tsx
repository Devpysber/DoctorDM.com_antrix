import { Card, VerificationBadge } from '@doctordm/ui';
import type { VerificationLabel } from '@doctordm/shared';
import { Building2 } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page-header';
import { SampleTag } from '@/components/sample-tag';
import { getInstitutionForClaim, leadCount } from '@/lib/directory';
import { LeadsWaiting } from '@/components/claim-hook';
import { institutionHref, institutionTypeText, splitSampleName } from '@/lib/format';
import { InstitutionClaimForm } from './institution-claim-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Claim this listing', robots: { index: false } };

export default async function ClaimInstitutionPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const i = await getInstitutionForClaim((await params).slug);
  if (!i) notFound();
  const { name, isSample } = splitSampleName(i.name);
  const city = i.branches[0]?.address?.city.name;
  const leads = i.isClaimed ? 0 : await leadCount({ institutionId: i.id });

  return (
    <>
      <PageHeader
        title="Claim this listing"
        intro="For owners, directors and administrators who are authorised to act for this clinic or hospital."
        breadcrumbs={[{ href: '/claim-profile/', label: 'Claim Your Profile' }, { label: name }]}
      />
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_320px]">
        {i.isClaimed ? (
          <Card className="p-8">
            <h2 className="text-xl font-semibold">This listing has already been claimed</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              If you believe this is wrong,{' '}
              <Link
                href="/contact/?topic=claim-dispute"
                className="font-semibold text-primary hover:underline"
              >
                contact us
              </Link>
              . If you work here, ask the listing owner to give you access.
            </p>
          </Card>
        ) : (
          <InstitutionClaimForm institutionId={i.id} slug={i.slug} />
        )}
        <aside className="space-y-6">
          <Card className="p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Claiming
            </p>
            <div className="mt-3 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <p className="font-semibold text-secondary">{name}</p>
                <p className="text-sm text-muted-foreground">
                  {[institutionTypeText(i.type), city].filter(Boolean).join(' · ')}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {isSample && <SampleTag />}
              <VerificationBadge label={i.verificationLabel as VerificationLabel} />
            </div>
            <Link
              href={institutionHref(i.type, i.slug)}
              className="mt-4 inline-block text-sm font-semibold text-primary hover:underline"
            >
              View public listing
            </Link>
            <LeadsWaiting count={leads} className="mt-4" />
          </Card>
          <Card className="p-6 text-sm">
            <h2 className="text-base font-semibold">You will need</h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted-foreground">
              <li>An authorisation letter on the institution&apos;s letterhead</li>
              <li>
                The establishment&apos;s registration (Clinical Establishments Act certificate,
                state registration or ABDM facility ID)
              </li>
              <li>Your photo ID</li>
            </ul>
            <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">
              Documents stay private and are seen only by our verification team. Claiming is free.
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
