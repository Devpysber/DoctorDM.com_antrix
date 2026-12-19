import type { Metadata } from 'next';
import { SignupForm } from '@/components/auth-forms';
import { AuthCard } from '@/components/form';
import { safeNext } from '@/lib/safe-next';

export const metadata: Metadata = { title: 'Create an account', robots: { index: false } };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; invited?: string }>;
}) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const invited = sp.invited === '1';
  return (
    <AuthCard
      title={invited ? 'A friend invited you to DoctorDM' : 'Create an account'}
      intro={
        invited
          ? 'Create a free account to see phone numbers and directions for verified doctors, clinics and hospitals near you.'
          : 'You need an account to claim or manage a profile. Patients do not need an account to search.'
      }
    >
      <SignupForm next={next} />
    </AuthCard>
  );
}
