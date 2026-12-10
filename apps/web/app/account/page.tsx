'use client';

import { Button, Card } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ChangeEmail } from '@/components/change-email';
import { StatusPill } from '@/components/status-pill';
import { api, getMe, type Me } from '@/lib/client-api';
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
    </div>
  );
}
