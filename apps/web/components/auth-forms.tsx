'use client';

import { Button } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { api, ApiError, fieldErrors } from '@/lib/client-api';
import { track } from '@/lib/analytics';
import { Field, FormError, TextInput } from './form';

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api('/auth/login', {
        method: 'POST',
        json: { email: f.get('email'), password: f.get('password') },
      });
      router.push(next);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not log in.');
      setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormError message={error} />
      <Field label="Email">
        <TextInput name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password">
        <TextInput name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" className="w-full" size="lg" disabled={busy}>
        {busy ? 'Logging in…' : 'Log in'}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        New to DoctorDM?{' '}
        <Link
          href={`/signup/?next=${encodeURIComponent(next)}`}
          className="font-semibold text-primary hover:underline"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}

export function SignupForm({ next }: { next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api('/auth/register', {
        method: 'POST',
        json: { fullName: f.get('fullName'), email: f.get('email'), password: f.get('password') },
      });
      track('sign_up', { method: 'email' });
      router.push(`/verify-email/?next=${encodeURIComponent(next)}`);
    } catch (err) {
      const fe = fieldErrors(err);
      setFields(fe);
      setError(
        Object.keys(fe).length
          ? 'Please check the highlighted fields.'
          : err instanceof ApiError
            ? err.message
            : 'Could not create the account.',
      );
      setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormError message={error} />
      <Field label="Full name" error={fields.fullName}>
        <TextInput name="fullName" autoComplete="name" required invalid={!!fields.fullName} />
      </Field>
      <Field label="Email" error={fields.email}>
        <TextInput
          name="email"
          type="email"
          autoComplete="email"
          required
          invalid={!!fields.email}
        />
      </Field>
      <Field label="Password" error={fields.password} hint="At least 10 characters.">
        <TextInput
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          invalid={!!fields.password}
        />
      </Field>
      <Button type="submit" className="w-full" size="lg" disabled={busy}>
        {busy ? 'Creating account…' : 'Create account'}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link
          href={`/login/?next=${encodeURIComponent(next)}`}
          className="font-semibold text-primary hover:underline"
        >
          Log in
        </Link>
      </p>
    </form>
  );
}

export function CodeForm({
  submitPath,
  resendPath,
  onDone,
  label = 'Verification code',
}: {
  submitPath: string;
  resendPath: string;
  onDone: () => void;
  label?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = String(new FormData(e.currentTarget).get('code') ?? '').trim();
    setBusy(true);
    setError(null);
    try {
      await api(submitPath, { method: 'POST', json: { code } });
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not verify the code.');
    } finally {
      setBusy(false);
    }
  }
  async function resend() {
    setError(null);
    try {
      await api(resendPath, { method: 'POST' });
      setInfo('A new code has been sent.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send a new code.');
    }
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <FormError message={error} />
      {info && <p className="text-sm text-success">{info}</p>}
      <Field label={label}>
        <TextInput
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          placeholder="6-digit code"
          className="text-center font-mono text-lg tracking-[0.4em]"
          required
        />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" size="lg" className="flex-1" disabled={busy}>
          {busy ? 'Checking…' : 'Verify'}
        </Button>
        <Button type="button" variant="ghost" size="lg" onClick={resend}>
          Send a new code
        </Button>
      </div>
    </form>
  );
}
