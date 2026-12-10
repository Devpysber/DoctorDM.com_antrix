'use client';

import { Button, Card, cn } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { FormError, Select, TextInput } from '@/components/form';
import { StagePill } from '@/components/sales-ui';
import { ApiError, api } from '@/lib/client-api';
import { cleanName, OUTCOME_LABEL, type ProspectRow, STAGE_LABEL, when } from '@/lib/sales';

type City = { id: string; name: string; state: string; prospects: number };
type Page = { total: number; page: number; pageSize: number; rows: ProspectRow[] };

const VIEWS = [
  ['all', 'Everyone in my cities'],
  ['open', 'Not owned yet'],
  ['mine', 'Mine'],
  ['due', 'Follow-ups due'],
  ['never_called', 'Never called'],
] as const;

/** Every prospect the salesperson can work, best score first, with filters. */
export default function Prospects() {
  const router = useRouter();
  const [view, setView] = useState<string>('all');
  const [stage, setStage] = useState('');
  const [cityId, setCityId] = useState('');
  const [kind, setKind] = useState('');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api<City[]>('/sales/cities')
      .then(setCities)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setData(null);
    setError(null);
    const params = new URLSearchParams({ view, page: String(page) });
    if (stage) params.set('stage', stage);
    if (cityId) params.set('cityId', cityId);
    if (kind) params.set('kind', kind);
    if (search) params.set('q', search);
    api<Page>(`/sales/prospects?${params}`)
      .then(setData)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace('/login/?next=/admin/crm/prospects/');
        else setError(err instanceof ApiError ? err.message : 'Could not load prospects.');
      });
  }, [view, stage, cityId, kind, search, page, router]);

  const reset =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      fn(v);
      setPage(1);
    };
  function submit(e: FormEvent) {
    e.preventDefault();
    setSearch(q.trim());
    setPage(1);
  }
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold">Prospects</h1>
        <p className="mt-1 text-muted-foreground">
          Every hospital, clinic and doctor listed on DoctorDM, ranked by how likely a call is to
          convert. Internal only: this never changes how listings appear in search.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {VIEWS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => reset(setView)(value)}
            className={cn(
              'rounded-full border px-3 py-1 text-sm font-medium',
              view === value
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card hover:bg-muted',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-[1fr_180px_180px_160px_auto]">
        <TextInput
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name"
          aria-label="Search by name"
          className="mt-0"
        />
        <Select
          aria-label="City"
          value={cityId}
          onChange={(e) => reset(setCityId)(e.target.value)}
          className="mt-0"
        >
          <option value="">All my cities</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.prospects})
            </option>
          ))}
        </Select>
        <Select
          aria-label="Stage"
          value={stage}
          onChange={(e) => reset(setStage)(e.target.value)}
          className="mt-0"
        >
          <option value="">Any stage</option>
          {Object.entries(STAGE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Type"
          value={kind}
          onChange={(e) => reset(setKind)(e.target.value)}
          className="mt-0"
        >
          <option value="">Hospitals, clinics, doctors</option>
          <option value="institution">Hospitals & clinics</option>
          <option value="professional">Doctors</option>
        </Select>
        <Button type="submit">Search</Button>
      </form>
      <FormError message={error} />

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-border bg-muted/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Score</th>
              <th className="px-4 py-3">Listing</th>
              <th className="px-4 py-3">Stage</th>
              <th className="px-4 py-3 text-right">Enquiries 30d</th>
              <th className="px-4 py-3 text-right">Views 30d</th>
              <th className="px-4 py-3">Last contact</th>
              <th className="px-4 py-3">Follow-up</th>
              <th className="px-4 py-3">Owner</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {!data ? (
              <tr>
                <td colSpan={8} className="h-32 animate-pulse bg-muted/40" />
              </tr>
            ) : data.rows.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                  No prospects match.
                </td>
              </tr>
            ) : (
              data.rows.map((p) => (
                <tr key={p.id} className="hover:bg-muted/40">
                  <td className="px-4 py-3">
                    <span
                      title={p.reasons.join('\n')}
                      className="inline-flex min-w-10 justify-center rounded-md bg-primary-soft px-2 py-1 font-semibold tabular-nums text-primary"
                    >
                      {p.score}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/crm/prospect/?id=${p.id}`}
                      className="font-medium hover:underline"
                    >
                      {cleanName(p.listing.name)}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {p.city ?? 'City unknown'}
                      {p.listing.isClaimed ? ' · claimed' : ' · unclaimed'}
                      {p.reasons[0] ? ` · ${p.reasons[0]}` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <StagePill stage={p.stage} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{p.leads30}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{p.views30}</td>
                  <td className="px-4 py-3 text-xs">
                    {p.lastContactedAt ? (
                      <>
                        {when(p.lastContactedAt)}
                        {p.lastOutcome && (
                          <span className="block text-muted-foreground">
                            {OUTCOME_LABEL[p.lastOutcome]}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">Never</span>
                    )}
                  </td>
                  <td
                    className={cn(
                      'px-4 py-3 text-xs',
                      p.nextFollowUpAt &&
                        new Date(p.nextFollowUpAt) < new Date() &&
                        'font-semibold text-amber-700',
                    )}
                  >
                    {p.nextFollowUpAt ? when(p.nextFollowUpAt) : ''}
                  </td>
                  <td className="px-4 py-3 text-xs">{p.owner?.name ?? '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </Card>
      {data && data.total > data.pageSize && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            {data.total.toLocaleString('en-IN')} prospects · page {page} of {pages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
