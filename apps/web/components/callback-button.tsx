'use client';

import { Button, cn } from '@doctordm/ui';
import { CheckCircle2, PhoneCall, X } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Field, FormError, TextInput, inputCls } from '@/components/form';
import { ApiError, api, fieldErrors } from '@/lib/client-api';
import { noteOccasionLead } from './occasion-theme';

type Props = {
  subjectType: 'professional' | 'institution';
  slug: string;
  name: string;
  className?: string;
};

/**
 * "Book / Get callback": the main action on every public profile. The patient leaves a name,
 * mobile and a short reason, and confirms the mobile with a one-time SMS code. The request
 * reaches the listing's team in their dashboard; for unclaimed listings, DoctorDM's team
 * follows up. Not for medical questions or emergencies.
 */
export function CallbackButton({ className, ...props }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className={className} onClick={() => setOpen(true)}>
        <PhoneCall className="h-4 w-4" aria-hidden /> Book / Get callback
      </Button>
      {open && <CallbackDialog {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function CallbackDialog({ subjectType, slug, name, onClose }: Props & { onClose: () => void }) {
  const [step, setStep] = useState<'details' | 'code' | 'done'>('details');
  const [form, setForm] = useState({ name: '', phone: '', need: '', website: '' });
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const dialog = useRef<HTMLDivElement>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    dialog.current?.querySelector<HTMLElement>('input')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  function fail(err: unknown, fallback: string) {
    setFields(fieldErrors(err));
    setError(
      err instanceof ApiError && err.status === 429
        ? 'Too many attempts. Please wait a few minutes and try again.'
        : err instanceof ApiError
          ? err.message
          : fallback,
    );
  }

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    const local: Record<string, string> = {};
    if (form.name.trim().length < 2) local.name = 'Enter your name';
    if (!consent) local.consent = 'Please confirm to request a callback';
    setFields(local);
    setError(null);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const r = await api<{ status: 'sent' | 'skipped' }>('/leads/otp', {
        method: 'POST',
        json: { phone: form.phone },
      });
      // No SMS provider yet: the request goes straight through and our team confirms by phone.
      if (r.status === 'skipped') await submit('');
      else setStep('code');
    } catch (err) {
      fail(err, 'Could not send your request.');
    } finally {
      setBusy(false);
    }
  }

  async function submit(withCode: string) {
    await api('/leads', {
      method: 'POST',
      json: { subjectType, slug, ...form, code: withCode, consent },
    });
    noteOccasionLead();
    setStep('done');
  }

  async function confirm(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await submit(code);
    } catch (err) {
      fail(err, 'Could not send your request.');
      // A wrong field other than the code means going back to the details step.
      const f = fieldErrors(err);
      if (Object.keys(f).some((k) => k !== 'code')) setStep('details');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="callback-title"
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-card p-6 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="callback-title" className="text-lg font-bold">
              Book / Get a callback
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-muted-foreground hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {step === 'done' ? (
          <div className="mt-5 space-y-4" role="status">
            <p className="flex gap-2 text-sm text-emerald-800">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              Thank you. Your request has been sent, and you will get a call on +91{' '}
              {form.phone.replace(/\D/g, '').slice(-10)} about your appointment.
            </p>
            <Button className="w-full" variant="outline" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : step === 'code' ? (
          <form onSubmit={confirm} className="mt-5 space-y-4" noValidate>
            <p className="text-sm text-muted-foreground">
              We sent a 6-digit code by SMS to your mobile ending{' '}
              {form.phone.replace(/\D/g, '').slice(-4)}.
            </p>
            <Field label="Code" error={fields.code}>
              <TextInput
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                invalid={!!fields.code}
                required
              />
            </Field>
            <FormError message={error} />
            <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>
              {busy ? 'Confirming…' : 'Confirm and request callback'}
            </Button>
            <div className="flex justify-between text-sm">
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={() => {
                  setStep('details');
                  setError(null);
                }}
              >
                Change number
              </button>
              <button
                type="button"
                className="text-primary hover:underline disabled:opacity-50"
                disabled={busy}
                onClick={() => void sendCode()}
              >
                Send a new code
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={sendCode} className="mt-5 space-y-3" noValidate>
            <Field label="Your name" error={fields.name}>
              <TextInput
                autoComplete="name"
                value={form.name}
                maxLength={120}
                onChange={(e) => set('name')(e.target.value)}
                invalid={!!fields.name}
                required
              />
            </Field>
            <Field
              label="Mobile number"
              error={fields.phone}
              hint="We will call you on this number."
            >
              <TextInput
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="98765 43210"
                value={form.phone}
                onChange={(e) => set('phone')(e.target.value)}
                invalid={!!fields.phone}
                required
              />
            </Field>
            <Field
              label="What do you need? (optional)"
              hint={`For example: appointment on Saturday, consultation fee. ${form.need.length}/300`}
              error={fields.need}
            >
              <textarea
                className={cn(inputCls, 'h-20 py-2')}
                maxLength={300}
                value={form.need}
                onChange={(e) => set('need')(e.target.value)}
                aria-invalid={!!fields.need || undefined}
              />
            </Field>
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Please do not share medical reports or details of your condition. In an emergency call
              112.
            </p>
            {/* Honeypot for bots: hidden from people and screen readers. */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              className="hidden"
              value={form.website}
              onChange={(e) => set('website')(e.target.value)}
            />
            <label className="flex gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                I am 18 or older and I agree that DoctorDM may share my name, number and request
                with {name}, and that DoctorDM or {name} may call me about it. See the{' '}
                <Link href="/privacy/#callback-requests" className="underline">
                  privacy policy
                </Link>
                .
              </span>
            </label>
            {fields.consent && <p className="text-xs text-red-600">{fields.consent}</p>}
            <FormError message={error} />
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? 'Sending…' : 'Request callback'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
