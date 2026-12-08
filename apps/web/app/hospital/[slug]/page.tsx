import type { Metadata } from 'next';
import { InstitutionProfile, institutionMetadata } from '@/components/institution-profile';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return institutionMetadata((await params).slug, 'hospital');
}

export default async function Page({ params }: Props) {
  return <InstitutionProfile slug={(await params).slug} kind="hospital" />;
}
