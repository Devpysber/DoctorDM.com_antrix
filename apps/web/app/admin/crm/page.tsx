'use client';

import { Button, Card, cn } from '@doctordm/ui';
import { Phone, RefreshCw, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FormError } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';
import { StagePill, Tile } from '@/components/sales-ui';
import { cleanName, OUTCOME_LABEL, type ProspectRow, when } from '@/lib/sales';

type Pick = ProspectRow & { why: string; opener: string | null };
type Me = {
  callsToday: number;
  connectedToday: number;
  followUpsDue: number;
  ownedOpen: number;
  conversions30: number;
  cities: { id: string; name: string }[];
  isManager: boolean;
  aiEnabled: boolean;
};

/** A salesperson's home: today's numbers, the next 5 calls and why, and follow-ups due. */
export default function MyDay() {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [next, setNext] = useState<{ picks: Pick[]; source: 'ai' | 'rules' } | null>(null);
  const [due, setDue] = useState<ProspectRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    setNext(null);
    Promise.all([
      api<Me>('/sales/me').then(setMe),
      api<{ picks: Pick[]; source: 'ai' | 'rules' }>('/sales/next-calls').then(setNext),
      api<{ rows: ProspectRow[] }>('/sales/prospects?view=due').then((r) => setDue(r.rows)),
    ]).catch((err: unknown) => {
      if (err instanceof ApiError && err.status === 401) router.replace('/login/?next=/admin/crm/');
      else setError(err instanceof ApiError ? err.message : 'Could not load your day.');
    });
  }, [router]);
  useEffect(load, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">My day</h1>
          <p className="mt-1 text-muted-foreground">
            {me
              ? me.cities.length
                ? `Your cities: ${me.cities.map((c) => c.name).join(', ')}`
                : me.isManager
                  ? 'You see every city.'
                  : 'No cities assigned yet. Ask your manager to assign your cities.'
              : ' '}
          </p>
        </div>
        <Button variant="outline" onClick={load}>
          <RefreshCw className="size-4" /> Refresh
        </Button>
      </div>
      <FormError message={error} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Tile label="Calls today" value={me?.callsToday} />
        <Tile label="Spoke to" value={me?.connectedToday} />
        <Tile label="Follow-ups due" value={me?.followUpsDue} warn={(me?.followUpsDue ?? 0) > 0} />
        <Tile label="My open prospects" value={me?.ownedOpen} />
        <Tile label="Conversions (30 days)" value={me?.conversions30} />
      </div>

      <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold">Call these next</h2>
          {next && (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
                next.source === 'ai' ? 'bg-violet-50 text-violet-800' : 'bg-muted text-secondary',
              )}
            >
              {next.source === 'ai' && <Sparkles className="size-3" />}
              {next.source === 'ai' ? 'Picked by AI' : 'Ranked by lead score'}
            </span>
          )}
        </div>
        {!next ? (
          <Card className="h-40 animate-pulse bg-muted" />
        ) : next.picks.length === 0 ? (
          <Card className="p-6 text-sm text-muted-foreground">
            Nothing to call right now. Booked follow-ups appear here when they are due.
          </Card>
        ) : (
          <ol className="space-y-3">
            {next.picks.map((p, i) => (
              <li key={p.id}>
                <Card className="flex flex-wrap items-start gap-4 p-5">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/admin/crm/prospect/?id=${p.id}`}
                        className="text-lg font-semibold hover:underline"
                      >
                        {cleanName(p.listing.name)}
                      </Link>
                      <StagePill stage={p.stage} />
                      <span className="text-xs text-muted-foreground">
                        {p.city ?? 'City unknown'} · score {p.score}
                      </span>
                    </div>
                    <p className="mt-1 text-sm">
                      <span className="font-medium">Why: </span>
                      {p.why}
                    </p>
                    {p.opener && (
                      <p className="mt-1 text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">Say: </span>“{p.opener}”
                      </p>
                    )}
                    {p.lastOutcome && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Last call: {OUTCOME_LABEL[p.lastOutcome]} {when(p.lastContactedAt)}
                      </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    {p.phone && (
                      <Button asChild variant="outline">
                        <a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`}>
                          <Phone className="size-4" /> {p.phone}
                        </a>
                      </Button>
                    )}
                    <Button asChild>
                      <Link href={`/admin/crm/prospect/?id=${p.id}`}>Open & log call</Link>
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-xl font-semibold">Follow-ups due</h2>
        {!due ? (
          <Card className="h-24 animate-pulse bg-muted" />
        ) : due.length === 0 ? (
          <Card className="p-6 text-sm text-muted-foreground">No follow-ups due. Nice work.</Card>
        ) : (
          <Card className="divide-y divide-border">
            {due.map((p) => (
              <Link
                key={p.id}
                href={`/admin/crm/prospect/?id=${p.id}`}
                className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-muted/50"
              >
                <span className="flex-1 font-medium">{cleanName(p.listing.name)}</span>
                <StagePill stage={p.stage} />
                <span className="text-sm text-muted-foreground">{p.owner?.name}</span>
                <span className="text-sm font-medium text-amber-700">
                  due {when(p.nextFollowUpAt)}
                </span>
              </Link>
            ))}
          </Card>
        )}
      </section>
    </div>
  );
}
