'use client';

import { Button, Card } from '@doctordm/ui';
import { useState } from 'react';
import { AdminQueue, type QueueSubject, SubjectLink } from '@/components/admin-queue';
import { FormError, TextInput } from '@/components/form';
import { ApiError, api } from '@/lib/client-api';
import { formatDateString } from '@/lib/format';

type Row = {
  id: string;
  status: 'PENDING_REVIEW' | 'DELIVERED' | 'DECLINED';
  senderName: string;
  senderEmail: string;
  senderPhone: string | null;
  message: string;
  createdAt: string;
  reviewedAt: string | null;
  declineReason: string | null;
  reviewedBy: string | null;
  subject: QueueSubject;
};

const FILTERS = [
  ['PENDING_REVIEW', 'Waiting'],
  ['DELIVERED', 'Delivered'],
  ['DECLINED', 'Declined'],
] as const;

export default function EnquiriesQueue() {
  return (
    <AdminQueue<Row>
      path="/admin/enquiries"
      title="Enquiries"
      intro="Messages sent from the enquiry form on Pro profiles. Deliver genuine enquiries; decline spam, abuse, sales pitches and anything with medical records or emergencies (reply pointing to 112 where needed)."
      filters={FILTERS}
      render={(r, reload) => <EnquiryCard row={r} onDecided={reload} />}
    />
  );
}

function EnquiryCard({ row, onDecided }: { row: Row; onDecided: () => void }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decide(action: 'DELIVER' | 'DECLINE') {
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/enquiries/${row.id}/decision`, {
        method: 'POST',
        json: { action, reason: reason || undefined },
      });
      onDecided();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the decision.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Enquiry for {row.subject.kind === 'professional' ? 'a professional' : 'an institution'}
          </p>
          <SubjectLink s={row.subject} />
        </div>
        <p className="text-sm text-muted-foreground">Received {formatDateString(row.createdAt)}</p>
      </div>
      <div className="mt-4 rounded-md border border-border bg-muted/40 p-4 text-sm">
        <p className="font-medium">
          {row.senderName} · {row.senderEmail}
          {row.senderPhone && ` · ${row.senderPhone}`}
        </p>
        <p className="mt-2 whitespace-pre-line">{row.message}</p>
      </div>
      {row.status === 'PENDING_REVIEW' ? (
        <div className="mt-4 space-y-3">
          <TextInput
            placeholder="Reason, if declining (spam, medical details, unrelated…)"
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
          />
          <FormError message={error} />
          <div className="flex gap-2">
            <Button disabled={busy} onClick={() => void decide('DELIVER')}>
              Deliver
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => void decide('DECLINE')}>
              Decline
            </Button>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          {row.status === 'DELIVERED' ? 'Delivered' : 'Declined'}
          {row.reviewedAt && ` ${formatDateString(row.reviewedAt)}`}
          {row.reviewedBy && ` by ${row.reviewedBy}`}
          {row.declineReason && `. Reason: ${row.declineReason}`}
        </p>
      )}
    </Card>
  );
}
