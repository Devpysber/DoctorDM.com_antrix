import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { CONTACT_EMAIL, GRIEVANCE_ADDRESS, GRIEVANCE_OFFICER } from '@/lib/legal';
import { getInstitutionName, getProfessionalName } from '@/lib/listing-name';
import { isRequestType } from '@/lib/request-types';
import { RequestForm } from './request-form';

export const metadata: Metadata = {
  title: 'Report a Problem or Make a Privacy Request',
  description:
    'Report wrong information on a DoctorDM listing, ask for a listing to be removed, or ask to see, correct or delete your personal data.',
  alternates: { canonical: '/report/' },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function ReportPage({ searchParams }: Props) {
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === 'string' ? (q[k] as string) : undefined);
  const professional = one('professional');
  const institution = one('institution');
  const type = one('type');
  const name = professional
    ? await getProfessionalName(professional)
    : institution
      ? await getInstitutionName(institution)
      : null;
  const listing = name
    ? {
        kind: professional ? ('professional' as const) : ('institution' as const),
        slug: (professional ?? institution)!,
        name,
      }
    : null;
  return (
    <>
      <PageHeader
        title="Report a problem or make a privacy request"
        intro="You do not need an account. We send you a reference by email straight away."
        breadcrumbs={[{ label: 'Report a problem' }]}
      />
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6">
        <RequestForm listing={listing} initialType={isRequestType(type) ? type : undefined} />
        <p className="text-sm text-muted-foreground">
          We answer within 7 days, and within 36 hours for unlawful content. You can also write to
          our Grievance Officer, {GRIEVANCE_OFFICER}, at{' '}
          <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-primary underline">
            {CONTACT_EMAIL}
          </a>{' '}
          (post: {GRIEVANCE_ADDRESS}). How we use your data:{' '}
          <Link href="/privacy/" className="font-medium text-primary underline">
            Privacy Notice
          </Link>
          .
        </p>
      </div>
    </>
  );
}
