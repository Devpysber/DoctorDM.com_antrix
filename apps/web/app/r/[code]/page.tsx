import type { Metadata } from 'next';
import { Suspense } from 'react';
import { InviteRedirect } from './redirect';

export const metadata: Metadata = {
  title: 'You are invited to DoctorDM',
  description:
    "Find verified doctors, clinics and hospitals near you, or list your practice for free on India's verified healthcare directory.",
  robots: { index: false, follow: false },
};

/** Invite link (/r/CODE/?to=doctor|clinic): counts the visit, keeps the invite, then lands. */
export default function InvitePage() {
  return (
    <Suspense>
      <InviteRedirect />
    </Suspense>
  );
}
