/** Labels and helpers shared by the sales CRM pages. */

export const STAGE_LABEL: Record<string, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  INTERESTED: 'Interested',
  CONVERTED: 'Converted',
  LOST: 'Not interested',
  DO_NOT_CONTACT: 'Do not contact',
};

export const STAGE_STYLE: Record<string, string> = {
  NEW: 'bg-muted text-secondary',
  CONTACTED: 'bg-sky-50 text-sky-800',
  INTERESTED: 'bg-amber-50 text-amber-800',
  CONVERTED: 'bg-emerald-50 text-emerald-800',
  LOST: 'bg-rose-50 text-rose-800',
  DO_NOT_CONTACT: 'bg-zinc-100 text-zinc-700',
};

export const OUTCOME_LABEL: Record<string, string> = {
  CONNECTED: 'Spoke to them',
  NO_ANSWER: 'No answer',
  BUSY: 'Busy',
  SWITCHED_OFF: 'Switched off / unreachable',
  WRONG_NUMBER: 'Wrong number',
  CALL_BACK_LATER: 'Asked to call back later',
  INTERESTED: 'Interested',
  NOT_INTERESTED: 'Not interested',
};

export const ACTIVITY_LABEL: Record<string, string> = {
  CALL: 'Call',
  WHATSAPP: 'WhatsApp',
  EMAIL: 'Email',
  NOTE: 'Note',
  MEETING: 'Meeting',
  STAGE_CHANGE: 'Stage changed',
  ASSIGNED: 'Assigned',
  FOLLOW_UP: 'Follow-up',
  SYSTEM: 'System',
};

export type ProspectRow = {
  id: string;
  listing: { kind: string; name: string; slug: string; type: string; isClaimed: boolean };
  phone: string | null;
  city: string | null;
  stage: string;
  owner: { id: string; name: string } | null;
  score: number;
  reasons: string[];
  nextFollowUpAt: string | null;
  lastContactedAt: string | null;
  lastOutcome: string | null;
  contactAttempts: number;
  leads30: number;
  views30: number;
};

/** "in 3 h", "2 days ago", "today 4:30 pm" style, in the viewer's time zone. */
export function when(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const diff = d.getTime() - Date.now();
  const abs = Math.abs(diff);
  const h = Math.round(abs / 3_600_000);
  const days = Math.round(abs / 86_400_000);
  const text =
    abs < 3_600_000 ? 'within the hour' : h < 24 ? `${h} h` : `${days} day${days === 1 ? '' : 's'}`;
  if (abs < 3_600_000) return text;
  return diff > 0 ? `in ${text}` : `${text} ago`;
}

export function dateTime(iso: string | null): string {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function publicHref(l: { kind: string; slug: string; type: string }) {
  return l.kind === 'professional'
    ? `/professional/${l.slug}/`
    : `/${l.type === 'HOSPITAL' ? 'hospital' : 'clinic'}/${l.slug}/`;
}

export const cleanName = (name: string) => name.replace(/^\[SAMPLE\]\s*/, '');
