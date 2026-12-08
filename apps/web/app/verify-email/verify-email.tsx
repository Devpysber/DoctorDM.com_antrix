'use client';

import { useRouter } from 'next/navigation';
import { CodeForm } from '@/components/auth-forms';

export function VerifyEmail({ next }: { next: string }) {
  const router = useRouter();
  return (
    <CodeForm
      submitPath="/auth/email/verify"
      resendPath="/auth/email/resend"
      onDone={() => {
        router.push(next);
        router.refresh();
      }}
    />
  );
}
