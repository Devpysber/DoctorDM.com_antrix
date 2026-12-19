'use client';

import { Button, Card } from '@doctordm/ui';
import { LogIn } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Field, FormError, Select, TextInput } from '@/components/form';
import { api, ApiError, fieldErrors, getMe, type Me } from '@/lib/client-api';
import { trackAd } from '@/lib/analytics';

type Authority = { id: string; name: string; state: string | null };
type Props = {
  categories: { id: string; name: string; authorities: Authority[] }[];
  specialties: { id: string; name: string; categoryId: string | null }[];
};

const HERE = '/claim-profile/new/';

export function NewListingForm({ categories, specialties }: Props) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getMe().then(setMe);
  }, []);

  const authorities = useMemo(
    () => categories.find((c) => c.id === categoryId)?.authorities ?? [],
    [categories, categoryId],
  );
  const categorySpecialties = useMemo(
    () => specialties.filter((s) => !s.categoryId || s.categoryId === categoryId),
    [specialties, categoryId],
  );

  if (me === undefined) return <Card className="h-64 animate-pulse bg-muted" />;

  if (me === null) {
    return (
      <Card className="p-8 text-center">
        <LogIn className="mx-auto h-10 w-10 text-primary" />
        <h2 className="mt-4 text-xl font-semibold">Step 1: create your free account</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Your application is linked to your DoctorDM account, so you can follow its progress and
          manage your profile once it is live.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild size="lg">
            <Link href={`/signup/?next=${encodeURIComponent(HERE)}`}>Create account</Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={`/login/?next=${encodeURIComponent(HERE)}`}>Log in</Link>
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
          <Link href={`/verify-email/?next=${encodeURIComponent(HERE)}`}>Enter the code</Link>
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
      const claim = await api<{ reference: string }>('/claims/new-listing', {
        method: 'POST',
        json: {
          fullName: f.get('fullName'),
          professionalTitle: f.get('professionalTitle'),
          categoryId: f.get('categoryId'),
          specialtyId: f.get('specialtyId') || undefined,
          email: f.get('email'),
          mobile: f.get('mobile'),
          city: f.get('city'),
          registrationAuthorityId: f.get('registrationAuthorityId'),
          registrationNumber: f.get('registrationNumber'),
          declarationAccepted: f.get('declarationAccepted') === 'on',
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
            : 'Could not start the application.',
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
          <Field
            label="Qualifications"
            error={fields.professionalTitle}
            hint="As you want them shown, e.g. MBBS, MD (Medicine)."
          >
            <TextInput
              name="professionalTitle"
              required
              placeholder="MBBS, MD (Medicine)"
              invalid={!!fields.professionalTitle}
            />
          </Field>
          <Field label="Professional category" error={fields.categoryId}>
            <Select
              name="categoryId"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Main specialty (optional)" error={fields.specialtyId}>
            <Select name="specialtyId" defaultValue="" key={categoryId}>
              <option value="">Choose a specialty</option>
              {categorySpecialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="City of practice" error={fields.city}>
            <TextInput name="city" required invalid={!!fields.city} />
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
          <Field label="Registering council" error={fields.registrationAuthorityId}>
            <Select name="registrationAuthorityId" required defaultValue="" key={categoryId}>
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
              I confirm that I am the professional named above, that I hold a current registration
              with the council I have chosen, and that the information I provide is accurate.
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
              and agree that DoctorDM may use my documents only to verify this application.
            </span>
          </label>
        </div>
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Starting application…' : 'Continue to verification'}
        </Button>
      </form>
    </Card>
  );
}
