'use client';

import { Card } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { FormError } from '@/components/form';
import { StatusPill } from '@/components/status-pill';
import { CLAIM_STATUS_TEXT } from '@/lib/claim-status';
import { api, ApiError } from '@/lib/client-api';
import { formatDateString, institutionTypeText, splitSampleName } from '@/lib/format';

type Row = {
  reference: string;
  status: string;
  createsListing?: boolean;
  submittedFullName: string;
  type: 'PROFESSIONAL' | 'INSTITUTION';
  professional: { fullName: string; slug: string; category: { name: string } } | null;
  institution: { name: string; slug: string; type: string } | null;
  registrationAuthority: string | null;
  submittedRegistrationNumber: string | null;
  documentCount: number;
  submittedAt: string | null;
};

const FILTERS = ['', 'UNDER_REVIEW', 'ADDITIONAL_INFORMATION_REQUIRED', 'APPROVED', 'REJECTED'];

function Queue() {
  const router = useRouter();
  const status = useSearchParams().get('status') ?? '';
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRows(null);
    api<Row[]>(`/admin/claims${status ? `?status=${status}` : ''}`)
      .then(setRows)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace('/login/?next=/admin/claims/');
        else setError(err instanceof ApiError ? err.message : 'Could not load claims.');
      });
  }, [status, router]);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">Claim review queue</h1>
      <nav className="flex flex-wrap gap-2" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <Link
            key={f || 'open'}
            href={f ? `/admin/claims/?status=${f}` : '/admin/claims/'}
            className={`rounded-full border px-3 py-1 text-sm ${status === f ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-card'}`}
          >
            {f ? CLAIM_STATUS_TEXT[f]?.label : 'Open'}
          </Link>
        ))}
      </nav>
      <FormError message={error} />
      {!error && (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Profile</th>
                <th className="px-4 py-3">Claimant</th>
                <th className="px-4 py-3">Registration</th>
                <th className="px-4 py-3">Docs</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows === null && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              )}
              {rows?.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    No claims here.
                  </td>
                </tr>
              )}
              {rows?.map((r) => (
                <tr key={r.reference} className="hover:bg-muted/50">
                  <td className="px-4 py-3 font-mono">
                    <Link
                      href={`/admin/claims/${r.reference}/`}
                      className="font-semibold text-primary hover:underline"
                    >
                      {r.reference}
                    </Link>
                    {r.createsListing && <NewListingTag />}
                  </td>
                  <td className="px-4 py-3">
                    {r.professional && splitSampleName(r.professional.fullName).name}
                    {r.institution && splitSampleName(r.institution.name).name}
                    <span className="block text-xs text-muted-foreground">
                      {r.professional?.category.name}
                      {r.institution && `${institutionTypeText(r.institution.type)} listing`}
                    </span>
                  </td>
                  <td className="px-4 py-3">{r.submittedFullName}</td>
                  <td className="px-4 py-3">
                    {r.type === 'INSTITUTION' ? (
                      <span className="text-muted-foreground">See claim</span>
                    ) : (
                      <>
                        {r.registrationAuthority}{' '}
                        <span className="font-mono">{r.submittedRegistrationNumber}</span>
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3">{r.documentCount}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {r.submittedAt ? formatDateString(r.submittedAt) : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <StatusPill status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

export default function AdminClaimsPage() {
  return (
    <Suspense>
      <Queue />
    </Suspense>
  );
}

/** Marks a doctor who was not listed before: approving also publishes a new profile. */
function NewListingTag() {
  return (
    <span className="mt-1 block w-fit rounded bg-primary-soft px-1.5 py-0.5 font-sans text-[11px] font-semibold text-primary">
      New listing
    </span>
  );
}
