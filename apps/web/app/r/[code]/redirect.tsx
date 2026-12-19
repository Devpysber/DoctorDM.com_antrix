'use client';

import { INVITE_LANDING, type InviteTarget } from '@doctordm/shared';
import { Card } from '@doctordm/ui';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { api } from '@/lib/client-api';

export function InviteRedirect() {
  const { code } = useParams<{ code: string }>();
  const params = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const to = params.get('to');
    const target: InviteTarget = to === 'doctor' || to === 'clinic' ? to : 'patient';
    const channel = params.get('c') ?? 'other';
    const go = () => router.replace(INVITE_LANDING[target]);
    // Never hold the visitor up: land after the visit is counted, or after 2 seconds anyway.
    const timer = setTimeout(go, 2000);
    api('/referrals/click', {
      method: 'POST',
      json: { code: String(code ?? '').toUpperCase(), channel, to: target },
    })
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(timer);
        go();
      });
    return () => clearTimeout(timer);
  }, [code, params, router]);

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card className="p-8 text-center">
        <p className="text-lg font-semibold">You have been invited to DoctorDM</p>
        <p className="mt-2 text-sm text-muted-foreground">Taking you there…</p>
      </Card>
    </div>
  );
}
