import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth-forms';
import { AuthCard } from '@/components/form';
import { safeNext } from '@/lib/safe-next';

export const metadata: Metadata = { title: 'Log in', robots: { index: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; why?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const intro =
    params.why === 'contact'
      ? 'Log in or create a free account to see phone numbers and directions. You can also use "Book / Get callback" on any profile without an account.'
      : 'For healthcare professionals, institutions and DoctorDM staff.';
  return (
    <AuthCard title="Log in" intro={intro}>
      <LoginForm next={next} />
    </AuthCard>
  );
}
