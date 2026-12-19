'use client';

import { Button, Card } from '@doctordm/ui';
import { useRouter } from 'next/navigation';
import { type FormEvent, useEffect, useState } from 'react';
import { Field, FormError, TextInput } from '@/components/form';
import { ApiError, api, fieldErrors } from '@/lib/client-api';

type Settings = {
  whatsappNumber: string;
  claimInviteSequence: boolean;
  monthlyResultsSequence: boolean;
  dailyDigest: boolean;
  dailyEmailCap: number;
};
type Status = {
  settings: Settings;
  ai: { configured: boolean; model: string | null; host: string | null };
  whatsappCloudApi: boolean;
  automations: boolean;
  emailSending: boolean;
};

/** WhatsApp number, automations and what the server has configured (AI, official API). */
export default function SalesSettingsPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status | null>(null);
  const [form, setForm] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [run, setRun] = useState<string | null>(null);

  useEffect(() => {
    api<Status>('/sales/settings')
      .then((s) => {
        setStatus(s);
        setForm(s.settings);
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace('/login/?next=/admin/sales/settings/');
        else setError(err instanceof ApiError ? err.message : 'Could not load settings.');
      });
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const s = await api<Status>('/sales/settings', { method: 'PUT', json: form });
      setStatus(s);
      setForm(s.settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      setFields(fieldErrors(err));
      setError(err instanceof ApiError ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  async function runNow() {
    setRun('Running…');
    try {
      const r = await api<Record<string, number | boolean>>('/sales/automations/run', {
        method: 'POST',
      });
      setRun(
        r.skipped
          ? 'Another run is in progress. Try again in a few minutes.'
          : `Done: ${r.created} new prospects, ${r.conversions} conversions recorded, ${r.rescored} scores refreshed, ${r.emails} emails sent.`,
      );
    } catch (err) {
      setRun(err instanceof ApiError ? err.message : 'Could not run.');
    }
  }

  if (!form || !status)
    return error ? <FormError message={error} /> : <Card className="h-64 animate-pulse bg-muted" />;
  const toggle = (k: keyof Settings, label: string, hint: string) => (
    <label className="flex items-start gap-3 text-sm">
      <input
        type="checkbox"
        className="mt-1"
        checked={Boolean(form[k])}
        onChange={(e) => setForm({ ...form, [k]: e.target.checked })}
      />
      <span>
        <span className="font-medium">{label}</span>
        <span className="block text-muted-foreground">{hint}</span>
      </span>
    </label>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">WhatsApp & automations</h1>
        <p className="mt-1 text-muted-foreground">
          Changes apply across the site within about a minute.
        </p>
      </div>
      <form onSubmit={submit} className="space-y-6">
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">WhatsApp button</h2>
          <Field
            label="DoctorDM WhatsApp number"
            error={fields.whatsappNumber}
            hint="With country code, e.g. 91 98123 45678. Leave empty to hide the button everywhere."
          >
            <TextInput
              value={form.whatsappNumber}
              onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
              inputMode="tel"
              className="max-w-xs"
            />
          </Field>
          <p className="text-sm text-muted-foreground">
            Mode:{' '}
            {status.whatsappCloudApi
              ? 'official WhatsApp Business API (messages also arrive by webhook).'
              : 'free click-to-chat. Patients chat with this number in WhatsApp; reply from the WhatsApp Business app. When the official API is approved, it plugs in through server settings with no code change.'}
          </p>
        </Card>
        <Card className="space-y-4 p-5">
          <h2 className="text-lg font-semibold">Automations</h2>
          {!status.automations && (
            <p className="text-sm text-amber-700">
              Automations are switched off on this server (SALES_AUTOMATIONS=off).
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Email sending:{' '}
            {status.emailSending
              ? 'live. Digests and sequences you switch on are sent from the site mailbox.'
              : 'not set up on this server, so emails only reach the test outbox.'}
          </p>
          {toggle(
            'dailyDigest',
            'Morning digest for the sales team',
            'At 9 am each salesperson gets an email with their next calls and follow-ups due.',
          )}
          {toggle(
            'claimInviteSequence',
            'Claim invitation emails',
            'When patients enquire about an unclaimed listing that has an email address: an invitation to claim, a reminder after 3 days and a last one after 7. Stops when they claim or unsubscribe.',
          )}
          {toggle(
            'monthlyResultsSequence',
            'Monthly results report',
            'Every 30 days, claimed listings get their profile views, WhatsApp clicks and enquiries. Skipped in a month with nothing to report.',
          )}
          <Field
            label="Most automated emails to listings per day"
            error={fields.dailyEmailCap}
            hint="Keeps volume low while the email domain builds a reputation."
          >
            <TextInput
              type="number"
              min={0}
              max={1000}
              value={form.dailyEmailCap}
              onChange={(e) => setForm({ ...form, dailyEmailCap: Number(e.target.value) })}
              className="max-w-32"
            />
          </Field>
        </Card>
        <FormError message={error} />
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save settings'}
          </Button>
          {saved && <span className="text-sm text-emerald-700">Saved</span>}
        </div>
      </form>
      <Card className="space-y-3 p-5 text-sm">
        <h2 className="text-lg font-semibold">AI lead scoring</h2>
        {status.ai.configured ? (
          <p>
            On: <strong>{status.ai.model}</strong> via {status.ai.host}. It picks each person&apos;s
            next 5 calls from the top 20 by score and writes why, plus WhatsApp drafts. It sees
            listing names, cities and counts only, never patient details or notes.
          </p>
        ) : (
          <p>
            Using the built-in score (patient enquiries, profile views, follow-ups due, call
            history). To add AI picks and message drafts at no cost, set AI_API_BASE_URL, AI_API_KEY
            and AI_MODEL on the server to a free OpenAI-compatible API (for example Groq&apos;s free
            tier with the open Llama 3.3 70B model).
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={() => void runNow()}>
            Refresh scores and run automations now
          </Button>
          {run && <span className="text-muted-foreground">{run}</span>}
        </div>
      </Card>
      <OptOutsCard />
    </div>
  );
}

/**
 * Addresses that unsubscribed on /unsubscribe/ (linked from outreach emails). Automated emails
 * skip them already; remove them from any list before sending outreach by hand.
 */
function OptOutsCard() {
  const [items, setItems] = useState<{ emailNormalized: string; createdAt: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ items: { emailNormalized: string; createdAt: string }[] }>('/sales/opt-outs')
      .then((d) => setItems(d.items))
      .catch((err: unknown) =>
        setError(err instanceof ApiError ? err.message : 'Could not load opt-outs.'),
      );
  }, []);

  function download() {
    if (!items) return;
    const csv = [
      'email,unsubscribed_at',
      ...items.map((i) => `${i.emailNormalized},${i.createdAt}`),
    ];
    const url = URL.createObjectURL(new Blob([csv.join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'doctordm-email-opt-outs.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="space-y-3 p-5 text-sm">
      <h2 className="text-lg font-semibold">Email opt-outs</h2>
      <p>
        Put <strong>https://doctordm.com/unsubscribe/</strong> at the bottom of every outreach
        email. Addresses entered there never get automated emails again. Before you send a campaign
        by hand, remove these addresses from your list.
      </p>
      <FormError message={error} />
      {items && (
        <div className="flex flex-wrap items-center gap-3">
          <span>
            {items.length} {items.length === 1 ? 'address' : 'addresses'}
          </span>
          <Button variant="outline" onClick={download} disabled={items.length === 0}>
            Download CSV
          </Button>
        </div>
      )}
    </Card>
  );
}
