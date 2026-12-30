'use client';

import type { RequestType } from '@doctordm/validation';
import { Button, Card } from '@doctordm/ui';
import { CheckCircle2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Field, FormError, Select, TextInput, inputCls } from '@/components/form';
import { ApiError, api, fieldErrors } from '@/lib/client-api';
import { REQUEST_LABELS } from '@/lib/request-types';

type Listing = { kind: 'professional' | 'institution'; slug: string; name: string };

const HINTS: Partial<Record<RequestType, string>> = {
  LISTING_CORRECTION: 'What is wrong, and what should it say?',
  LISTING_REMOVAL:
    'Tell us how you are connected to the listing. We will check that you are the person or business listed.',
  CONTENT_COMPLAINT:
    'Give the link to the page, and say what is unlawful, misleading or infringes your rights.',
  ERASURE: 'Tell us which data: your account, a callback request, an enquiry, or everything.',
};

export function RequestForm({
  listing,
  initialType,
}: {
  listing: Listing | null;
  initialType?: RequestType;
}) {
  const [type, setType] = useState<RequestType | ''>(
    initialType ?? (listing ? 'LISTING_CORRECTION' : ''),
  );
  const [form, setForm] = useState({ name: '', email: '', phone: '', details: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [reference, setReference] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!type) return setFields({ type: 'Choose what this is about' });
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const r = await api<{ reference: string }>('/requests', {
        method: 'POST',
        json: {
          type,
          ...(listing ? { subjectType: listing.kind, slug: listing.slug } : {}),
          ...form,
        },
      });
      setReference(r.reference);
    } catch (err) {
      setFields(fieldErrors(err));
      setError(
        err instanceof ApiError && err.status === 429
          ? 'Too many requests from this connection. Please try again in a minute.'
          : err instanceof ApiError
            ? err.message
            : 'Could not send your request.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (reference)
    return (
      <Card className="p-6" role="status">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <CheckCircle2 className="size-5 text-emerald-700" aria-hidden /> We have your request
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Your reference is <strong className="font-mono text-secondary">{reference}</strong>. We
          will answer at {form.email}.
        </p>
      </Card>
    );

  return (
    <Card className="p-6">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {listing && (
          <p className="rounded-md bg-muted px-3 py-2 text-sm">
            About: <strong className="text-secondary">{listing.name}</strong>
          </p>
        )}
        <Field label="What is this about?" error={fields.type}>
          <Select
            value={type}
            onChange={(e) => setType(e.target.value as RequestType)}
            aria-invalid={!!fields.type || undefined}
            required
          >
            <option value="" disabled>
              Choose one
            </option>
            {Object.entries(REQUEST_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Details"
          error={fields.details}
          hint={`${(type && HINTS[type]) || 'Tell us what you need.'} Please do not include medical information.`}
        >
          <textarea
            className={`${inputCls} h-32 py-2`}
            maxLength={2000}
            value={form.details}
            onChange={(e) => set('details')(e.target.value)}
            aria-invalid={!!fields.details || undefined}
            required
          />
        </Field>
        <Field label="Your name" error={fields.name}>
          <TextInput
            autoComplete="name"
            maxLength={120}
            value={form.name}
            onChange={(e) => set('name')(e.target.value)}
            invalid={!!fields.name}
            required
          />
        </Field>
        <Field
          label="Email"
          error={fields.email}
          hint="Use the email you used on DoctorDM, if you have an account."
        >
          <TextInput
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => set('email')(e.target.value)}
            invalid={!!fields.email}
            required
          />
        </Field>
        <Field
          label="Mobile (optional)"
          error={fields.phone}
          hint="Needed if your request is about a callback or WhatsApp enquiry, so we can find it."
        >
          <TextInput
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => set('phone')(e.target.value)}
            invalid={!!fields.phone}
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
        <p className="text-xs text-muted-foreground">
          We use these details only to handle this request.
        </p>
        <FormError message={error} />
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Sending…' : 'Send request'}
        </Button>
      </form>
    </Card>
  );
}
