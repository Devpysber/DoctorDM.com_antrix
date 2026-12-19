import type { Metadata } from 'next';
import { OptOutForm } from '@/components/unsubscribe';

export const metadata: Metadata = {
  title: 'Unsubscribe',
  robots: { index: false },
  alternates: { canonical: '/unsubscribe/' },
};

/** Linked from DoctorDM's outreach emails: stop marketing email to an address. */
export default function UnsubscribePage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16">
      <OptOutForm />
    </div>
  );
}
