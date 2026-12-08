'use client';

import { Button, Card, cn } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ChangeStatus } from '@/components/change-status';
import { FormError, TextInput } from '@/components/form';
import { api, ApiError } from '@/lib/client-api';
import {
  formatDateString,
  institutionHref,
  institutionTypeText,
  professionalHref,
  splitSampleName,
} from '@/lib/format';
import { changeFieldText, changeValueText } from '@/lib/profile-changes';

type Row = {
  id: string;
  fieldPath: string;
  oldValue: unknown;
  newValue: unknown;
  reason: string | null;
  status: string;
  decisionNote: string | null;
  createdAt: string;
  requestedBy?: string;
  reviewedBy: string | null;
  professional: {
    slug: string;
    fullName: string;
    registrations: { registrationNumber: string; authority: string }[];
  } | null;
  institution: {
    slug: string;
    name: string;
    type: string;
    identifiers: { scheme: string; value: string }[];
  } | null;
  branch: string | null;
};

const FILTERS = [
  ['PENDING', 'Waiting'],
  ['APPROVED', 'Approved'],
  ['REJECTED', 'Rejected'],
  ['WITHDRAWN', 'Withdrawn'],
] as const;

export default function ProfileChangesQueue() {
  const router = useRouter();
  const [status, setStatus] = useState<string>('PENDING');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setRows(null);
    api<Row[]>(`/admin/profile-changes?status=${status}`)
      .then(setRows)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace('/login/?next=/admin/profile-changes/');
        else setError(err instanceof ApiError ? err.message : 'Could not load changes.');
      });
  }, [status, router]);

  useEffect(load, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Profile change requests</h1>
          <p className="mt-1 text-muted-foreground">
            Name corrections, new qualifications and new practice locations asked for by profile
            owners. Approving applies the change at once and is logged.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/claims/">Claim queue</Link>
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setStatus(value)}
            className={cn(
              'rounded-full border px-3 py-1 text-sm font-medium',
              status === value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card hover:bg-muted',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <FormError message={error} />
      {rows === null ? (
        !error && <Card className="h-40 animate-pulse bg-muted" />
      ) : rows.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">Nothing here.</Card>
      ) : (
        <div className="space-y-4">
          {rows.map((r) => (
            <ChangeCard key={r.id} row={r} onDecided={load} />
          ))}
        </div>
      )}
    </div>
  );
}

function ChangeCard({ row, onDecided }: { row: Row; onDecided: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const p = row.professional;

  async function decide(action: 'APPROVE' | 'REJECT') {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/profile-changes/${row.id}/decision`, {
        method: 'POST',
        json: { action, note: note || undefined },
      });
      onDecided();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the decision.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {changeFieldText(row.fieldPath)}
          </p>
          {p && (
            <Link href={professionalHref(p.slug)} className="text-lg font-semibold hover:underline">
              {splitSampleName(p.fullName).name}
            </Link>
          )}
          {row.institution && (
            <Link
              href={institutionHref(row.institution.type, row.institution.slug)}
              className="text-lg font-semibold hover:underline"
            >
              {splitSampleName(row.institution.name).name}
            </Link>
          )}
          {row.institution && (
            <p className="text-sm text-muted-foreground">
              {[
                institutionTypeText(row.institution.type),
                row.branch && `Location: ${row.branch}`,
                ...row.institution.identifiers.map((x) => `${x.scheme} ${x.value}`),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
          {p && p.registrations.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {p.registrations.map((g) => `${g.authority} ${g.registrationNumber}`).join(' · ')}
            </p>
          )}
        </div>
        <div className="text-right text-sm text-muted-foreground">
          <ChangeStatus status={row.status} />
          <p className="mt-1">
            {formatDateString(row.createdAt)} by {row.requestedBy}
          </p>
        </div>
      </div>
      <div className="mt-4 grid gap-3 rounded-lg bg-muted/60 p-4 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs font-semibold text-muted-foreground">Now</p>
          <p>{changeValueText(row.oldValue)}</p>
        </div>
        <div>
          <p className="text-xs font-semibold text-muted-foreground">Requested</p>
          <p className="font-medium">{changeValueText(row.newValue)}</p>
        </div>
        {row.reason && (
          <div className="sm:col-span-2">
            <p className="text-xs font-semibold text-muted-foreground">Reason given</p>
            <p>{row.reason}</p>
          </div>
        )}
      </div>
      {row.status === 'PENDING' ? (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <TextInput
            aria-label="Decision note"
            className="mt-0 min-w-64 flex-1"
            placeholder="Note (required to reject, e.g. what you checked)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button onClick={() => void decide('APPROVE')} disabled={busy}>
            Approve
          </Button>
          <Button variant="outline" onClick={() => void decide('REJECT')} disabled={busy}>
            Reject
          </Button>
        </div>
      ) : (
        (row.decisionNote || row.reviewedBy) && (
          <p className="mt-3 text-sm text-muted-foreground">
            {row.reviewedBy && `Decided by ${row.reviewedBy}. `}
            {row.decisionNote}
          </p>
        )
      )}
      <FormError message={error} />
    </Card>
  );
}
