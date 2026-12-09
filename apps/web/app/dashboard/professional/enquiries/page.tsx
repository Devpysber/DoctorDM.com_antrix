import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EnquiriesPage } from '@/components/plans/plan-pages';

export const metadata: Metadata = { title: 'Enquiries' };

export default function Page() {
  return (
    <Suspense>
      <EnquiriesPage kind="professional" />
    </Suspense>
  );
}
