import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProPage } from '@/components/plans/plan-pages';

export const metadata: Metadata = { title: 'DoctorDM Pro' };

export default function Page() {
  return (
    <Suspense>
      <ProPage kind="professional" />
    </Suspense>
  );
}
