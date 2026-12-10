import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Unsubscribe } from '@/components/unsubscribe';

export const metadata: Metadata = { title: 'Email preferences', robots: { index: false } };

export default function EmailPreferencesPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <Suspense fallback={null}>
        <Unsubscribe />
      </Suspense>
    </div>
  );
}
