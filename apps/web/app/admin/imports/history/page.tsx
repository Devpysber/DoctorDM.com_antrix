'use client';

import { Button, Card, cn } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { FormError } from '@/components/form';
import { api, ApiError } from '@/lib/client-api';
import { BATCH_STATUS_TEXT, OUTCOME_TEXT, Pill, SKIP_TEXT, TYPE_TEXT } from '@/lib/import-text';

type Batch = {
  id: string;
  fileName: string;
  channel: 'CLI' | 'ADMIN_UPLOAD' | 'GOOGLE_SHEET';
  status: string;
  active: boolean;
  rowCount: number;
  processedRows: number;
  outcomes: Record<string, number> | null;
  created: { doctors?: number; byType: Record<string, number> } | null;
  options: { publish?: boolean; updateExisting?: boolean; excludedCities?: string[] } | null;
  sourceNote: string | null;
  dataSource: string;
  importedBy: string | null;
  startedAt: string;
  finishedAt: string | null;
  error: string | null;
};
type Row = {
  rowNumber: number;
  outcome: string;
  skipReason: string | null;
  normalized: {
    name?: string;
    fullName?: string;
    type?: string;
    cityName?: string;
    notes?: string[];
  } | null;
  previous: Record<string, unknown> | null;
  institution: { name: string; slug: string; type: string } | null;
  professional: { fullName: string; slug: string } | null;
};

const CHANNEL = { CLI: 'Command line', ADMIN_UPLOAD: 'File upload', GOOGLE_SHEET: 'Google Sheet' };
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

function Detail({ id }: { id: string }) {
  const [outcome, setOutcome] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; rows: Row[]; pageSize: number } | null>(null);
  useEffect(() => {
    setData(null);
    api<{ total: number; rows: Row[]; pageSize: number }>(
      `/admin/imports/${id}/rows?page=${page}${outcome ? `&outcome=${outcome}` : ''}`,
    )
      .then(setData)
      .catch(() => setData({ total: 0, rows: [], pageSize: 100 }));
  }, [id, outcome, page]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <Card className="p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {['', ...Object.keys(OUTCOME_TEXT)].map((o) => (
          <button
            key={o || 'all'}
            type="button"
            onClick={() => (setOutcome(o), setPage(1))}
            className={cn(
              'rounded-full border px-3 py-1 text-sm',
              outcome === o
                ? 'border-primary bg-primary-soft text-primary'
                : 'border-border bg-card',
            )}
          >
            {o ? OUTCOME_TEXT[o]!.label : 'All rows'}
          </button>
        ))}
        <span className="ml-auto text-sm text-muted-foreground">{data?.total ?? '…'} rows</span>
      </div>
      <div className="max-h-[560px] overflow-auto rounded-lg border border-border">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Row</th>
              <th className="px-3 py-2">Listing</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">City</th>
              <th className="px-3 py-2">Result</th>
              <th className="px-3 py-2">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data?.rows.map((r) => {
              const link = r.professional
                ? { href: `/professional/${r.professional.slug}/`, name: r.professional.fullName }
                : r.institution
                  ? {
                      href: `/${r.institution.type === 'HOSPITAL' ? 'hospital' : 'clinic'}/${r.institution.slug}/`,
                      name: r.institution.name,
                    }
                  : null;
              const type = r.professional ? 'DOCTOR' : r.normalized?.type;
              return (
                <tr key={r.rowNumber} className="align-top">
                  <td className="px-3 py-2 font-mono text-xs text-muted-foreground">
                    {r.rowNumber}
                  </td>
                  <td className="px-3 py-2">
                    {link ? (
                      <Link href={link.href} className="font-medium text-primary hover:underline">
                        {link.name}
                      </Link>
                    ) : (
                      (r.normalized?.fullName ?? r.normalized?.name ?? '—')
                    )}
                  </td>
                  <td className="px-3 py-2">{type ? (TYPE_TEXT[type] ?? type) : '—'}</td>
                  <td className="px-3 py-2">{r.normalized?.cityName ?? '—'}</td>
                  <td className="px-3 py-2">
                    <Pill text={OUTCOME_TEXT[r.outcome]} />
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {r.skipReason && (SKIP_TEXT[r.skipReason] ?? r.skipReason)}
                    {r.previous && (
                      <span className="block">
                        Before:{' '}
                        {Object.entries(r.previous)
                          .map(([k, v]) => `${k} ${JSON.stringify(v)}`)
                          .join(', ')}
                      </span>
                    )}
                    {r.normalized?.notes?.length ? (
                      <span className="block text-amber-700">{r.normalized.notes.join('; ')}</span>
                    ) : null}
                  </td>
                </tr>
              );
            })}
            {data?.rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">
                  No rows here.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-3 flex items-center justify-end gap-2 text-sm">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <span>
            Page {page} of {pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </Card>
  );
}

function History() {
  const router = useRouter();
  const open = useSearchParams().get('id');
  const [rows, setRows] = useState<Batch[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Batch[]>('/admin/imports')
      .then(setRows)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace('/login/?next=/admin/imports/history/');
        else setError(err instanceof ApiError ? err.message : 'Could not load import history.');
      });
  }, [router]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-secondary">Import history</h1>
          <p className="mt-1 text-muted-foreground">
            Every import, who ran it and what happened to each row. Open one to see row by row.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/imports/">Import listings</Link>
        </Button>
      </header>
      <FormError message={error} />
      {!error && (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-4 py-3">File</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">Rows</th>
                <th className="px-4 py-3">New</th>
                <th className="px-4 py-3">Updated / matched</th>
                <th className="px-4 py-3">Skipped</th>
                <th className="px-4 py-3">By</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows === null && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    Loading…
                  </td>
                </tr>
              )}
              {rows?.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-muted-foreground">
                    No imports yet.
                  </td>
                </tr>
              )}
              {rows?.map((b) => {
                const o = b.outcomes ?? {};
                const isOpen = open === b.id;
                return (
                  <tr
                    key={b.id}
                    className={cn('align-top hover:bg-muted/50', isOpen && 'bg-primary-soft/60')}
                  >
                    <td className="px-4 py-3">
                      {b.status === 'DRAFT' || (b.status === 'RUNNING' && b.channel !== 'CLI') ? (
                        <Link
                          href={`/admin/imports/?id=${b.id}`}
                          className="font-semibold text-primary hover:underline"
                        >
                          {b.fileName}
                        </Link>
                      ) : (
                        <Link
                          href={
                            isOpen
                              ? '/admin/imports/history/'
                              : `/admin/imports/history/?id=${b.id}`
                          }
                          className="font-semibold text-primary hover:underline"
                        >
                          {b.fileName}
                        </Link>
                      )}
                      <span className="block text-xs text-muted-foreground">
                        {when(b.startedAt)}
                      </span>
                      {b.sourceNote && (
                        <span className="block text-xs text-muted-foreground">
                          “{b.sourceNote}”
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {CHANNEL[b.channel]}
                      <span className="block text-muted-foreground">
                        {b.options?.updateExisting ? 'Updates existing' : 'Adds only'}
                        {b.options?.publish === false ? ' · hidden' : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {b.status === 'RUNNING'
                        ? `${b.processedRows} / ${b.rowCount}`
                        : b.rowCount.toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 font-semibold text-emerald-700">
                      {o.CREATED ?? 0}
                      {b.created?.doctors ? (
                        <span className="block text-xs font-normal text-muted-foreground">
                          {b.created.doctors} {b.created.doctors === 1 ? 'doctor' : 'doctors'}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      {o.UPDATED_EXISTING ?? 0} /{' '}
                      {(o.MATCHED_EXISTING ?? 0) + (o.DUPLICATE_IN_BATCH ?? 0)}
                    </td>
                    <td className="px-4 py-3">{(o.SKIPPED ?? 0) + (o.ERROR ?? 0)}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {b.importedBy ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <Pill text={BATCH_STATUS_TEXT[b.status]} />
                      {b.error && (
                        <span className="mt-1 block text-xs text-red-700">{b.error}</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
      {open && <Detail id={open} />}
    </div>
  );
}

export default function ImportHistoryPage() {
  return (
    <Suspense>
      <History />
    </Suspense>
  );
}
