'use client';

import { Button, Card } from '@doctordm/ui';
import { useState } from 'react';
import { AdminQueue, type QueueSubject, SubjectLink } from '@/components/admin-queue';
import { Field, FormError, TextInput } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';
import { formatDateString } from '@/lib/format';

type Row = {
  id: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  plan: { code: string; name: string };
  contactPhone: string | null;
  message: string | null;
  createdAt: string;
  reviewedAt: string | null;
  decisionNote: string | null;
  requestedBy: { name: string | null; email: string };
  reviewedBy: string | null;
  subscription: { id: string; status: string; startsAt: string; endsAt: string | null } | null;
  subject: QueueSubject;
};

const FILTERS = [
  ['PENDING', 'Waiting'],
  ['APPROVED', 'Approved'],
  ['REJECTED', 'Rejected'],
] as const;

export default function UpgradeRequestsQueue() {
  return (
    <AdminQueue<Row>
      path="/admin/upgrade-requests"
      title="Pro upgrade requests"
      intro="Call the requester, agree the plan and invoice offline, then approve to switch Pro on. There is no online payment yet. Pro never changes search order or verification."
      filters={FILTERS}
      render={(r, reload) => <RequestCard row={r} onDecided={reload} />}
    />
  );
}

function RequestCard({ row, onDecided }: { row: Row; onDecided: () => void }) {
  const [note, setNote] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      onDecided();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }
  const decide = (action: 'APPROVE' | 'REJECT') =>
    run(() =>
      api(`/admin/upgrade-requests/${row.id}/decision`, {
        method: 'POST',
        json: { action, note: note || undefined, endsAt: endsAt || undefined },
      }),
    );
  const cancel = () =>
    run(() =>
      api(`/admin/subscriptions/${row.subscription!.id}/cancel`, {
        method: 'POST',
        json: { note: note || undefined },
      }),
    );

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {row.plan.name} for{' '}
            {row.subject.kind === 'professional' ? 'a professional' : 'an institution'}
          </p>
          <SubjectLink s={row.subject} />
        </div>
        <p className="text-sm text-muted-foreground">Requested {formatDateString(row.createdAt)}</p>
      </div>
      <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
        <dt className="text-muted-foreground">Requested by</dt>
        <dd>
          {row.requestedBy.name ?? '—'} · {row.requestedBy.email}
        </dd>
        <dt className="text-muted-foreground">Phone</dt>
        <dd>{row.contactPhone ?? 'Not given'}</dd>
        {row.message && (
          <>
            <dt className="text-muted-foreground">Message</dt>
            <dd className="whitespace-pre-line">{row.message}</dd>
          </>
        )}
      </dl>
      {row.status === 'PENDING' ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_200px]">
          <Field label="Note (required to reject)">
            <TextInput value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <Field label="Ends on (optional)">
            <TextInput type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
          </Field>
          <div className="sm:col-span-2">
            <FormError message={error} />
            <div className="mt-1 flex gap-2">
              <Button disabled={busy} onClick={() => void decide('APPROVE')}>
                Approve and switch Pro on
              </Button>
              <Button variant="outline" disabled={busy} onClick={() => void decide('REJECT')}>
                Reject
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-2 text-sm text-muted-foreground">
          <p>
            {row.status === 'APPROVED' ? 'Approved' : 'Rejected'}
            {row.reviewedAt && ` ${formatDateString(row.reviewedAt)}`}
            {row.reviewedBy && ` by ${row.reviewedBy}`}
            {row.decisionNote && `. Note: ${row.decisionNote}`}
          </p>
          {row.subscription && (
            <div className="flex flex-wrap items-center gap-3">
              <p>
                Subscription {row.subscription.status.toLowerCase()}
                {row.subscription.endsAt && `, ends ${formatDateString(row.subscription.endsAt)}`}
              </p>
              {row.subscription.status === 'ACTIVE' && (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void cancel()}>
                  End subscription now
                </Button>
              )}
            </div>
          )}
          <FormError message={error} />
        </div>
      )}
    </Card>
  );
}
