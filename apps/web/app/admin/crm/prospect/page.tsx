'use client';

import { Button, Card, cn } from '@doctordm/ui';
import { Copy, ExternalLink, Mail, MessageCircle, Phone, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, Suspense, useCallback, useEffect, useState } from 'react';
import { Field, FormError, Select, inputCls } from '@/components/form';
import { StagePill, Tile } from '@/components/sales-ui';
import { ApiError, api, fieldErrors } from '@/lib/client-api';
import {
  ACTIVITY_LABEL,
  cleanName,
  dateTime,
  OUTCOME_LABEL,
  publicHref,
  STAGE_LABEL,
  when,
} from '@/lib/sales';

type Detail = {
  id: string;
  listing: {
    kind: string;
    name: string;
    slug: string;
    type: string;
    isClaimed: boolean;
    website: string | null;
    contacts: {
      label: string;
      phone: string | null;
      email: string | null;
      address: string | null;
    }[];
  };
  city: string | null;
  stage: string;
  owner: { id: string; name: string } | null;
  score: number;
  reasons: string[];
  nextFollowUpAt: string | null;
  lastContactedAt: string | null;
  lastOutcome: string | null;
  contactAttempts: number;
  convertedAt: string | null;
  conversionType: string | null;
  emailOptOut: boolean;
  results: {
    views30: number;
    views90: number;
    viewsAll: number;
    whatsappClicks30: number;
    whatsappClicksAll: number;
    leads30: number;
    leads90: number;
    leadsAll: number;
    whatsappLeadsAll: number;
    callbackLeadsAll: number;
    lastLeadAt: string | null;
  };
  enrollments: {
    sequence: string;
    step: number;
    status: string;
    nextRunAt: string;
    stopReason: string | null;
  }[];
  activities: {
    id: string;
    type: string;
    outcome: string | null;
    note: string | null;
    meta: Record<string, unknown> | null;
    createdAt: string;
    by: string;
  }[];
};
type Member = { id: string; name: string };

export default function ProspectPage() {
  return (
    <Suspense fallback={<Card className="h-64 animate-pulse bg-muted" />}>
      <Prospect />
    </Suspense>
  );
}

function Prospect() {
  const id = useSearchParams().get('id') ?? '';
  const router = useRouter();
  const [p, setP] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [team, setTeam] = useState<Member[] | null>(null);

  const load = useCallback(() => {
    api<Detail>(`/sales/prospects/${id}`)
      .then(setP)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace(`/login/?next=${encodeURIComponent(`/admin/crm/prospect/?id=${id}`)}`);
        else setError(err instanceof ApiError ? err.message : 'Could not load this prospect.');
      });
  }, [id, router]);
  useEffect(load, [load]);
  useEffect(() => {
    void api<{ isManager: boolean }>('/sales/me').then((me) => {
      if (me.isManager) void api<Member[]>('/sales/team').then(setTeam);
    });
  }, []);

  if (error) return <FormError message={error} />;
  if (!p) return <Card className="h-64 animate-pulse bg-muted" />;
  const r = p.results;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/crm/prospects/" className="text-sm text-primary hover:underline">
          ← Prospects
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-3xl font-bold">{cleanName(p.listing.name)}</h1>
          <StagePill stage={p.stage} />
          <a
            href={publicHref(p.listing)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
          >
            Public profile <ExternalLink className="size-3.5" />
          </a>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {p.listing.kind === 'professional'
            ? 'Doctor'
            : p.listing.type.replace(/_/g, ' ').toLowerCase()}
          {' · '}
          {p.city ?? 'City unknown'} · {p.listing.isClaimed ? 'Claimed' : 'Unclaimed'} · Owner:{' '}
          {p.owner?.name ?? 'nobody yet'}
          {p.convertedAt &&
            ` · Converted ${dateTime(p.convertedAt)} (${p.conversionType === 'CLAIMED' ? 'claimed profile' : p.conversionType === 'PRO' ? 'Pro plan' : 'by sales'})`}
        </p>
      </div>

      <Card className="flex flex-wrap items-center gap-4 p-4">
        <span className="rounded-md bg-primary-soft px-3 py-1.5 text-xl font-bold tabular-nums text-primary">
          {p.score}
        </span>
        <div className="text-sm">
          <p className="font-medium">Why this score</p>
          <p className="text-muted-foreground">{p.reasons.join(' · ') || 'Not scored yet'}</p>
        </div>
      </Card>

      <section>
        <h2 className="mb-2 text-lg font-semibold">What DoctorDM achieved for this listing</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile
            label="Profile views (30 days)"
            value={r.views30}
            hint={`${r.views90} in 90 days · ${r.viewsAll} all time`}
          />
          <Tile
            label="WhatsApp clicks (30 days)"
            value={r.whatsappClicks30}
            hint={`${r.whatsappClicksAll} all time`}
          />
          <Tile
            label="Patient enquiries (30 days)"
            value={r.leads30}
            hint={`${r.leads90} in 90 days`}
          />
          <Tile
            label="Patient enquiries (all time)"
            value={r.leadsAll}
            hint={`${r.whatsappLeadsAll} WhatsApp · ${r.callbackLeadsAll} callback${r.lastLeadAt ? ` · last ${when(r.lastLeadAt)}` : ''}`}
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <LogForm p={p} onSaved={setP} />
          <Pitch id={p.id} />
          <Timeline p={p} />
        </div>
        <aside className="space-y-4">
          <Card className="space-y-3 p-5 text-sm">
            <h2 className="font-semibold">Contact</h2>
            {p.listing.contacts.length === 0 && (
              <p className="text-muted-foreground">No phone or email on the listing.</p>
            )}
            {p.listing.contacts.map((c, i) => (
              <div key={i} className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {c.label}
                </p>
                {c.phone && (
                  <a
                    href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}
                    className="flex items-center gap-2 font-medium text-primary hover:underline"
                  >
                    <Phone className="size-4" /> {c.phone}
                  </a>
                )}
                {c.email && (
                  <a
                    href={`mailto:${c.email}`}
                    className="flex items-center gap-2 text-primary hover:underline"
                  >
                    <Mail className="size-4" /> {c.email}
                  </a>
                )}
                {c.address && <p className="text-muted-foreground">{c.address}</p>}
              </div>
            ))}
            {p.listing.website && (
              <a
                href={p.listing.website}
                target="_blank"
                rel="noreferrer"
                className="block text-primary hover:underline"
              >
                {p.listing.website}
              </a>
            )}
          </Card>
          {team && <Assign p={p} team={team} onSaved={setP} />}
          <Card className="space-y-2 p-5 text-sm">
            <h2 className="font-semibold">Automated emails</h2>
            {p.emailOptOut && <p className="text-rose-700">Unsubscribed from DoctorDM emails.</p>}
            {p.enrollments.length === 0 ? (
              <p className="text-muted-foreground">Not in any email sequence.</p>
            ) : (
              p.enrollments.map((e) => (
                <p key={e.sequence}>
                  {e.sequence === 'CLAIM_INVITE' ? 'Claim invitation' : 'Monthly results'}: step{' '}
                  {e.step},{' '}
                  {e.status === 'ACTIVE'
                    ? `next ${when(e.nextRunAt)}`
                    : (e.stopReason ?? e.status.toLowerCase())}
                </p>
              ))
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}

const QUICK = [
  ['In 2 hours', 2],
  ['Tomorrow', 24],
  ['In 3 days', 72],
  ['Next week', 168],
] as const;

/** datetime-local value in the viewer's time zone. */
const localInput = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function LogForm({ p, onSaved }: { p: Detail; onSaved: (d: Detail) => void }) {
  const [type, setType] = useState('CALL');
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [stage, setStage] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [clearFollowUp, setClearFollowUp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const d = await api<Detail>(`/sales/prospects/${p.id}/activities`, {
        method: 'POST',
        json: {
          type,
          ...(type === 'CALL' && outcome ? { outcome } : {}),
          ...(note.trim() ? { note } : {}),
          ...(stage ? { stage } : {}),
          ...(followUp
            ? { nextFollowUpAt: new Date(followUp).toISOString() }
            : clearFollowUp
              ? { nextFollowUpAt: null }
              : {}),
        },
      });
      onSaved(d);
      setOutcome('');
      setNote('');
      setStage('');
      setFollowUp('');
      setClearFollowUp(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setFields(fieldErrors(err));
      setError(err instanceof ApiError ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">Log what happened</h2>
      <form onSubmit={submit} className="mt-4 space-y-4">
        <div className="flex flex-wrap gap-2">
          {['CALL', 'WHATSAPP', 'EMAIL', 'MEETING', 'NOTE'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setType(t)}
              className={cn(
                'rounded-full border px-3 py-1 text-sm font-medium',
                type === t
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border hover:bg-muted',
              )}
            >
              {ACTIVITY_LABEL[t]}
            </button>
          ))}
        </div>
        {type === 'CALL' && (
          <Field label="How did the call go?" error={fields.outcome}>
            <Select value={outcome} onChange={(e) => setOutcome(e.target.value)} required>
              <option value="">Choose…</option>
              {Object.entries(OUTCOME_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label={type === 'NOTE' ? 'Note' : 'Notes (optional)'} error={fields.note}>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Who you spoke to, what they said, what you promised"
            className={cn(inputCls, 'h-auto py-2')}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Stage"
            hint={`Now: ${STAGE_LABEL[p.stage]}. Leave as is to update it automatically.`}
          >
            <Select value={stage} onChange={(e) => setStage(e.target.value)}>
              <option value="">Keep / automatic</option>
              {Object.entries(STAGE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Next follow-up"
            hint={p.nextFollowUpAt ? `Booked: ${dateTime(p.nextFollowUpAt)}` : 'None booked'}
          >
            <input
              type="datetime-local"
              value={followUp}
              min={localInput(new Date())}
              onChange={(e) => {
                setFollowUp(e.target.value);
                setClearFollowUp(false);
              }}
              className={inputCls}
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          {QUICK.map(([label, hours]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setFollowUp(localInput(new Date(Date.now() + hours * 3_600_000)));
                setClearFollowUp(false);
              }}
              className="rounded-full border border-border px-2.5 py-1 hover:bg-muted"
            >
              {label}
            </button>
          ))}
          {p.nextFollowUpAt && (
            <button
              type="button"
              onClick={() => {
                setFollowUp('');
                setClearFollowUp(true);
              }}
              className={cn(
                'rounded-full border px-2.5 py-1',
                clearFollowUp
                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                  : 'border-border hover:bg-muted',
              )}
            >
              No follow-up
            </button>
          )}
        </div>
        <FormError message={error} />
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </Button>
          {saved && <span className="text-sm text-emerald-700">Saved</span>}
        </div>
      </form>
    </Card>
  );
}

function Pitch({ id }: { id: string }) {
  const [text, setText] = useState<string | null>(null);
  const [ai, setAi] = useState(false);
  const [waBase, setWaBase] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function draft() {
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ text: string; ai: boolean; whatsappUrl: string | null }>(
        `/sales/prospects/${id}/pitch`,
      );
      setText(r.text);
      setAi(r.ai);
      setWaBase(r.whatsappUrl?.split('?')[0] ?? null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not draft a message.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">WhatsApp message to the listing</h2>
        <Button variant="outline" onClick={() => void draft()} disabled={busy}>
          <Sparkles className="size-4" /> {text ? 'Draft again' : 'Draft message'}
        </Button>
      </div>
      <FormError message={error} />
      {text !== null && (
        <div className="mt-4 space-y-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            className={cn(inputCls, 'h-auto py-2')}
          />
          <p className="text-xs text-muted-foreground">
            {ai
              ? 'Written with AI from the numbers above. Check it before sending.'
              : 'Template with the numbers above.'}{' '}
            Edit freely. After sending, log it as a WhatsApp activity.
          </p>
          <div className="flex flex-wrap gap-2">
            {waBase && (
              <Button asChild className="bg-[#128c4a] hover:bg-[#0f7a40]">
                <a
                  href={`${waBase}?text=${encodeURIComponent(text)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle className="size-4" /> Open in WhatsApp
                </a>
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(text);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              <Copy className="size-4" /> {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          {!waBase && (
            <p className="text-xs text-amber-700">
              The listing has no mobile number for WhatsApp. Copy the message instead.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function Assign({ p, team, onSaved }: { p: Detail; team: Member[]; onSaved: (d: Detail) => void }) {
  const [error, setError] = useState<string | null>(null);
  async function change(ownerId: string) {
    setError(null);
    try {
      onSaved(
        await api<Detail>(`/sales/prospects/${p.id}/assign`, {
          method: 'POST',
          json: { ownerId: ownerId || null },
        }),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not assign.');
    }
  }
  return (
    <Card className="space-y-2 p-5 text-sm">
      <h2 className="font-semibold">Owner</h2>
      <Select
        value={p.owner?.id ?? ''}
        onChange={(e) => void change(e.target.value)}
        className="mt-0"
      >
        <option value="">Nobody (open)</option>
        {team.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </Select>
      <FormError message={error} />
    </Card>
  );
}

function Timeline({ p }: { p: Detail }) {
  return (
    <Card className="p-5">
      <h2 className="text-lg font-semibold">Activity</h2>
      {p.activities.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">Nothing yet. Log the first call above.</p>
      ) : (
        <ol className="mt-4 space-y-4 border-l border-border pl-5">
          {p.activities.map((a) => (
            <li key={a.id} className="relative text-sm">
              <span className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-primary" />
              <p>
                <span className="font-medium">{ACTIVITY_LABEL[a.type] ?? a.type}</span>
                {a.outcome && ` · ${OUTCOME_LABEL[a.outcome]}`}
                {a.type === 'STAGE_CHANGE' && a.meta && (
                  <>
                    {' '}
                    · {STAGE_LABEL[String(a.meta.from)]} → {STAGE_LABEL[String(a.meta.to)]}
                  </>
                )}
                <span className="text-muted-foreground">
                  {' '}
                  · {a.by} · {dateTime(a.createdAt)}
                </span>
              </p>
              {a.note && (
                <p className="mt-0.5 whitespace-pre-line text-muted-foreground">{a.note}</p>
              )}
              {a.meta && typeof a.meta.nextFollowUpAt === 'string' && (
                <p className="mt-0.5 text-xs text-amber-700">
                  Follow-up {dateTime(a.meta.nextFollowUpAt)}
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
