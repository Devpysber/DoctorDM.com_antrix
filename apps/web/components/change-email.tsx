'use client';

import { Button, Card } from '@doctordm/ui';
import { type FormEvent, useState } from 'react';
import { Field, FormError, TextInput } from '@/components/form';
import { api, ApiError } from '@/lib/client-api';

/**
 * Two steps: password + new address sends a code there; the code switches the login email.
 * Until the code is entered nothing changes, so a mistyped address cannot lock anyone out.
 */
export function ChangeEmail({ current, onChanged }: { current: string; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'details' | 'code'>('details');
  const [newEmail, setNewEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const fail = (e: unknown) =>
    setError(
      e instanceof ApiError && e.status === 429
        ? 'Too many tries. Wait a minute and try again.'
        : e instanceof Error
          ? e.message
          : 'Something went wrong.',
    );

  async function sendCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/auth/email/change', { method: 'POST', json: { newEmail, password } });
      setPassword('');
      setStep('code');
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ email: string }>('/auth/email/change/confirm', {
        method: 'POST',
        json: { code },
      });
      setDone(r.email);
      setOpen(false);
      setStep('details');
      setCode('');
      onChanged();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Email address</h2>
          <p className="text-sm text-muted-foreground">{current}</p>
        </div>
        {!open && (
          <Button size="sm" variant="outline" onClick={() => (setOpen(true), setDone(null))}>
            Change email
          </Button>
        )}
      </div>
      {done && (
        <p role="status" className="mt-3 text-sm text-green-700">
          Your email is now {done}. Use it the next time you log in.
        </p>
      )}
      {open && step === 'details' && (
        <form onSubmit={sendCode} className="mt-4 max-w-md space-y-4">
          <Field label="New email address">
            <TextInput
              type="email"
              autoComplete="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </Field>
          <Field label="Current password" hint="To confirm it is you.">
            <TextInput
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <FormError message={error} />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? 'Sending…' : 'Send code to new email'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {open && step === 'code' && (
        <form onSubmit={confirm} className="mt-4 max-w-md space-y-4">
          <p className="text-sm">
            We sent a 6-digit code to <strong>{newEmail}</strong>. Your email stays {current} until
            you enter it.
          </p>
          <Field label="Code from the email">
            <TextInput
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </Field>
          <FormError message={error} />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>
              {busy ? 'Confirming…' : 'Confirm new email'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => (setStep('details'), setError(null))}
            >
              Use a different email
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
