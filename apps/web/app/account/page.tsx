'use client';

import { Button, Card } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { Field, FormError, TextInput } from '@/components/form';
import { ChangeEmail } from '@/components/change-email';
import { InviteBanner } from '@/components/invite-banner';
import { StatusPill } from '@/components/status-pill';
import { ApiError, api, fieldErrors, getMe, type Me } from '@/lib/client-api';
import { splitSampleName } from '@/lib/format';

type ClaimRow = {
  reference: string;
  status: string;
  createdAt: string;
  type: 'PROFESSIONAL' | 'INSTITUTION';
  professional: { fullName: string; slug: string } | null;
  institution: { name: string; slug: string } | null;
};

export default function AccountPage() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>();
  const [claims, setClaims] = useState<ClaimRow[]>([]);
  const [listings, setListings] = useState(0);

  useEffect(() => {
    void getMe().then(async (m) => {
      if (!m) return router.replace('/login/?next=/account/');
      setMe(m);
      const [c, l] = await Promise.all([
        api<ClaimRow[]>('/claims/mine'),
        api<unknown[]>('/me/institutions'),
      ]);
      setClaims(c);
      setListings(l.length);
    });
  }, [router]);

  async function logout() {
    await api('/auth/logout', { method: 'POST' });
    router.push('/');
    router.refresh();
  }

  if (!me) return <Card className="h-48 animate-pulse bg-muted" />;
  const isStaff = me.permissions.includes('claims.review');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Signed in as {me.email}</p>
          <h1 className="text-3xl font-bold">Hello{me.fullName ? `, ${me.fullName}` : ''}</h1>
        </div>
        <div className="flex gap-2">
          {isStaff && (
            <Button asChild variant="secondary">
              <Link href="/admin/claims/">Claim review queue</Link>
            </Button>
          )}
          {me.permissions.includes('sales.work') && (
            <Button asChild variant="secondary">
              <Link href="/admin/crm/">Sales CRM</Link>
            </Button>
          )}
          {me.permissions.includes('profile_changes.review') && (
            <Button asChild variant="secondary">
              <Link href="/admin/profile-changes/">Profile changes</Link>
            </Button>
          )}
          {listings > 0 && (
            <Button asChild>
              <Link href="/dashboard/institution/">Clinic dashboard</Link>
            </Button>
          )}
          {claims.some((c) => c.status === 'APPROVED' && c.type === 'PROFESSIONAL') && (
            <Button asChild>
              <Link href="/dashboard/professional/">My dashboard</Link>
            </Button>
          )}
          <Button variant="outline" onClick={logout}>
            Log out
          </Button>
        </div>
      </div>
      {!me.emailVerified && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-warning/40 bg-warning/10 p-5">
          <p className="text-sm">Verify your email to claim a profile.</p>
          <Button asChild size="sm">
            <Link href="/verify-email/?next=/account/">Verify email</Link>
          </Button>
        </Card>
      )}
      <InviteBanner peer={listings > 0 || claims.some((c) => c.status === 'APPROVED')} />
      <ChangeEmail current={me.email} onChanged={() => void getMe().then((m) => m && setMe(m))} />
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">My claims</h2>
          <Button asChild size="sm">
            <Link href="/claim-profile/">Claim a profile</Link>
          </Button>
        </div>
        {claims.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">You have not claimed a profile yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {claims.map((c) => (
              <li key={c.reference}>
                <Link
                  href={`/account/claims/${c.reference}/`}
                  className="flex flex-wrap items-center gap-3 py-3 hover:bg-muted/50"
                >
                  <span className="font-mono text-sm text-secondary">{c.reference}</span>
                  <span className="flex-1 text-sm">
                    {c.professional
                      ? splitSampleName(c.professional.fullName).name
                      : c.institution
                        ? splitSampleName(c.institution.name).name
                        : ''}
                  </span>
                  <StatusPill status={c.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <ChangePassword />
    </div>
  );
}

function ChangePassword() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api('/auth/password', { method: 'POST', json: form });
      setForm({ currentPassword: '', newPassword: '' });
      setDone(true);
    } catch (err) {
      setFields(fieldErrors(err));
      setError(err instanceof ApiError ? err.message : 'Could not change the password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold">Change password</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Signs you out everywhere else. If you were given a one-time password, change it here.
      </p>
      <form
        onSubmit={submit}
        className="mt-4 grid max-w-xl gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <Field label="Current password" error={fields.currentPassword}>
          <TextInput
            type="password"
            autoComplete="current-password"
            value={form.currentPassword}
            onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
            required
          />
        </Field>
        <Field label="New password" error={fields.newPassword} hint="At least 10 characters">
          <TextInput
            type="password"
            autoComplete="new-password"
            value={form.newPassword}
            onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
            required
          />
        </Field>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Change'}
        </Button>
      </form>
      <div className="mt-3">
        <FormError message={error} />
        {done && <p className="text-sm text-emerald-700">Password changed.</p>}
      </div>
    </Card>
  );
}
