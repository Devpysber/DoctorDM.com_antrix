import { Card, VerificationBadge } from '@doctordm/ui';
import type { VerificationLabel } from '@doctordm/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ClaimSteps } from '@/components/claim-steps';
import { PageHeader } from '@/components/page-header';
import { SampleTag } from '@/components/sample-tag';
import { getProfessional, leadCount, listAuthoritiesForCategory } from '@/lib/directory';
import { LeadsWaiting } from '@/components/claim-hook';
import { initials, splitSampleName } from '@/lib/format';
import { ClaimForm } from './claim-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Claim this profile', robots: { index: false } };

export default async function ClaimProfileFormPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const p = await getProfessional((await params).slug);
  if (!p) notFound();
  const [authorities, leads] = await Promise.all([
    listAuthoritiesForCategory(p.categoryId),
    p.isClaimed ? 0 : leadCount({ professionalId: p.id }),
  ]);
  const { name, isSample } = splitSampleName(p.fullName);
  const city = p.affiliations[0]?.branch?.address?.city.name ?? '';

  return (
    <>
      <PageHeader
        title="Your details"
        breadcrumbs={[{ href: '/claim-profile/', label: 'Claim Your Profile' }, { label: name }]}
      >
        <ClaimSteps current={1} />
      </PageHeader>
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_320px]">
        {p.isClaimed ? (
          <Card className="p-8">
            <h2 className="text-xl font-semibold">This profile has already been claimed</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              If you believe this is wrong,{' '}
              <Link
                href="/contact/?topic=claim-dispute"
                className="font-semibold text-primary hover:underline"
              >
                contact us
              </Link>
              .
            </p>
          </Card>
        ) : (
          <ClaimForm
            professionalId={p.id}
            slug={p.slug}
            defaultCity={city}
            authorities={authorities}
          />
        )}
        <aside>
          <Card className="p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Claiming
            </p>
            <div className="mt-3 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft font-heading font-bold text-primary">
                {initials(p.fullName)}
              </div>
              <div>
                <p className="font-semibold text-secondary">{name}</p>
                <p className="text-sm text-muted-foreground">
                  {p.professionalTitle ?? p.category.name}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {isSample && <SampleTag />}
              <VerificationBadge label={p.verificationLabel as VerificationLabel} />
            </div>
            <Link
              href={`/professional/${p.slug}/`}
              className="mt-4 inline-block text-sm font-semibold text-primary hover:underline"
            >
              View public profile
            </Link>
            <LeadsWaiting count={leads} className="mt-4" />
          </Card>
        </aside>
      </div>
    </>
  );
}
