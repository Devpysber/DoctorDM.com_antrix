'use client';

import { Card, cn } from '@doctordm/ui';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { FormError } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';
import { institutionHref, professionalHref, splitSampleName } from '@/lib/format';

export type QueueSubject = {
  kind: 'professional' | 'institution';
  name: string;
  slug: string;
  type?: string;
};

export function SubjectLink({ s }: { s: QueueSubject }) {
  const href =
    s.kind === 'professional' ? professionalHref(s.slug) : institutionHref(s.type!, s.slug);
  return (
    <Link href={href} className="text-lg font-semibold hover:underline">
      {splitSampleName(s.name).name}
    </Link>
  );
}

/** A filtered staff queue: status chips, loading, errors and an empty state. */
export function AdminQueue<T extends { id: string }>({
  path,
  title,
  intro,
  filters,
  render,
}: {
  path: string;
  title: string;
  intro: string;
  filters: readonly (readonly [string, string])[];
  render: (row: T, reload: () => void) => ReactNode;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<string>(filters[0]![0]);
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setRows(null);
    setError(null);
    api<T[]>(`${path}?status=${status}`)
      .then(setRows)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace(`/login/?next=${encodeURIComponent(window.location.pathname)}`);
        else setError(err instanceof ApiError ? err.message : 'Could not load the queue.');
      });
  }, [path, status, router]);
  useEffect(load, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="mt-1 text-muted-foreground">{intro}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {filters.map(([value, label]) => (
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
            <div key={r.id}>{render(r, load)}</div>
          ))}
        </div>
      )}
    </div>
  );
}
