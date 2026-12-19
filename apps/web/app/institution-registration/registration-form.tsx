'use client';

import { Button, Card } from '@doctordm/ui';
import { LogIn } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Field, FormError, Select, TextInput } from '@/components/form';
import { api, ApiError, fieldErrors, getMe, type Me } from '@/lib/client-api';
import { institutionTypeText } from '@/lib/format';
import { trackAd } from '@/lib/analytics';

type StateOption = { id: string; name: string; cities: string[] };
type Match = { name: string; slug: string; type: string; isClaimed: boolean };

const HERE = '/institution-registration/#register';
const TYPES = [
  'CLINIC',
  'HOSPITAL',
  'DIAGNOSTIC_CENTRE',
  'DENTAL_CLINIC',
  'PHYSIOTHERAPY_CENTRE',
  'HEALTHCARE_CENTRE',
  'OTHER',
] as const;

/** Register a clinic, hospital or centre that is not on DoctorDM yet (PRD 8.4). */
export function InstitutionRegistrationForm({ states }: { states: StateOption[] }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [stateId, setStateId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [notListed, setNotListed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void getMe().then(setMe);
  }, []);

  const cities = useMemo(
    () => states.find((s) => s.id === stateId)?.cities ?? [],
    [states, stateId],
  );

  if (me === undefined) return <Card className="h-64 animate-pulse bg-muted" />;

  if (me === null) {
    return (
      <Card className="p-8 text-center">
        <LogIn className="mx-auto h-10 w-10 text-primary" />
        <h2 className="mt-4 text-xl font-semibold">Step 1: create your free account</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          The registration is linked to your own DoctorDM login. You will use the same login to
          follow the review and, once approved, to manage the listing from the clinic dashboard.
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

  async function submit(confirmNotListed: boolean) {
    const form = formRef.current;
    if (!form) return;
    const f = new FormData(form);
    const opt = (k: string) => {
      const v = String(f.get(k) ?? '').trim();
      return v === '' ? undefined : v;
    };
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const claim = await api<{ reference: string }>('/claims/new-institution-listing', {
        method: 'POST',
        json: {
          name: f.get('name'),
          type: f.get('type'),
          addressLine: f.get('addressLine'),
          stateId: f.get('stateId'),
          city: f.get('city'),
          postalCode: f.get('postalCode'),
          publicPhone: opt('publicPhone'),
          website: opt('website'),
          registrationScheme: f.get('registrationScheme'),
          registrationNumber: f.get('registrationNumber'),
          registrationAuthority: f.get('registrationAuthority'),
          fullName: f.get('fullName'),
          designation: f.get('designation'),
          officialEmail: f.get('officialEmail'),
          mobile: f.get('mobile'),
          declarationOfAuthority: f.get('declarationOfAuthority') === 'on',
          privacyNoticeAccepted: f.get('privacyNoticeAccepted') === 'on',
          ...(confirmNotListed && { confirmNotListed: true }),
        },
      });
      trackAd('Lead');
      router.push(`/account/claims/${claim.reference}/`);
    } catch (err) {
      const found =
        err instanceof ApiError && err.status === 409
          ? (err.details as { matches?: Match[] } | undefined)?.matches
          : undefined;
      setMatches(found?.length ? found : null);
      setNotListed(false);
      const fe = fieldErrors(err);
      setFields(fe);
      setError(
        Object.keys(fe).length
          ? 'Please check the highlighted fields.'
          : err instanceof ApiError
            ? err.message
            : 'Could not start the registration.',
      );
      setBusy(false);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submit(Boolean(matches && notListed));
  }

  return (
    <Card className="p-6 sm:p-8">
      <form
        ref={formRef}
        onSubmit={onSubmit}
        onChange={(e) => {
          // A changed name or place may no longer match the listings shown.
          const n = (e.target as unknown as { name?: string }).name ?? '';
          if (matches && ['name', 'city', 'stateId'].includes(n)) setMatches(null);
        }}
        className="space-y-6"
      >
        <FormError message={error} />
        {matches && (
          <div className="rounded-md border border-amber-300 bg-amber-50 p-4 text-sm">
            <p className="font-semibold text-secondary">Is it one of these listings?</p>
            <ul className="mt-2 space-y-2">
              {matches.map((m) => (
                <li key={m.slug} className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {m.name}{' '}
                    <span className="text-muted-foreground">· {institutionTypeText(m.type)}</span>
                  </span>
                  {m.isClaimed ? (
                    <span className="text-xs text-muted-foreground">Already claimed</span>
                  ) : (
                    <Link
                      href={`/claim-profile/clinic/${m.slug}/`}
                      className="font-semibold text-primary hover:underline"
                    >
                      Claim this listing
                    </Link>
                  )}
                </li>
              ))}
            </ul>
            <label className="mt-3 flex gap-3">
              <input
                type="checkbox"
                checked={notListed}
                onChange={(e) => setNotListed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
              />
              <span>None of these is my establishment. Register it as a new listing.</span>
            </label>
          </div>
        )}

        <fieldset className="space-y-5">
          <legend className="text-base font-semibold">The establishment</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label="Name"
              error={fields.name}
              hint="As written on the registration certificate."
            >
              <TextInput name="name" required minLength={3} invalid={!!fields.name} />
            </Field>
            <Field label="Type" error={fields.type}>
              <Select name="type" required defaultValue="CLINIC">
                {TYPES.map((t) => (
                  <option key={t} value={t}>
                    {institutionTypeText(t)}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="Address" error={fields.addressLine} hint="Building, street and area.">
                <TextInput
                  name="addressLine"
                  required
                  minLength={5}
                  invalid={!!fields.addressLine}
                />
              </Field>
            </div>
            <Field label="State" error={fields.stateId}>
              <Select
                name="stateId"
                required
                value={stateId}
                onChange={(e) => setStateId(e.target.value)}
              >
                <option value="" disabled>
                  Choose a state
                </option>
                {states.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="City or town" error={fields.city}>
              <TextInput
                name="city"
                list="registration-cities"
                required
                autoComplete="off"
                invalid={!!fields.city}
              />
              <datalist id="registration-cities">
                {cities.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </Field>
            <Field label="PIN code" error={fields.postalCode}>
              <TextInput
                name="postalCode"
                inputMode="numeric"
                pattern="[1-9][0-9]{5}"
                maxLength={6}
                required
                invalid={!!fields.postalCode}
              />
            </Field>
            <Field
              label="Phone for patients (optional)"
              error={fields.publicPhone}
              hint="Shown only to visitors who are logged in."
            >
              <TextInput name="publicPhone" type="tel" invalid={!!fields.publicPhone} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Website (optional)" error={fields.website}>
                <TextInput
                  name="website"
                  type="url"
                  placeholder="https://"
                  invalid={!!fields.website}
                />
              </Field>
            </div>
          </div>
        </fieldset>

        <fieldset className="space-y-5">
          <legend className="text-base font-semibold">Legal registration</legend>
          <p className="text-sm text-muted-foreground">
            Every clinical establishment in India must be registered under the Clinical
            Establishments (Registration and Regulation) Act, 2010 or its state&apos;s own act (for
            example a nursing home or private medical establishments act). You will upload the
            certificate in the next step.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Registration type" error={fields.registrationScheme}>
                <Select
                  name="registrationScheme"
                  required
                  defaultValue="CLINICAL_ESTABLISHMENT_REGISTRATION"
                >
                  <option value="CLINICAL_ESTABLISHMENT_REGISTRATION">
                    Clinical establishment registration or state licence
                  </option>
                  <option value="HFR_ID">ABDM Health Facility Registry (HFR) ID</option>
                </Select>
              </Field>
            </div>
            <Field label="Registration number" error={fields.registrationNumber}>
              <TextInput
                name="registrationNumber"
                required
                minLength={3}
                invalid={!!fields.registrationNumber}
              />
            </Field>
            <Field
              label="Issued by"
              error={fields.registrationAuthority}
              hint="e.g. District Registering Authority, Pune"
            >
              <TextInput
                name="registrationAuthority"
                required
                minLength={3}
                invalid={!!fields.registrationAuthority}
              />
            </Field>
          </div>
        </fieldset>

        <fieldset className="space-y-5">
          <legend className="text-base font-semibold">You, the authorised representative</legend>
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
              hint="e.g. Owner, Medical Director, Administrator"
            >
              <TextInput name="designation" required invalid={!!fields.designation} />
            </Field>
            <Field
              label="Official email"
              error={fields.officialEmail}
              hint="We will send a code to confirm it."
            >
              <TextInput
                name="officialEmail"
                type="email"
                defaultValue={me.email}
                required
                invalid={!!fields.officialEmail}
              />
            </Field>
            <Field
              label="Your mobile number"
              error={fields.mobile}
              hint="For our verification team only. Never shown publicly."
            >
              <TextInput
                name="mobile"
                type="tel"
                placeholder="98765 43210"
                required
                invalid={!!fields.mobile}
              />
            </Field>
          </div>
        </fieldset>

        <div className="space-y-3 rounded-md bg-muted p-4 text-sm">
          <label className="flex gap-3">
            <input
              type="checkbox"
              name="declarationOfAuthority"
              required
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
            />
            <span>
              I am authorised to register this establishment, it holds a current registration or
              licence to operate, and the information I give is accurate. I understand that managing
              the listing does not let me change any doctor&apos;s credentials, and that DoctorDM
              may remove the listing if the information is false.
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
              className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--primary)]"
            />
            <span>
              I agree to the{' '}
              <Link href="/terms/" className="font-medium text-primary hover:underline">
                Terms of Use
              </Link>{' '}
              and have read the{' '}
              <Link href="/privacy/" className="font-medium text-primary hover:underline">
                Privacy Policy
              </Link>
              . DoctorDM may use my details and the documents I upload only to verify this
              registration and run the listing. Documents stay private and are never published.
            </span>
          </label>
        </div>
        <Button type="submit" size="lg" disabled={busy || Boolean(matches && !notListed)}>
          {busy ? 'Starting registration…' : 'Continue to verification'}
        </Button>
      </form>
    </Card>
  );
}
