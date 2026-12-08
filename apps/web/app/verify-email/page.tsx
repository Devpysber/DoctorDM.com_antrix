import type { Metadata } from 'next';
import { AuthCard } from '@/components/form';
import { safeNext } from '@/lib/safe-next';
import { VerifyEmail } from './verify-email';

export const metadata: Metadata = { title: 'Verify your email', robots: { index: false } };

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const next = safeNext((await searchParams).next);
  return (
    <AuthCard
      title="Check your email"
      intro="We sent a 6-digit code to your email address. Enter it below to verify your account."
    >
      <VerifyEmail next={next} />
    </AuthCard>
  );
}
