import type { Metadata } from 'next';
import { SignupForm } from '@/components/auth-forms';
import { AuthCard } from '@/components/form';
import { safeNext } from '@/lib/safe-next';

export const metadata: Metadata = { title: 'Create an account', robots: { index: false } };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeNext((await searchParams).next);
  return (
    <AuthCard
      title="Create an account"
      intro="You need an account to claim or manage a profile. Patients do not need an account to search."
    >
      <SignupForm next={next} />
    </AuthCard>
  );
}
