import type { Metadata } from 'next';
import { InstitutionDirectory, type InstitutionParams } from '@/components/institution-directory';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Find a Hospital',
  alternates: { canonical: '/hospitals/' },
};

export default async function Page({ searchParams }: { searchParams: Promise<InstitutionParams> }) {
  return <InstitutionDirectory kind="hospital" sp={await searchParams} />;
}
