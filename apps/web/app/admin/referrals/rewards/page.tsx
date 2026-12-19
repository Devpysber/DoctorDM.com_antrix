'use client';

import { Button, Card, cn } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FormError, TextInput } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';
import { formatDateString } from '@/lib/format';

type Row = {
  id: string;
  kind: 'PRO_MONTHS' | 'POINTS';
  amount: number;
  status: 'PENDING' | 'GRANTED' | 'REVOKED';
  ruleKey: string;
  note: string | null;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  user: { id: string; name: string | null; email: string };
  subscription: { id: string; status: string; endsAt: string | null } | null;
};
type List = {
  total: number;
  page: number;
  pageSize: number;
  stats: { kind: Row['kind']; status: Row['status']; count: number; amount: number }[];
  rows: Row[];
};

const FILTERS = [
  ['PENDING', 'To switch on'],
  ['GRANTED', 'Granted'],
  ['REVOKED', 'Revoked'],
  ['ALL', 'All'],
] as const;

const what = (r: Pick<Row, 'kind' | 'amount'>) =>
  r.kind === 'PRO_MONTHS'
    ? `${r.amount} free Pro month${r.amount === 1 ? '' : 's'}`
    : `${r.amount} points`;

export default function ReferralRewardsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<string>('PENDING');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<List | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    api<List>(`/admin/referrals/rewards?status=${status}&page=${page}`)
      .then(setList)
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401)
          router.replace('/login/?next=/admin/referrals/rewards/');
        else setError(e instanceof ApiError ? e.message : 'Could not load rewards.');
      });
  }, [status, page, router]);
  useEffect(load, [load]);

  const sum = (kind: Row['kind'], st: Row['status']) =>
    list?.stats.find((s) => s.kind === kind && s.status === st)?.amount ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Referral rewards</h1>
          <p className="mt-1 max-w-3xl text-muted-foreground">
            Professionals and institutions earn free Pro months for verified colleagues they invite.
            Check the invites behind a reward, then switch it on: it creates or extends their Pro
            subscription. Patient points are added automatically and have no cash value.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/admin/referrals/">All referrals</Link>
        </Button>
      </div>
      {list && (
        <p className="text-sm text-muted-foreground">
          Pro months granted: {sum('PRO_MONTHS', 'GRANTED')} · waiting:{' '}
          {sum('PRO_MONTHS', 'PENDING')} · points given:{' '}
          {sum('POINTS', 'GRANTED').toLocaleString('en-IN')}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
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
      {list === null ? (
        !error && <Card className="h-40 animate-pulse bg-muted" />
      ) : list.rows.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">Nothing here.</Card>
      ) : (
        <div className="space-y-3">
          {list.rows.map((r) => (
            <RewardCard key={r.id} row={r} onDone={load} />
          ))}
          <div className="flex justify-end gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page * list.pageSize >= list.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function RewardCard({ row, onDone }: { row: Row; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(action: 'GRANT' | 'REVOKE') {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/referrals/rewards/${row.id}/decision`, {
        method: 'POST',
        json: { action, note: note || undefined },
      });
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  const milestone = row.ruleKey.startsWith('pro:') ? Number(row.ruleKey.slice(4)) : null;
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{what(row)}</p>
          <p className="text-sm text-muted-foreground">
            {row.user.name ?? '—'} · {row.user.email}
            {milestone && ` · reached ${milestone} verified colleague${milestone === 1 ? '' : 's'}`}
          </p>
        </div>
        <span className="text-sm text-muted-foreground">
          Earned {formatDateString(row.createdAt)}
        </span>
        <Button asChild size="sm" variant="ghost">
          <Link href={`/admin/referrals/?q=${encodeURIComponent(row.user.email)}`}>
            Their invites
          </Link>
        </Button>
      </div>
      {row.status !== 'PENDING' && (
        <p className="mt-2 text-sm text-muted-foreground">
          {row.status === 'GRANTED' ? 'Granted' : 'Revoked'}
          {row.decidedAt && ` ${formatDateString(row.decidedAt)}`}
          {row.decidedBy ? ` by ${row.decidedBy}` : row.decidedAt ? ' automatically' : ''}
          {row.note && `. Note: ${row.note}`}
          {row.subscription &&
            `. Pro ${row.subscription.status.toLowerCase()}${row.subscription.endsAt ? ` until ${formatDateString(row.subscription.endsAt)}` : ''}`}
        </p>
      )}
      {row.status !== 'REVOKED' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <TextInput
            className="min-w-60 flex-1"
            placeholder="Note (required to revoke)"
            value={note}
            maxLength={1000}
            onChange={(e) => setNote(e.target.value)}
          />
          {row.status === 'PENDING' && (
            <Button size="sm" disabled={busy} onClick={() => void decide('GRANT')}>
              Switch on
            </Button>
          )}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void decide('REVOKE')}>
            Revoke
          </Button>
        </div>
      )}
      <FormError message={error} />
    </Card>
  );
}
