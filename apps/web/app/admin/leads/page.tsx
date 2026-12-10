'use client';

import { Button, Card } from '@doctordm/ui';
import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { AdminQueue, type QueueSubject, SubjectLink } from '@/components/admin-queue';
import { FormError } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';
import { formatDateString, splitSampleName } from '@/lib/format';

type Row = {
  id: string;
  status: 'NEW' | 'SPAM';
  patientName: string;
  patientPhone: string;
  need: string | null;
  phoneVerified: boolean;
  createdAt: string;
  markedAt: string | null;
  markedBy: string | null;
  isClaimed: boolean;
  listingLeadCount: number;
  subject: QueueSubject;
};

const FILTERS = [
  ['unclaimed', 'Unclaimed listings'],
  ['claimed', 'Claimed listings'],
  ['all', 'All'],
  ['spam', 'Spam'],
] as const;

export default function LeadsQueue() {
  return (
    <AdminQueue<Row>
      path="/admin/leads"
      title="Callback leads"
      intro="Patients who pressed “Book / Get callback”. Until an SMS provider is set up, numbers are not verified: call to confirm, and mark fakes as spam. Leads on unclaimed listings stay with DoctorDM: call the patient to help them book, and use the count to invite the listing to claim. Claimed listings see their leads in their dashboard. Mark spam to hide a lead everywhere."
      filters={FILTERS}
      render={(r, reload) => <LeadCard row={r} onChanged={reload} />}
    />
  );
}

/** The ready-to-send invitation for an unclaimed listing, quoting its lead count. */
function outreachMessage(row: Row) {
  const { name } = splitSampleName(row.subject.name);
  const n = row.listingLeadCount;
  const claim =
    row.subject.kind === 'professional'
      ? `/claim-profile/${row.subject.slug}/`
      : `/claim-profile/clinic/${row.subject.slug}/`;
  return `Hello ${name}, ${n} patient${n === 1 ? '' : 's'} asked for a callback from you on DoctorDM. Claim your free profile to see ${n === 1 ? 'their name and number' : 'their names and numbers'} and reply to them: ${window.location.origin}${claim}`;
}

function LeadCard({ row, onChanged }: { row: Row; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function spam() {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/leads/${row.id}/spam`, { method: 'POST' });
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not mark as spam.');
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    await navigator.clipboard.writeText(outreachMessage(row));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {row.isClaimed ? 'Claimed listing' : 'Unclaimed listing'} · {row.listingLeadCount} lead
            {row.listingLeadCount === 1 ? '' : 's'}
          </p>
          <SubjectLink s={row.subject} />
        </div>
        <p className="text-sm text-muted-foreground">Received {formatDateString(row.createdAt)}</p>
      </div>
      <div className="mt-4 rounded-md border border-border bg-muted/40 p-4 text-sm">
        <p className="font-medium">
          {row.patientName} ·{' '}
          <a href={`tel:${row.patientPhone}`} className="text-primary hover:underline">
            {row.patientPhone}
          </a>{' '}
          {row.phoneVerified ? (
            <span className="text-xs font-normal text-emerald-700">(verified by SMS)</span>
          ) : (
            <span className="text-xs font-normal text-amber-700">
              (not verified: call to confirm)
            </span>
          )}
        </p>
        {row.need && <p className="mt-2 whitespace-pre-line">{row.need}</p>}
      </div>
      {row.status === 'SPAM' ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Marked as spam
          {row.markedAt && ` ${formatDateString(row.markedAt)}`}
          {row.markedBy && ` by ${row.markedBy}`}
        </p>
      ) : (
        <div className="mt-4 space-y-3">
          <FormError message={error} />
          <div className="flex flex-wrap gap-2">
            {!row.isClaimed && (
              <Button onClick={() => void copy()}>
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
                {copied ? 'Copied' : 'Copy claim invitation'}
              </Button>
            )}
            <Button variant="outline" disabled={busy} onClick={() => void spam()}>
              Mark as spam
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
