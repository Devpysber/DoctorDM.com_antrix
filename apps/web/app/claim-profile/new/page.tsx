import { Card } from '@doctordm/ui';
import { FileCheck2, ShieldCheck, UserPlus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { listNewListingOptions } from '@/lib/directory';
import { NewListingForm } from './new-listing-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'List your practice',
  description:
    'Doctors and healthcare professionals who are not yet on DoctorDM can apply for a free, verified profile.',
  robots: { index: false },
};

export default async function NewListingPage() {
  const options = await listNewListingOptions();
  return (
    <>
      <PageHeader
        title="Get listed on DoctorDM"
        intro="Not on DoctorDM yet? Apply for a free profile. We check your registration with the official council register before it goes live."
        breadcrumbs={[
          { href: '/professionals/', label: 'For Professionals' },
          { label: 'Get listed' },
        ]}
      />
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_320px]">
        <NewListingForm categories={options.categories} specialties={options.specialties} />
        <aside className="space-y-4">
          <Card className="p-6">
            <h2 className="text-base font-semibold">What you will need</h2>
            <ul className="mt-4 space-y-4 text-sm text-muted-foreground">
              <li className="flex gap-3">
                <UserPlus className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                Your council registration number and the council that issued it.
              </li>
              <li className="flex gap-3">
                <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                Your registration certificate, latest degree certificate and a photo ID, as PDF,
                JPEG or PNG. They stay private.
              </li>
              <li className="flex gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                Our verification team checks every application by hand and emails you the decision.
              </li>
            </ul>
            <p className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">
              Listing is free. Already on DoctorDM?{' '}
              <Link href="/claim-profile/" className="font-semibold text-primary hover:underline">
                Claim your existing profile
              </Link>{' '}
              instead.
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
