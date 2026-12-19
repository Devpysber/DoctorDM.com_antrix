import type { Metadata } from 'next';
import { InstitutionDirectory, type InstitutionParams } from '@/components/institution-directory';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Find a Clinic',
  alternates: { canonical: '/clinics/' },
};

export default async function Page({ searchParams }: { searchParams: Promise<InstitutionParams> }) {
  return <InstitutionDirectory kind="clinic" sp={await searchParams} />;
}
