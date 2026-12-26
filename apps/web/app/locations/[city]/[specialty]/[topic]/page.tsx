import type { Metadata } from 'next';
import { PlaceLanding, placeMetadata } from '@/components/place-landing';

/** "Dental clinics in Andheri West, Mumbai". The [specialty] segment is the area here. */
export const dynamic = 'force-dynamic';
type Props = {
  params: Promise<{ city: string; specialty: string; topic: string }>;
  searchParams: Promise<{ page?: string }>;
};

async function read({ params, searchParams }: Props) {
  const { city, specialty: area, topic } = await params;
  return { target: { city, area, topic }, page: Number((await searchParams).page) || 1 };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { target, page } = await read(props);
  return placeMetadata(target, page);
}

export default async function Page(props: Props) {
  return <PlaceLanding {...await read(props)} />;
}
