import type { Metadata } from 'next';
import { CityInstitutions, cityInstitutionsMetadata } from '@/components/city-institutions';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ city: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const page = Number((await searchParams).page) || 1;
  return cityInstitutionsMetadata('hospital', (await params).city, page);
}

export default async function Page({ params, searchParams }: Props) {
  const page = Number((await searchParams).page) || 1;
  return <CityInstitutions kind="hospital" city={(await params).city} page={page} />;
}
