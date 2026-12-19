'use client';

import { Button, Card } from '@doctordm/ui';
import { LogIn } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { Field, FormError, TextInput, inputCls } from '@/components/form';
import { api, ApiError, fieldErrors, getMe, type Me } from '@/lib/client-api';
import { trackAd } from '@/lib/analytics';

export function InstitutionClaimForm({
  institutionId,
  slug,
}: {
  institutionId: string;
  slug: string;
}) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const here = `/claim-profile/clinic/${slug}/`;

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
          The claim is linked to your own DoctorDM account, so you can follow its progress and
          manage the listing once it is approved.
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
      const claim = await api<{ reference: string }>('/claims/institution', {
        method: 'POST',
        json: {
          institutionId,
          fullName: f.get('fullName'),
          designation: f.get('designation'),
          officialEmail: f.get('officialEmail'),
          mobile: f.get('mobile'),
          registrationDetails: f.get('registrationDetails'),
          declarationOfAuthority: f.get('declarationOfAuthority') === 'on',
          privacyNoticeAccepted: f.get('privacyNoticeAccepted') === 'on',
        },
      });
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
          <Field label="Your full name" error={fields.fullName}>
            <TextInput
              name="fullName"
              defaultValue={me.fullName ?? ''}
              required
              invalid={!!fields.fullName}
            />
          </Field>
          <Field
            label="Your designation"
            error={fields.designation}
            hint="e.g. Director, Administrator"
          >
            <TextInput name="designation" required invalid={!!fields.designation} />
          </Field>
          <Field
            label="Official email"
            error={fields.officialEmail}
            hint="Use the institution's email domain if it has one. We will send a code to it."
          >
            <TextInput
              name="officialEmail"
              type="email"
              required
              invalid={!!fields.officialEmail}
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
        </div>
        <Field
          label="Registration details"
          error={fields.registrationDetails}
          hint="Clinical establishment registration number and issuing authority, or the ABDM Health Facility Registry ID."
        >
          <textarea
            name="registrationDetails"
            required
            minLength={2}
            maxLength={500}
            rows={3}
            className={`${inputCls} h-auto py-2`}
          />
        </Field>
        <div className="space-y-3 rounded-md bg-muted p-4 text-sm">
          <label className="flex gap-3">
            <input
              type="checkbox"
              name="declarationOfAuthority"
              required
              className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
            />
            <span>
              I am authorised to act for this institution, and the information I provide is
              accurate. I understand that managing this listing does not let me change any
              doctor&apos;s credentials.
              {fields.declarationOfAuthority && (
                <span className="block text-xs text-red-600">{fields.declarationOfAuthority}</span>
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
              and agree that DoctorDM may use the documents only to verify this claim.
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
