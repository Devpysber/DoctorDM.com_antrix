'use client';

import { Button, Card } from '@doctordm/ui';
import { useSearchParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { Field, FormError, TextInput } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';

/** Unsubscribe from DoctorDM's emails to listings. A button, so link scanners cannot do it. */
export function Unsubscribe() {
  const token = useSearchParams().get('t') ?? '';
  if (!token) return <OptOutForm />;
  return <UnsubscribeListing token={token} />;
}

function UnsubscribeListing({ token }: { token: string }) {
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
          <FormError message={error} />
          <Button onClick={() => void confirm()} disabled={busy}>
            Unsubscribe
          </Button>
        </>
      )}
    </Card>
  );
}

/**
 * Stop all DoctorDM marketing and outreach email to an address, without a link token (the
 * /unsubscribe/ page linked from outreach emails). Answers the same for every address.
 */
export function OptOutForm() {
  const [email, setEmail] = useState('');
  const [website, setWebsite] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/email-opt-outs', { method: 'POST', json: { email, website } });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429
          ? 'Too many attempts. Please wait a minute and try again.'
          : err instanceof ApiError
            ? 'Please enter a valid email address.'
            : 'Something went wrong. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-4 p-6">
      <h1 className="text-2xl font-bold">Unsubscribe from DoctorDM emails</h1>
      {done ? (
        <p>
          Done. DoctorDM will not send marketing or outreach email to <strong>{email}</strong>{' '}
          again. It can take up to 48 hours for emails already scheduled to stop.
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <p className="text-muted-foreground">
            Enter your email address to stop invitations and other marketing email from DoctorDM.
            Account emails you ask for, such as sign-in codes and claim updates, are not affected.
          </p>
          <Field label="Email address">
            <TextInput
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </Field>
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
            className="hidden"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
          <FormError message={error} />
          <Button type="submit" disabled={busy || !email.includes('@')}>
            Unsubscribe
          </Button>
        </form>
      )}
    </Card>
  );
}
