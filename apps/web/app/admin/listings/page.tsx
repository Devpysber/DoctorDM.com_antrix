'use client';

import { Button, Card, cn } from '@doctordm/ui';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { FormError, inputCls } from '@/components/form';
import { api, ApiError } from '@/lib/client-api';
import { formatDateString } from '@/lib/format';
import { TYPE_TEXT } from '@/lib/import-text';

type Inst = {
  id: string;
  slug: string;
  name: string;
  type: string;
  visibility: string;
  isClaimed: boolean;
  isSample: boolean;
  createdAt: string;
  branches: {
    phone: string | null;
    address: { postalCode: string; city: { name: string } } | null;
  }[];
};
type Pro = {
  id: string;
  slug: string;
  fullName: string;
  visibility: string;
  isClaimed: boolean;
  isSample: boolean;
  createdAt: string;
  category: { name: string };
  specialties: { specialty: { name: string } }[];
};
type Page<T> = { total: number; page: number; pageSize: number; rows: T[] };

function Listings() {
  const router = useRouter();
  const params = useSearchParams();
  const kind = params.get('kind') === 'professionals' ? 'professionals' : 'institutions';
  const q = params.get('q') ?? '';
  const page = Number(params.get('page') ?? '1') || 1;
  const [text, setText] = useState(q);
  const [data, setData] = useState<Page<Inst | Pro> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const go = (next: { kind?: string; q?: string; page?: number }) => {
    const p = new URLSearchParams({
      kind: next.kind ?? kind,
      q: next.q ?? q,
      page: String(next.page ?? 1),
    });
    router.push(`/admin/listings/?${p.toString()}`);
  };

  useEffect(() => {
    setData(null);
    api<Page<Inst | Pro>>(
      `/admin/listings?kind=${kind}&page=${page}${q ? `&q=${encodeURIComponent(q)}` : ''}`,
    )
      .then(setData)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace('/login/?next=/admin/listings/');
        else setError(err instanceof ApiError ? err.message : 'Could not load listings.');
      });
  }, [kind, q, page, router]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const badge = (r: { visibility: string; isClaimed: boolean; isSample: boolean }) => (
    <span className="flex flex-wrap gap-1">
      <span
        className={cn(
          'rounded-full px-2 py-0.5 text-xs font-semibold',
          r.visibility === 'PUBLIC'
            ? 'bg-emerald-50 text-emerald-700'
            : 'bg-slate-100 text-slate-700',
        )}
      >
        {r.visibility === 'PUBLIC' ? 'Public' : 'Hidden'}
      </span>
      {r.isClaimed && (
        <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">
          Claimed
        </span>
      )}
      {r.isSample && (
        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
          Sample
        </span>
      )}
    </span>
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-secondary">All listings</h1>
          <p className="mt-1 text-muted-foreground">
            Every doctor, clinic and hospital in the directory, newest first.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/imports/">Import listings</Link>
        </Button>
      </header>
      <div className="flex flex-wrap items-center gap-3">
        {(['institutions', 'professionals'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => go({ kind: k })}
            className={cn(
              'rounded-full border px-4 py-1.5 text-sm font-medium',
              kind === k ? 'border-primary bg-primary-soft text-primary' : 'border-border bg-card',
            )}
          >
            {k === 'institutions' ? 'Hospitals & clinics' : 'Doctors'}
          </button>
        ))}
        <form
          className="ml-auto flex w-full max-w-sm items-center gap-2"
          onSubmit={(e) => (e.preventDefault(), go({ q: text }))}
        >
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              className={cn(inputCls, 'mt-0 h-10 pl-9')}
              placeholder="Search by name"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>
      <FormError message={error} />
      <Card className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
            {kind === 'institutions' ? (
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">City</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Added</th>
              </tr>
            ) : (
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Specialty</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Added</th>
              </tr>
            )}
          </thead>
          <tbody className="divide-y divide-border">
            {data === null && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  Loading…
                </td>
              </tr>
            )}
            {data?.rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                  Nothing found.
                </td>
              </tr>
            )}
            {kind === 'institutions'
              ? (data?.rows as Inst[] | undefined)?.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/${r.type === 'HOSPITAL' ? 'hospital' : 'clinic'}/${r.slug}/`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {r.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{TYPE_TEXT[r.type] ?? r.type}</td>
                    <td className="px-4 py-3">
                      {r.branches[0]?.address?.city.name ?? '—'}
                      <span className="block text-xs text-muted-foreground">
                        {r.branches[0]?.address?.postalCode}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {r.branches[0]?.phone ?? '—'}
                    </td>
                    <td className="px-4 py-3">{badge(r)}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatDateString(r.createdAt)}
                    </td>
                  </tr>
                ))
              : (data?.rows as Pro[] | undefined)?.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/50">
                    <td className="px-4 py-3">
                      <Link
                        href={`/professional/${r.slug}/`}
                        className="font-semibold text-primary hover:underline"
                      >
                        {r.fullName}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{r.category.name}</td>
                    <td className="px-4 py-3">{r.specialties[0]?.specialty.name ?? '—'}</td>
                    <td className="px-4 py-3">{badge(r)}</td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {formatDateString(r.createdAt)}
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
      </Card>
      {data && (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>{data.total.toLocaleString('en-IN')} listings</span>
          <span className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => go({ page: page - 1 })}
            >
              Previous
            </Button>
            Page {page} of {pages}
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pages}
              onClick={() => go({ page: page + 1 })}
            >
              Next
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}

export default function AdminListingsPage() {
  return (
    <Suspense>
      <Listings />
    </Suspense>
  );
}
