'use client';

import { Button, Card } from '@doctordm/ui';
import { LogIn } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { Field, FormError, Select, TextInput } from '@/components/form';
import { api, ApiError, fieldErrors, getMe, type Me } from '@/lib/client-api';
import { track, trackAd } from '@/lib/analytics';

type Props = {
  professionalId: string;
  slug: string;
  defaultCity: string;
  authorities: { id: string; name: string; state: string | null }[];
};

export function ClaimForm({ professionalId, slug, defaultCity, authorities }: Props) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const here = `/claim-profile/${slug}/`;

  useEffect(() => {
    void getMe().then(setMe);
  }, []);

  if (me === undefined) return <Card className="h-64 animate-pulse bg-muted" />;

  if (me === null) {
    return (
      <Card className="p-8 text-center">
        <LogIn className="mx-auto h-10 w-10 text-primary" />
        <h2 className="mt-4 text-xl font-semibold">Create an account to continue</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Your claim is linked to your DoctorDM account, so you can follow its progress and manage
          your profile once it is approved.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild size="lg">
            <Link href={`/signup/?next=${encodeURIComponent(here)}`}>Create account</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={`/login/?next=${encodeURIComponent(here)}`}>Log in</Link>
          </Button>
        </div>
      </Card>
    );
  }

  if (!me.emailVerified) {
    return (
      <Card className="p-8 text-center">
        <h2 className="text-xl font-semibold">Verify your account email first</h2>
        <p className="mt-2 text-sm text-muted-foreground">We sent a 6-digit code to {me.email}.</p>
        <Button asChild size="lg" className="mt-6">
          <Link href={`/verify-email/?next=${encodeURIComponent(here)}`}>Enter the code</Link>
        </Button>
      </Card>
    );
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const claim = await api<{ reference: string }>('/claims/professional', {
        method: 'POST',
        json: {
          professionalId,
          fullName: f.get('fullName'),
          email: f.get('email'),
          mobile: f.get('mobile'),
          city: f.get('city'),
          registrationAuthorityId: f.get('registrationAuthorityId'),
          registrationNumber: f.get('registrationNumber'),
          declarationAccepted: f.get('declarationAccepted') === 'on',
          privacyNoticeAccepted: f.get('privacyNoticeAccepted') === 'on',
        },
      });
      track('claim_started', { claim_type: 'professional' });
      trackAd('Lead');
      router.push(`/account/claims/${claim.reference}/`);
    } catch (err) {
      const fe = fieldErrors(err);
      setFields(fe);
      setError(
        Object.keys(fe).length
          ? 'Please check the highlighted fields.'
          : err instanceof ApiError
            ? err.message
            : 'Could not start the claim.',
      );
      setBusy(false);
    }
  }

  return (
    <Card className="p-6 sm:p-8">
      <form onSubmit={onSubmit} className="space-y-5">
        <FormError message={error} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name (as registered)" error={fields.fullName}>
            <TextInput
              name="fullName"
              defaultValue={me.fullName ?? ''}
              required
              invalid={!!fields.fullName}
            />
          </Field>
          <Field label="City of practice" error={fields.city}>
            <TextInput name="city" defaultValue={defaultCity} required invalid={!!fields.city} />
          </Field>
          <Field
            label="Contact email"
            error={fields.email}
            hint="We will send a code to confirm it."
          >
            <TextInput
              name="email"
              type="email"
              defaultValue={me.email}
              required
              invalid={!!fields.email}
            />
          </Field>
          <Field label="Mobile number" error={fields.mobile}>
            <TextInput
              name="mobile"
              type="tel"
              placeholder="98765 43210"
              required
              invalid={!!fields.mobile}
            />
          </Field>
          <Field label="Registering council" error={fields.registrationAuthorityId}>
            <Select name="registrationAuthorityId" required defaultValue="">
              <option value="" disabled>
                Choose a council
              </option>
              {authorities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                  {a.state ? ` (${a.state})` : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Registration number" error={fields.registrationNumber}>
            <TextInput name="registrationNumber" required invalid={!!fields.registrationNumber} />
          </Field>
        </div>
        <div className="space-y-3 rounded-md bg-muted p-4 text-sm">
          <label className="flex gap-3">
            <input
              type="checkbox"
              name="declarationAccepted"
              required
              className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
            />
            <span>
              I confirm that I am the professional named in this profile and that the information I
              provide is accurate.
              {fields.declarationAccepted && (
                <span className="block text-xs text-red-600">{fields.declarationAccepted}</span>
              )}
            </span>
          </label>
          <label className="flex gap-3">
            <input
              type="checkbox"
              name="privacyNoticeAccepted"
              required
              className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
            />
            <span>
              I have read the{' '}
              <Link href="/privacy/" className="font-medium text-primary hover:underline">
                privacy notice
              </Link>{' '}
              and agree that DoctorDM may use my documents only to verify this claim.
            </span>
          </label>
        </div>
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Starting claim…' : 'Continue'}
        </Button>
      </form>
    </Card>
  );
}
