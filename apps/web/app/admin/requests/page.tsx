'use client';

import type { RequestType } from '@doctordm/validation';
import { Button, Card } from '@doctordm/ui';
import { useState } from 'react';
import { AdminQueue, type QueueSubject, SubjectLink } from '@/components/admin-queue';
import { FormError, inputCls } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';
import { formatDateString } from '@/lib/format';
import { REQUEST_LABELS } from '@/lib/request-types';

type Row = {
  id: string;
  reference: string | null;
  type: RequestType;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  name: string | null;
  email: string;
  phone: string | null;
  signedIn: boolean;
  details: string | null;
  createdAt: string;
  dueAt: string;
  resolvedAt: string | null;
  outcomeNote: string | null;
  handledBy: string | null;
  subject: QueueSubject | null;
  listingHidden: boolean;
};

const FILTERS = [
  ['PENDING', 'Waiting'],
  ['APPROVED', 'Done'],
  ['REJECTED', 'Declined'],
] as const;

export default function RequestsQueue() {
  return (
    <AdminQueue<Row>
      path="/admin/requests"
      title="Reports and privacy requests"
      intro="Sent from the public report form, most urgent first. Check who is asking before you share, change or delete anything. Make the change first, then send your answer here: it is emailed to the person."
      filters={FILTERS}
      render={(r, reload) => <RequestCard row={r} onDecided={reload} />}
    />
  );
}

function RequestCard({ row, onDecided }: { row: Row; onDecided: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const overdue = row.status === 'PENDING' && new Date(row.dueAt) < new Date();

  async function decide(action: 'DONE' | 'DECLINE') {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/requests/${row.id}/decision`, { method: 'POST', json: { action, note } });
      onDecided();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the answer.');
    } finally {
      setBusy(false);
    }
  }

  async function setHidden(hidden: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/requests/${row.id}/listing-visibility`, {
        method: 'POST',
        json: { hidden },
      });
      onDecided();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not change the listing.');
      setBusy(false);
    }
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {REQUEST_LABELS[row.type]}
            {row.reference && ` · ${row.reference}`}
          </p>
          {row.subject && <SubjectLink s={row.subject} />}
          {row.subject && (
            <p className="mt-1 text-sm text-muted-foreground">
              {row.listingHidden ? 'Hidden from the site. ' : 'Public. '}
              <button
                type="button"
                className="font-medium text-primary hover:underline disabled:opacity-50"
                disabled={busy}
                onClick={() => void setHidden(!row.listingHidden)}
              >
                {row.listingHidden ? 'Show the listing again' : 'Hide the listing'}
              </button>
            </p>
          )}
        </div>
        <p
          className={
            overdue ? 'text-sm font-semibold text-red-700' : 'text-sm text-muted-foreground'
          }
        >
          {row.status === 'PENDING'
            ? `${overdue ? 'Overdue: was due' : 'Answer by'} ${new Date(row.dueAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}`
            : `Received ${formatDateString(row.createdAt)}`}
        </p>
      </div>
      <div className="mt-4 rounded-md border border-border bg-muted/40 p-4 text-sm">
        <p className="font-medium">
          {[row.name, row.email, row.phone].filter(Boolean).join(' · ')}{' '}
          <span className="text-xs font-normal text-muted-foreground">
            {row.signedIn ? '(signed in with this email)' : '(identity not checked)'}
          </span>
        </p>
        {row.details && <p className="mt-2 whitespace-pre-line">{row.details}</p>}
      </div>
      {row.status === 'PENDING' ? (
        <div className="mt-4 space-y-3">
          <textarea
            aria-label="Answer to send"
            className={`${inputCls} h-24 py-2`}
            placeholder="Your answer, emailed to the person"
            value={note}
            maxLength={1000}
            onChange={(e) => setNote(e.target.value)}
          />
          <FormError message={error} />
          <div className="flex gap-2">
            <Button disabled={busy || note.trim().length < 3} onClick={() => void decide('DONE')}>
              Done, send answer
            </Button>
            <Button
              variant="outline"
              disabled={busy || note.trim().length < 3}
              onClick={() => void decide('DECLINE')}
            >
              Decline, send answer
            </Button>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          {row.status === 'APPROVED' ? 'Done' : 'Declined'}
          {row.resolvedAt && ` ${formatDateString(row.resolvedAt)}`}
          {row.handledBy && ` by ${row.handledBy}`}
          {row.outcomeNote && `. Answer: ${row.outcomeNote}`}
        </p>
      )}
    </Card>
  );
}
