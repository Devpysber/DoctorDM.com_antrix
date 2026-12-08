import type { Metadata } from 'next';
import { LoginForm } from '@/components/auth-forms';
import { AuthCard } from '@/components/form';
import { safeNext } from '@/lib/safe-next';

export const metadata: Metadata = { title: 'Log in', robots: { index: false } };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeNext((await searchParams).next);
  return (
    <AuthCard title="Log in" intro="For healthcare professionals, institutions and DoctorDM staff.">
      <LoginForm next={next} />
    </AuthCard>
  );
}
