'use client';

import { Button, Card, cn } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FormError, TextInput } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';
import { formatDateString, institutionHref, professionalHref, splitSampleName } from '@/lib/format';

type Person = {
  id: string;
  name: string | null;
  email: string;
  emailVerified: boolean;
  listing:
    | { kind: 'professional'; name: string; slug: string }
    | { kind: 'institution'; name: string; slug: string; type: string }
    | null;
  prospect: { id: string; stage: string } | null;
};
type Row = {
  id: string;
  status: 'SIGNED_UP' | 'QUALIFIED' | 'HELD' | 'REJECTED';
  audience: 'PROFESSIONAL' | 'INSTITUTION' | 'PATIENT' | null;
  channel: string | null;
  holdReason: string | null;
  decisionNote: string | null;
  decidedBy: string | null;
  createdAt: string;
  qualifiedAt: string | null;
  referrer: Person | null;
  referred: Person | null;
};
type List = {
  total: number;
  page: number;
  pageSize: number;
  counts: Partial<Record<Row['status'], number>>;
  holdReasons: Record<string, string>;
  rows: Row[];
};
type Stats = {
  inviters: number;
  shares: number;
  visits: number;
  signedUp: number;
  qualified: number;
  held: number;
  rejected: number;
  qualifiedByAudience: Record<string, number>;
  topReferrers: { userId: string; name: string | null; email: string; count: number }[];
};

const FILTERS = [
  ['HELD', 'Needs a check'],
  ['ALL', 'All'],
  ['SIGNED_UP', 'Joined, not verified'],
  ['QUALIFIED', 'Verified'],
  ['REJECTED', 'Rejected'],
] as const;
const STATUS_TEXT: Record<Row['status'], string> = {
  SIGNED_UP: 'Joined, not verified',
  QUALIFIED: 'Verified',
  HELD: 'Needs a check',
  REJECTED: 'Rejected',
};
const AUDIENCE: Record<string, string> = {
  PROFESSIONAL: 'Doctor',
  INSTITUTION: 'Clinic / hospital',
  PATIENT: 'Member',
};

export default function AdminReferralsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<string>('HELD');
  const [q, setQ] = useState('');
  /** The search that is applied (q is what is typed). */
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<List | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [ready, setReady] = useState(false);
  // "Their invites" from the rewards page links here with ?q=<email>.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('q');
    if (fromUrl) {
      setQ(fromUrl);
      setSearch(fromUrl);
      setStatus('ALL');
    }
    setReady(true);
  }, []);

  const load = useCallback(() => {
    if (!ready) return;
    setError(null);
    const qs = new URLSearchParams({ status, page: String(page), ...(search && { q: search }) });
    Promise.all([api<List>(`/admin/referrals?${qs}`), api<Stats>('/admin/referrals/stats')])
      .then(([l, s]) => {
        setList(l);
        setStats(s);
      })
      .catch((e: unknown) => {
        if (e instanceof ApiError && e.status === 401)
          router.replace('/login/?next=/admin/referrals/');
        else setError(e instanceof ApiError ? e.message : 'Could not load referrals.');
      });
  }, [status, page, search, router, ready]);
  useEffect(load, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Referrals</h1>
          <p className="mt-1 max-w-3xl text-muted-foreground">
            Members invite doctors, clinics, hospitals and friends. An invite counts only once the
            invited account is verified. Check held invites here; open a CRM prospect to offer ads
            and marketing services to new verified listings and to their referrers.
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/admin/referrals/rewards/">Rewards</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/admin/referrals/settings/">Programme settings</Link>
          </Button>
        </div>
      </div>

      {stats && (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Tile label="Members with a link" value={stats.inviters} />
          <Tile label="Shares" value={stats.shares} />
          <Tile label="Link visits" value={stats.visits} />
          <Tile label="Joined" value={stats.signedUp} />
          <Tile label="Verified" value={stats.qualified} />
          <Tile label="Needs a check" value={stats.held} warn={stats.held > 0} />
        </div>
      )}
      {stats && (
        <p className="text-sm text-muted-foreground">
          Verified so far:{' '}
          {Object.entries(stats.qualifiedByAudience)
            .map(([k, v]) => `${v} ${AUDIENCE[k] ?? k}`)
            .join(' · ') || 'none yet'}
          {stats.topReferrers.length > 0 &&
            `. Top inviters: ${stats.topReferrers
              .slice(0, 5)
              .map((t) => `${t.name ?? t.email} (${t.count})`)
              .join(', ')}`}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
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
            {value !== 'ALL' && list?.counts[value] ? ` (${list.counts[value]})` : ''}
          </button>
        ))}
        <form
          className="ml-auto flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearch(q.trim());
          }}
        >
          <TextInput
            placeholder="Name or email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-56"
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>
      <FormError message={error} />
      {list === null ? (
        !error && <Card className="h-40 animate-pulse bg-muted" />
      ) : list.rows.length === 0 ? (
        <Card className="p-8 text-center text-muted-foreground">Nothing here.</Card>
      ) : (
        <div className="space-y-3">
          {list.rows.map((r) => (
            <ReferralCard key={r.id} row={r} reasons={list.holdReasons} onDone={load} />
          ))}
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              {list.total} referral{list.total === 1 ? '' : 's'}
            </span>
            <div className="flex gap-2">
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
        </div>
      )}
    </div>
  );
}

function Tile({ label, value, warn }: { label: string; value: number; warn?: boolean }) {
  return (
    <Card className={cn('p-4', warn && 'border-amber-300 bg-amber-50')}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value.toLocaleString('en-IN')}</p>
    </Card>
  );
}

function PersonCell({ label, p }: { label: string; p: Person | null }) {
  if (!p) return <div className="text-sm text-muted-foreground">{label}: account deleted</div>;
  const l = p.listing;
  return (
    <div className="min-w-0 text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="font-medium">{p.name ?? '—'}</p>
      <p className="truncate text-muted-foreground">
        {p.email}
        {!p.emailVerified && ' (email not verified)'}
      </p>
      {l && (
        <Link
          className="text-primary hover:underline"
          href={
            l.kind === 'professional' ? professionalHref(l.slug) : institutionHref(l.type, l.slug)
          }
        >
          {splitSampleName(l.name).name}
        </Link>
      )}
      {p.prospect && (
        <Link
          className="ml-2 text-primary hover:underline"
          href={`/admin/crm/prospect/?id=${p.prospect.id}`}
        >
          CRM ({p.prospect.stage.toLowerCase().replaceAll('_', ' ')})
        </Link>
      )}
    </div>
  );
}

function ReferralCard({
  row,
  reasons,
  onDone,
}: {
  row: Row;
  reasons: Record<string, string>;
  onDone: () => void;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(action: 'QUALIFY' | 'REJECT') {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/referrals/${row.id}/decision`, {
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

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span
          className={cn(
            'rounded-full px-2.5 py-0.5 text-xs font-semibold',
            row.status === 'QUALIFIED' && 'bg-emerald-100 text-emerald-800',
            row.status === 'HELD' && 'bg-amber-100 text-amber-800',
            row.status === 'SIGNED_UP' && 'bg-slate-100 text-slate-700',
            row.status === 'REJECTED' && 'bg-rose-100 text-rose-700',
          )}
        >
          {STATUS_TEXT[row.status]}
        </span>
        {row.audience && <span className="text-muted-foreground">{AUDIENCE[row.audience]}</span>}
        {row.channel && <span className="text-muted-foreground">via {row.channel}</span>}
        <span className="ml-auto text-muted-foreground">
          Joined {formatDateString(row.createdAt)}
          {row.qualifiedAt && ` · verified ${formatDateString(row.qualifiedAt)}`}
        </span>
      </div>
      {row.holdReason && (
        <p className="mt-2 text-sm text-amber-800">{reasons[row.holdReason] ?? row.holdReason}</p>
      )}
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <PersonCell label="Invited by" p={row.referrer} />
        <PersonCell label="Invited" p={row.referred} />
      </div>
      {row.decisionNote && (
        <p className="mt-2 text-sm text-muted-foreground">
          Note{row.decidedBy && ` from ${row.decidedBy}`}: {row.decisionNote}
        </p>
      )}
      {row.status !== 'REJECTED' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <TextInput
            className="min-w-60 flex-1"
            placeholder="Note (required to reject)"
            value={note}
            maxLength={1000}
            onChange={(e) => setNote(e.target.value)}
          />
          {row.status !== 'QUALIFIED' && (
            <Button size="sm" disabled={busy} onClick={() => void decide('QUALIFY')}>
              Count it
            </Button>
          )}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void decide('REJECT')}>
            Reject
          </Button>
        </div>
      )}
      <FormError message={error} />
    </Card>
  );
}
