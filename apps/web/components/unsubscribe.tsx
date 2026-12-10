'use client';

import { Button, Card } from '@doctordm/ui';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { FormError } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';

/** Unsubscribe from DoctorDM's emails to listings. A button, so link scanners cannot do it. */
export function Unsubscribe() {
  const token = useSearchParams().get('t') ?? '';
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await api('/sales/unsubscribe', { method: 'POST', json: { token } });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4 p-6">
      <h1 className="text-2xl font-bold">Email preferences</h1>
      {done ? (
        <p>You will not receive DoctorDM emails about this listing again.</p>
      ) : (
        <>
          <p className="text-muted-foreground">
            Stop DoctorDM&apos;s emails about this listing (claim invitations and monthly results).
            Account emails such as sign-in codes are not affected.
          </p>
          <FormError message={!token ? 'This link is not complete.' : error} />
          <Button onClick={() => void confirm()} disabled={busy || !token}>
            Unsubscribe
          </Button>
        </>
      )}
    </Card>
  );
}
