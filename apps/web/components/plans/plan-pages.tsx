'use client';

import { PLAN_FEATURES, PLAN_NEVER } from '@doctordm/shared';
import { Button, Card, cn } from '@doctordm/ui';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Crown,
  Inbox,
  Mail,
  MessageSquare,
  Phone,
  ShieldCheck,
  ShieldOff,
  ToggleRight,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { Field, FormError, Select, TextInput, inputCls } from '@/components/form';
import { ApiError, api, fieldErrors, getMe } from '@/lib/client-api';
import { formatDateString, splitSampleName } from '@/lib/format';

export type DashboardKind = 'professional' | 'institution';

type Account = { id: string; name: string };
export type PlanState = {
  plan: 'FREE' | 'PRO';
  planName: string;
  features: string[];
  subscription: { status: string; startsAt: string; endsAt: string | null } | null;
  pendingRequest: { id: string; createdAt: string } | null;
  lastDecision: { status: string; reviewedAt: string; decisionNote: string | null } | null;
  canRequestUpgrade: boolean;
};
type Enquiry = {
  id: string;
  senderName: string;
  senderEmail: string;
  senderPhone: string | null;
  message: string;
  createdAt: string;
  deliveredAt: string;
};

const COPY = {
  professional: { dashboard: 'Professional dashboard', home: '/dashboard/professional/' },
  institution: { dashboard: 'Clinic dashboard', home: '/dashboard/institution/' },
} as const;

/** Links from a dashboard sidebar to its Enquiries and Pro pages. */
export function PlanNavLinks({ kind, id }: { kind: DashboardKind; id: string }) {
  const q = `?id=${id}`;
  const cls =
    'flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-secondary hover:bg-primary-soft hover:text-primary';
  return (
    <>
      <Link href={`${COPY[kind].home}enquiries/${q}`} className={cls}>
        <Inbox className="size-4" aria-hidden /> Enquiries
      </Link>
      <Link href={`${COPY[kind].home}pro/${q}`} className={cls}>
        <Crown className="size-4" aria-hidden /> DoctorDM Pro
        <ProTag className="ml-auto" />
      </Link>
    </>
  );
}

export function ProTag({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800',
        className,
      )}
    >
      Pro
    </span>
  );
}

/** Resolves which account the page is about: `?id=` when the user manages it, else the first. */
function useAccount(kind: DashboardKind) {
  const router = useRouter();
  const params = useSearchParams();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [id, setId] = useState<string | null>(null);

  useEffect(() => {
    void getMe().then(async (me) => {
      if (!me)
        return router.replace(`/login/?next=${encodeURIComponent(window.location.pathname)}`);
      const rows = await api<{ id: string; fullName?: string; name?: string }[]>(`/me/${kind}s`);
      const list = rows.map((r) => ({
        id: r.id,
        name: splitSampleName(r.fullName ?? r.name ?? '').name,
      }));
      setAccounts(list);
      const wanted = params.get('id');
      setId(list.find((a) => a.id === wanted)?.id ?? list[0]?.id ?? null);
    });
  }, [kind, params, router]);

  return { accounts, id, setId };
}

function Shell({
  kind,
  accounts,
  id,
  setId,
  children,
}: {
  kind: DashboardKind;
  accounts: Account[] | null;
  id: string | null;
  setId: (id: string) => void;
  children: ReactNode;
}) {
  if (accounts === null) return <Card className="h-64 animate-pulse bg-muted" />;
  if (!id)
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        <h1 className="text-2xl font-bold">You do not manage a listing yet</h1>
        <p className="mt-2 text-muted-foreground">
          Claim your profile first. Once our team approves it, these tools appear here.
        </p>
        <Button asChild className="mt-6">
          <Link href="/claim-profile/">Claim your profile</Link>
        </Button>
      </Card>
    );
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`${COPY[kind].home}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden /> {COPY[kind].dashboard}
        </Link>
        {accounts.length > 1 && (
          <Select
            aria-label="Listing"
            className="mt-0 max-w-xs"
            value={id}
            onChange={(e) => setId(e.target.value)}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        )}
      </div>
      {children}
    </div>
  );
}

// ── Enquiries ─────────────────────────────────────────────────────────────────

const STEPS = [
  {
    icon: ToggleRight,
    title: 'Pro turns on the form',
    text: 'While your Pro plan is active, an enquiry form appears on your public profile.',
  },
  {
    icon: MessageSquare,
    title: 'A visitor sends an enquiry',
    text: 'Name, email, an optional phone number and a short message. They are asked not to send medical details.',
  },
  {
    icon: ShieldCheck,
    title: 'Our team screens it',
    text: 'Every enquiry is checked first, so spam and unrelated messages never reach you.',
  },
  {
    icon: Inbox,
    title: 'It appears here',
    text: 'You get an email, then reply from your own email or phone. DoctorDM is not part of the conversation.',
  },
];

function HowEnquiriesWork({ onClose }: { onClose?: () => void }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Mail className="size-4 text-primary" aria-hidden /> How enquiries work
        </h2>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Hide how enquiries work"
            className="rounded p-1 text-muted-foreground hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      <ol className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-lg border border-border bg-muted/40 p-4">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
              <s.icon className="size-4" aria-hidden />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Step {i + 1}
              </p>
              <p className="font-semibold">{s.title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function EmptyInbox({ text }: { text: string }) {
  return (
    <Card className="flex flex-col items-center justify-center gap-2 p-12 text-center">
      <Inbox className="size-8 text-muted-foreground" aria-hidden />
      <p className="font-semibold">No enquiries yet</p>
      <p className="text-sm text-muted-foreground">{text}</p>
    </Card>
  );
}

type Lead = {
  id: string;
  patientName: string;
  patientPhone: string;
  need: string | null;
  createdAt: string;
};

/** "Book / Get callback" requests: free for every claimed listing, phone verified by SMS code. */
function CallbackLeads({ kind, id }: { kind: DashboardKind; id: string }) {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setLeads(null);
    setError(null);
    api<{ leads: Lead[] }>(`/me/${kind}s/${id}/leads`)
      .then((r) => setLeads(r.leads))
      .catch((e: unknown) =>
        setError(e instanceof ApiError ? e.message : 'Could not load callback requests.'),
      );
  }, [kind, id]);

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-xl font-bold">
        <Phone className="size-5 text-primary" aria-hidden /> Callback requests
        {leads && leads.length > 0 && (
          <span className="rounded-full bg-primary-soft px-2 py-0.5 text-sm text-primary">
            {leads.length}
          </span>
        )}
      </h2>
      <p className="text-sm text-muted-foreground">
        Patients who pressed &ldquo;Book / Get callback&rdquo; on your profile. Each mobile number
        was confirmed with an SMS code. Please call them back soon.
      </p>
      <FormError message={error} />
      {!leads ? (
        !error && <Card className="h-24 animate-pulse bg-muted" />
      ) : leads.length === 0 ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">
          No callback requests yet.
        </Card>
      ) : (
        <ul className="space-y-3">
          {leads.map((l) => (
            <li key={l.id}>
              <Card className="flex flex-wrap items-start justify-between gap-3 p-5">
                <div>
                  <p className="font-semibold">{l.patientName}</p>
                  <a
                    href={`tel:${l.patientPhone}`}
                    className="mt-0.5 inline-flex items-center gap-1 text-sm text-primary hover:underline"
                  >
                    <Phone className="size-3.5" aria-hidden /> {l.patientPhone}
                  </a>
                  {l.need && <p className="mt-2 whitespace-pre-line text-sm">{l.need}</p>}
                </div>
                <p className="text-sm text-muted-foreground">{formatDateString(l.createdAt)}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function EnquiriesPage({ kind }: { kind: DashboardKind }) {
  const { accounts, id, setId } = useAccount(kind);
  const [data, setData] = useState<{ locked: boolean; enquiries: Enquiry[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showHow, setShowHow] = useState(true);

  useEffect(() => {
    if (!id) return;
    setData(null);
    setError(null);
    api<{ locked: boolean; enquiries: Enquiry[] }>(`/me/${kind}s/${id}/enquiries`)
      .then(setData)
      .catch((e: unknown) =>
        setError(e instanceof ApiError ? e.message : 'Could not load enquiries.'),
      );
  }, [kind, id]);

  return (
    <Shell kind={kind} accounts={accounts} id={id} setId={setId}>
      <header>
        <h1 className="text-3xl font-bold">Enquiries</h1>
        <p className="mt-1 text-muted-foreground">
          Patients who asked for a callback from your public profile, and messages from the Pro
          enquiry form.
        </p>
      </header>
      {id && <CallbackLeads kind={kind} id={id} />}
      <h2 className="text-xl font-bold">Enquiry form</h2>
      <FormError message={error} />
      {!data ? (
        !error && <Card className="h-64 animate-pulse bg-muted" />
      ) : data.locked && data.enquiries.length === 0 ? (
        <div className="relative">
          <div
            aria-hidden
            className="pointer-events-none select-none space-y-6 opacity-70 blur-[3px]"
          >
            <HowEnquiriesWork />
            <EmptyInbox text="Nothing has come through yet." />
          </div>
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <div className="flex w-full max-w-xl flex-col gap-4 rounded-xl bg-secondary p-6 text-secondary-foreground shadow-xl sm:flex-row sm:items-center">
              <div className="flex-1">
                <p className="flex items-center gap-2 text-lg font-bold">
                  Upgrade to DoctorDM Pro <ProTag />
                </p>
                <p className="mt-1 text-sm opacity-90">
                  Receive enquiries from your public profile through a form our team screens for
                  you. Your search position does not change.
                </p>
              </div>
              <Button asChild variant="accent" className="shrink-0">
                <Link href={`${COPY[kind].home}pro/?id=${id}`}>
                  See Pro <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {data.locked ? (
            <p className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Your Pro plan has ended, so the enquiry form is off. Earlier enquiries stay here.{' '}
              <Link href={`${COPY[kind].home}pro/?id=${id}`} className="font-medium underline">
                Renew Pro
              </Link>
            </p>
          ) : (
            showHow && <HowEnquiriesWork onClose={() => setShowHow(false)} />
          )}
          {data.enquiries.length === 0 ? (
            <EmptyInbox text="The form is live on your profile. New enquiries will appear here once our team has screened them." />
          ) : (
            <ul className="space-y-3">
              {data.enquiries.map((e) => (
                <li key={e.id}>
                  <Card className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold">{e.senderName}</p>
                        <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                          <a
                            href={`mailto:${e.senderEmail}`}
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <Mail className="size-3.5" aria-hidden /> {e.senderEmail}
                          </a>
                          {e.senderPhone && (
                            <a
                              href={`tel:${e.senderPhone}`}
                              className="inline-flex items-center gap-1 text-primary hover:underline"
                            >
                              <Phone className="size-3.5" aria-hidden /> {e.senderPhone}
                            </a>
                          )}
                        </p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Sent {formatDateString(e.createdAt)}
                      </p>
                    </div>
                    <p className="mt-3 whitespace-pre-line text-sm">{e.message}</p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Shell>
  );
}

// ── Pro ───────────────────────────────────────────────────────────────────────

export function ProPage({ kind }: { kind: DashboardKind }) {
  const { accounts, id, setId } = useAccount(kind);
  const [plan, setPlan] = useState<PlanState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    setError(null);
    api<PlanState>(`/me/${kind}s/${id}/plan`)
      .then(setPlan)
      .catch((e: unknown) =>
        setError(e instanceof ApiError ? e.message : 'Could not load your plan.'),
      );
  }, [kind, id]);
  useEffect(load, [load]);

  const features = PLAN_FEATURES.filter((f) => f.audience.includes(kind));

  return (
    <Shell kind={kind} accounts={accounts} id={id} setId={setId}>
      <header className="flex items-start gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground shadow">
          <Crown className="size-6" aria-hidden />
        </span>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Software plan
          </p>
          <h1 className="text-3xl font-bold">DoctorDM Pro</h1>
          <p className="mt-1 text-muted-foreground">
            Tools for managing your listing and the enquiries it receives. Pro is a paid software
            plan, not a verification or a quality mark.
          </p>
        </div>
      </header>
      <FormError message={error} />
      {!plan ? (
        !error && <Card className="h-48 animate-pulse bg-muted" />
      ) : (
        <Card className="border-amber-200 bg-gradient-to-br from-amber-50 to-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-card px-2.5 py-1 text-xs font-medium text-emerald-800">
                <ShieldCheck className="size-3.5" aria-hidden /> Verification stays free
              </span>
              <h2 className="mt-3 text-2xl font-bold">
                {plan.plan === 'PRO'
                  ? 'You are on DoctorDM Pro'
                  : 'Receive enquiries from your profile'}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {plan.plan === 'PRO' ? (
                  <>
                    Active since {formatDateString(plan.subscription!.startsAt)}
                    {plan.subscription!.endsAt
                      ? `, until ${formatDateString(plan.subscription!.endsAt)}.`
                      : '.'}{' '}
                    Questions about your plan? Write to us from the contact page.
                  </>
                ) : (
                  <>
                    You are on the <strong>Free</strong> plan. Pro adds an enquiry form to your
                    profile and priority support. Our team will call you to explain pricing; nothing
                    is charged online.
                  </>
                )}
              </p>
              {plan.lastDecision?.status === 'REJECTED' &&
                !plan.pendingRequest &&
                plan.plan === 'FREE' && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    Your last request was closed
                    {plan.lastDecision.decisionNote ? `: ${plan.lastDecision.decisionNote}` : '.'}
                  </p>
                )}
            </div>
            {plan.plan === 'PRO' ? (
              <Button asChild>
                <Link href={`${COPY[kind].home}enquiries/?id=${id}`}>
                  Open enquiries <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
            ) : plan.pendingRequest ? (
              <p className="flex items-center gap-2 rounded-md border border-border bg-card px-4 py-3 text-sm">
                <Clock className="size-4 text-primary" aria-hidden />
                Request sent {formatDateString(plan.pendingRequest.createdAt)}. Our team will
                contact you.
              </p>
            ) : plan.canRequestUpgrade ? (
              !asking && (
                <Button variant="secondary" size="lg" onClick={() => setAsking(true)}>
                  <Crown className="size-4" aria-hidden /> Request Pro
                  <ArrowRight className="size-4" aria-hidden />
                </Button>
              )
            ) : (
              <p className="max-w-xs text-sm text-muted-foreground">
                Only the {kind === 'professional' ? 'profile owner' : 'listing owner or an admin'}{' '}
                can request Pro.
              </p>
            )}
          </div>
          {asking && !plan.pendingRequest && plan.plan === 'FREE' && (
            <UpgradeForm
              kind={kind}
              id={id!}
              onCancel={() => setAsking(false)}
              onDone={() => {
                setAsking(false);
                load();
              }}
            />
          )}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="flex items-center gap-2 font-semibold">
            <Crown className="size-5 text-amber-600" aria-hidden /> What Pro includes
          </h2>
          <ul className="mt-4 space-y-3">
            {features.map((f) => (
              <li key={f.code} className="flex gap-3">
                <Check className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
                <div>
                  <p className="text-sm font-medium">
                    {f.title}
                    {f.status === 'planned' && (
                      <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Coming soon
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-muted-foreground">{f.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-6">
          <h2 className="flex items-center gap-2 font-semibold">
            <ShieldOff className="size-5 text-primary" aria-hidden /> What Pro never does
          </h2>
          <ul className="mt-4 space-y-3">
            {PLAN_NEVER.map((t) => (
              <li key={t} className="flex gap-3 text-sm">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
          <p className="mt-5 rounded-md bg-muted px-4 py-3 text-sm text-muted-foreground">
            Your verification label comes from the checks our team makes against official registers,
            on every plan.{' '}
            <Link href="/verification-policy/" className="font-medium text-primary hover:underline">
              How verification works
            </Link>
          </p>
        </Card>
      </div>
    </Shell>
  );
}

function UpgradeForm({
  kind,
  id,
  onCancel,
  onDone,
}: {
  kind: DashboardKind;
  id: string;
  onCancel: () => void;
  onDone: () => void;
}) {
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await api(`/me/${kind}s/${id}/upgrade-requests`, {
        method: 'POST',
        json: { contactPhone: phone, message },
      });
      onDone();
    } catch (err) {
      setFields(fieldErrors(err));
      setError(err instanceof ApiError ? err.message : 'Could not send your request.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mt-6 grid gap-4 border-t border-amber-200 pt-6 md:grid-cols-2"
    >
      <Field
        label="Mobile number (optional)"
        hint="We call to explain pricing."
        error={fields.contactPhone}
      >
        <TextInput
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          invalid={!!fields.contactPhone}
        />
      </Field>
      <Field label="Anything we should know? (optional)" error={fields.message}>
        <textarea
          className={`${inputCls} h-11 py-2`}
          maxLength={500}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </Field>
      <div className="md:col-span-2">
        <FormError message={error} />
        <div className="mt-2 flex gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? 'Sending…' : 'Send request'}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}
