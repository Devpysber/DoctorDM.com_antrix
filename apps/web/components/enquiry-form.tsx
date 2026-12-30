'use client';

import { Button, Card } from '@doctordm/ui';
import { CheckCircle2, MessageSquare } from 'lucide-react';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { Field, FormError, TextInput, inputCls } from '@/components/form';
import { ApiError, api, fieldErrors } from '@/lib/client-api';
import { noteOccasionLead } from './occasion-theme';

/**
 * Enquiry form on profiles whose account has DoctorDM Pro. Our team screens every enquiry
 * before delivery. Not for medical questions: the form says so and caps the message length.
 */
export function EnquiryForm({
  subjectType,
  slug,
  name,
}: {
  subjectType: 'professional' | 'institution';
  slug: string;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '', website: '' });
  const [consent, setConsent] = useState(false);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api('/enquiries', {
        method: 'POST',
        json: { subjectType, slug, ...form, consent },
      });
      noteOccasionLead();
      setSent(true);
    } catch (err) {
      setFields(fieldErrors(err));
      setError(
        err instanceof ApiError && err.status === 429
          ? 'Too many enquiries from this connection. Please try again in a minute.'
          : err instanceof ApiError
            ? err.message
            : 'Could not send your enquiry.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <MessageSquare className="h-4 w-4 text-primary" /> Send an enquiry
      </h2>
      {sent ? (
        <p className="mt-3 flex gap-2 text-sm text-emerald-800" role="status">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          Thank you. Our team checks every enquiry, then passes it to {name}, who will reply
          directly.
        </p>
      ) : !open ? (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            Questions about timings, services or appointments. Not for medical emergencies: call
            112.
          </p>
          <Button className="mt-4 w-full" onClick={() => setOpen(true)}>
            Write an enquiry
          </Button>
        </>
      ) : (
        <form onSubmit={submit} className="mt-3 space-y-3" noValidate>
          <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Please do not include medical reports, prescriptions or details of your condition. In an
            emergency call 112.
          </p>
          <Field label="Your name" error={fields.name}>
            <TextInput
              autoComplete="name"
              value={form.name}
              onChange={(e) => set('name')(e.target.value)}
              invalid={!!fields.name}
              required
            />
          </Field>
          <Field label="Email" error={fields.email}>
            <TextInput
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => set('email')(e.target.value)}
              invalid={!!fields.email}
              required
            />
          </Field>
          <Field label="Mobile (optional)" error={fields.phone}>
            <TextInput
              inputMode="tel"
              autoComplete="tel"
              value={form.phone}
              onChange={(e) => set('phone')(e.target.value)}
              invalid={!!fields.phone}
            />
          </Field>
          <Field label="Message" hint={`${form.message.length}/1000`} error={fields.message}>
            <textarea
              className={`${inputCls} h-28 py-2`}
              maxLength={1000}
              value={form.message}
              onChange={(e) => set('message')(e.target.value)}
              aria-invalid={!!fields.message || undefined}
              required
            />
          </Field>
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
              I am 18 or older and I agree that DoctorDM staff may read this enquiry and pass my
              name and contact details to {name}. See the{' '}
              <Link href="/privacy/" className="underline">
                privacy policy
              </Link>
              .
            </span>
          </label>
          {fields.consent && <p className="text-xs text-red-600">{fields.consent}</p>}
          <FormError message={error} />
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Sending…' : 'Send enquiry'}
          </Button>
        </form>
      )}
    </Card>
  );
}
