'use client';

import { formatDay, type ActiveOccasion, type ScheduleRow } from '@doctordm/shared';
import { Button, Card, cn } from '@doctordm/ui';
import { AlertTriangle, CalendarClock, CheckCircle2, ExternalLink, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { type FormEvent, type ReactNode, useEffect, useMemo, useState } from 'react';
import { Field, FormError, TextInput } from '@/components/form';
import { api, ApiError, fieldErrors as issuesOf } from '@/lib/client-api';

type Parts = {
  colours: boolean;
  greeting: boolean;
  decorations: boolean;
  logoBadge: boolean;
  banners: boolean;
  dashboards: boolean;
};

type OccasionCard = {
  key: string;
  name: string;
  emoji: string;
  from: string;
  to: string;
  primary: string;
  accent: string;
  datesKind: 'fixed' | 'moving' | 'manual';
  defaultText: { greeting: string; banner: string };
  text: { greeting: string; banner: string };
  next: { id: string; from: string; to: string; status: 'now' | 'coming' | 'past' } | null;
};

type Overview = {
  today: string;
  settings: { autoSchedule: boolean; parts: Parts };
  active: ActiveOccasion | null;
  pausedScheduled: { key: string; until: string } | null;
  occasions: OccasionCard[];
  schedule: ScheduleRow[];
  missingDates: { key: string; year: number }[];
  stats: {
    key: string | null;
    from: string;
    to: string;
    views: number;
    taps: { greeting: number; banner: number; badge: number };
    tapsTotal: number;
    leadsAfterTap: number;
    leadsOnSite: number;
  };
};

const PARTS: { key: keyof Parts; label: string; text: string }[] = [
  {
    key: 'colours',
    label: 'Colours',
    text: 'Buttons, links, the logo and page tops in the occasion colours.',
  },
  {
    key: 'greeting',
    label: 'Greeting strip',
    text: 'A short message bar at the top of every page, with a “Find care near you” link.',
  },
  {
    key: 'decorations',
    label: 'Decorations',
    text: 'Twinkling lights under the greeting strip, and snow, stars, diyas, colours or flowers over the first screen for a minute, once per visit. Off for visitors who reduce motion.',
  },
  { key: 'logoBadge', label: 'Logo badge', text: 'A small emoji on the DoctorDM logo.' },
  {
    key: 'banners',
    label: 'Banners',
    text: 'A festive banner on the home page and the Find a Doctor, Clinics and Hospitals pages.',
  },
  {
    key: 'dashboards',
    label: 'Also theme the doctor and clinic dashboards and account pages',
    text: 'Greeting strip, decorations and logo badge only. Their colours and layout stay the same.',
  },
];

const short = (d: string) => formatDay(d);

function Panel({
  title,
  intro,
  right,
  children,
}: {
  title: ReactNode;
  intro?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          {intro && <p className="mt-1 text-sm text-muted-foreground">{intro}</p>}
        </div>
        {right}
      </div>
      <div className="mt-5">{children}</div>
    </Card>
  );
}

function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-xl bg-card p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-muted-foreground hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: ReactNode; note: string }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold text-secondary">{value}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function StatusPill({ status }: { status: 'now' | 'coming' | 'past' }) {
  return (
    <span
      className={cn(
        'inline-flex rounded-full px-2 py-0.5 text-xs font-semibold',
        status === 'now' ? 'bg-green-100 text-green-800' : 'bg-blue-50 text-blue-700',
      )}
    >
      {status === 'now' ? 'Now' : 'Coming'}
    </span>
  );
}

type Dialog =
  | { kind: 'text'; occasion: OccasionCard }
  | { kind: 'schedule'; occasion: OccasionCard }
  | { kind: 'dates'; row: ScheduleRow; name: string }
  | null;

/** Admin "Occasion theme": festive looks for the public site, by hand or on a yearly schedule. */
export default function OccasionThemePage() {
  const router = useRouter();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    api<Overview>('/admin/occasions')
      .then(setData)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace('/login/?next=/admin/occasions/');
        else setError(err instanceof ApiError ? err.message : 'Could not load occasion themes.');
      });
  }, [router]);

  async function run(path: string, init: Parameters<typeof api>[1], done: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const d = await api<Overview>(path, init);
      setData(d);
      setNotice(done);
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const byKey = useMemo(
    () => new Map((data?.occasions ?? []).map((o) => [o.key, o])),
    [data?.occasions],
  );

  if (!data)
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-bold">Occasion theme</h1>
        <FormError message={error} />
        {!error && <p className="text-muted-foreground">Loading…</p>}
      </div>
    );

  const active = data.active ? byKey.get(data.active.key) : undefined;
  const paused = data.pausedScheduled ? byKey.get(data.pausedScheduled.key) : undefined;
  const nextUp = data.schedule.find((r) => r.status === 'coming');
  const statsOccasion = data.stats.key ? byKey.get(data.stats.key) : undefined;
  const rows = data.schedule.filter((r) =>
    (byKey.get(r.key)?.name ?? r.key).toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const maxTap = Math.max(1, ...Object.values(data.stats.taps));

  function exportCsv() {
    const lines = [
      ['Occasion', 'From', 'To', 'Status', 'Source'],
      ...data!.schedule.map((r) => [
        byKey.get(r.key)?.name ?? r.key,
        r.from,
        r.to,
        r.status,
        r.source === 'manual'
          ? 'Added by staff'
          : r.edited
            ? 'Automatic, dates changed'
            : 'Automatic',
      ]),
    ];
    const csv = lines.map((l) => l.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `occasion-schedule-${data!.today}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Occasion theme</h1>
        <p className="mt-2 text-muted-foreground">
          Change the look of the public website for Diwali, Holi, Eid, Christmas, National Doctors’
          Day and other occasions, now or on a schedule that fills itself every year. Listings,
          phone numbers, enquiry forms and these staff pages never change.
        </p>
      </div>
      <FormError message={error} />
      {notice && (
        <p role="status" className="inline-flex items-center gap-1.5 text-sm text-green-700">
          <CheckCircle2 className="h-4 w-4" /> {notice}
        </p>
      )}

      {/* Live now */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        {active && data.active ? (
          <div>
            <p className="flex flex-wrap items-center gap-2 text-lg font-bold text-secondary">
              <span aria-hidden>{active.emoji}</span> {active.name}
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">
                Live on the website
              </span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {data.active.source === 'schedule'
                ? `On from the schedule, until ${short(data.active.until)} (then it turns off by itself).`
                : `Turned on with Apply now, until ${short(data.active.until)} (then the schedule takes over again).`}
            </p>
          </div>
        ) : (
          <div>
            <p className="text-lg font-bold text-secondary">Normal look</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {paused
                ? `${paused.name} is switched off until ${short(data.pausedScheduled!.until)}. `
                : ''}
              {nextUp
                ? `Next on the schedule: ${byKey.get(nextUp.key)?.name} from ${short(nextUp.from)}.`
                : 'Nothing is scheduled.'}
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {active && (
            <Button
              disabled={busy}
              onClick={() =>
                void run(
                  '/admin/occasions/normal',
                  { method: 'POST', json: {} },
                  'The website is back to its normal look. Visitors see it within a minute.',
                )
              }
            >
              Back to normal look
            </Button>
          )}
          {paused && !active && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                void run(
                  `/admin/occasions/${paused.key}/apply`,
                  { method: 'POST', json: {} },
                  `${paused.name} is back on.`,
                )
              }
            >
              Turn {paused.name} back on
            </Button>
          )}
          <Button variant="outline" asChild>
            <a href="/" target="_blank" rel="noopener noreferrer">
              Open website <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
            </a>
          </Button>
        </div>
      </Card>

      {data.missingDates.length > 0 && (
        <div className="flex gap-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Festival dates are not known yet for{' '}
            {data.missingDates.map((m) => `${byKey.get(m.key)?.name} ${m.year}`).join(', ')}. Use +
            Schedule on those cards, or ask a developer to add the year (docs/occasion-themes.md).
          </p>
        </div>
      )}

      {/* How it's doing */}
      <Panel
        title={
          <>
            How it’s doing
            {statsOccasion && (
              <>
                : <span aria-hidden>{statsOccasion.emoji}</span> {statsOccasion.name}
              </>
            )}
          </>
        }
        right={
          <p className="text-xs text-muted-foreground">
            {short(data.stats.from)} – {short(data.stats.to)} · counts only, no personal data
          </p>
        }
      >
        {statsOccasion ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="Pages shown with the theme"
                value={data.stats.views.toLocaleString('en-IN')}
                note="one per page per visit"
              />
              <Stat
                label="Taps on the theme"
                value={data.stats.tapsTotal.toLocaleString('en-IN')}
                note={`${data.stats.views ? ((data.stats.tapsTotal / data.stats.views) * 100).toFixed(1) : '0'}% of pages shown`}
              />
              <Stat
                label="Leads after a tap"
                value={data.stats.leadsAfterTap.toLocaleString('en-IN')}
                note={`of ${data.stats.leadsOnSite.toLocaleString('en-IN')} callbacks and enquiries on the site`}
              />
              <Stat
                label="Greeting strip · Banners"
                value={`${data.stats.taps.greeting} · ${data.stats.taps.banner}`}
                note="taps on each"
              />
            </div>
            <div className="mt-5 flex items-end gap-6">
              {(
                [
                  ['Greeting strip', data.stats.taps.greeting],
                  ['Banners', data.stats.taps.banner],
                ] as const
              ).map(([label, n]) => (
                <div key={label} className="flex flex-col items-start gap-1.5">
                  <div className="flex h-12 items-end">
                    <div
                      className="w-12 rounded-t bg-primary"
                      style={{ height: `${Math.max(4, (n / maxTap) * 48)}px` }}
                    />
                  </div>
                  <p className="text-xs text-secondary">
                    <span className="font-semibold">{n}</span> {label}
                  </p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            No theme has been live in the last 30 days. Counts appear here once one is on.
          </p>
        )}
      </Panel>

      {/* Occasions */}
      <Panel
        title="Occasions"
        intro={
          <>
            <strong>Preview</strong> opens the website with that theme only for you (visitors do not
            see it). <strong>Apply now</strong> changes it for everyone within a minute.{' '}
            <strong>+ Schedule</strong> adds extra dates.
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.occasions.map((o) => {
            const live = data.active?.key === o.key;
            return (
              <div
                key={o.key}
                className={cn(
                  'flex flex-col rounded-xl border p-3',
                  live ? 'border-green-600 ring-1 ring-green-600' : 'border-border',
                )}
              >
                <div
                  className="flex h-14 items-center justify-between rounded-lg px-3"
                  style={{ backgroundImage: `linear-gradient(110deg, ${o.from}, ${o.to})` }}
                >
                  <span className="text-2xl" aria-hidden>
                    {o.emoji}
                  </span>
                  <span className="flex gap-1" aria-hidden>
                    {[o.primary, o.accent, '#ffffff'].map((c) => (
                      <span
                        key={c}
                        className="h-3.5 w-3.5 rounded-full border-2 border-white/80"
                        style={{ background: c }}
                      />
                    ))}
                  </span>
                </div>
                <p className="mt-3 flex items-center gap-2 font-semibold text-secondary">
                  {o.name}
                  {live && (
                    <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">
                      Live
                    </span>
                  )}
                </p>
                <p
                  className={cn(
                    'mt-0.5 min-h-10 text-xs',
                    o.next ? 'font-medium text-green-700' : 'text-muted-foreground',
                  )}
                >
                  {o.next
                    ? `Scheduled: ${short(o.next.from)} – ${short(o.next.to)}`
                    : o.datesKind === 'manual'
                      ? 'Dates change every year. Use + Schedule.'
                      : data.settings.autoSchedule
                        ? 'Not scheduled'
                        : 'Automatic dates are off'}
                </p>
                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                  {live ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          '/admin/occasions/normal',
                          { method: 'POST', json: {} },
                          `${o.name} is off. The website is back to its normal look.`,
                        )
                      }
                    >
                      Turn off
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() =>
                        void run(
                          `/admin/occasions/${o.key}/apply`,
                          { method: 'POST', json: {} },
                          `${o.name} is live. Visitors see it within a minute.`,
                        )
                      }
                    >
                      Apply now
                    </Button>
                  )}
                  <Button size="sm" variant="outline" asChild>
                    <a
                      href={`/?occasion-preview=${o.key}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Preview
                    </a>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDialog({ kind: 'text', occasion: o })}
                  >
                    Edit text
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDialog({ kind: 'schedule', occasion: o })}
                  >
                    + Schedule
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      {/* Schedule */}
      <Panel
        title="Schedule"
        intro={
          <>
            A theme turns on at the start of its first day and off after its last day (India time).
            Festivals whose dates move, like Diwali, Holi and Eid, are filled in for you each year.{' '}
            <strong>Apply now</strong> always wins over the schedule.
          </>
        }
      >
        <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-muted/60 p-3">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-[var(--primary)]"
            checked={data.settings.autoSchedule}
            disabled={busy}
            onChange={(e) =>
              void run(
                '/admin/occasions/options',
                { method: 'PUT', json: { ...data.settings, autoSchedule: e.target.checked } },
                e.target.checked
                  ? 'The schedule fills itself every year again.'
                  : 'Automatic dates are off. Only dates you add are used.',
              )
            }
          />
          <span>
            <span className="block text-sm font-semibold text-secondary">
              Fill the schedule automatically every year
            </span>
            <span className="block text-sm text-muted-foreground">
              Every occasion is added with its usual dates for this year and next. Change or remove
              any row below; your change only affects that year.
            </span>
          </span>
        </label>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <TextInput
            placeholder="Filter rows…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="mt-0 h-9 max-w-xs"
            aria-label="Filter schedule rows"
          />
          <span className="text-sm text-muted-foreground">{rows.length} rows</span>
          <Button size="sm" variant="outline" className="ml-auto" onClick={exportCsv}>
            Export CSV
          </Button>
        </div>
        <div className="mt-3 max-h-[560px] overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-semibold">Occasion</th>
                <th className="px-3 py-2 font-semibold">From</th>
                <th className="px-3 py-2 font-semibold">To</th>
                <th className="px-3 py-2 font-semibold">Status</th>
                <th className="px-3 py-2 font-semibold">Added by</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const o = byKey.get(r.key);
                return (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-3 py-2.5 text-secondary">
                      <span aria-hidden>{o?.emoji}</span> {o?.name ?? r.key}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{short(r.from)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">{short(r.to)}</td>
                    <td className="px-3 py-2.5">
                      <StatusPill status={r.status} />
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground">
                      {r.source === 'manual'
                        ? 'Staff'
                        : r.edited
                          ? 'Automatic, dates changed'
                          : 'Automatic'}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          onClick={() =>
                            setDialog({ kind: 'dates', row: r, name: o?.name ?? r.key })
                          }
                        >
                          Change dates
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-xs"
                          disabled={busy}
                          onClick={() =>
                            void run(
                              `/admin/occasions/schedule/${encodeURIComponent(r.id)}`,
                              { method: 'DELETE' },
                              `${o?.name} ${short(r.from)} removed from the schedule.`,
                            )
                          }
                        >
                          Remove
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-muted-foreground">
                    Nothing scheduled.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* What changes */}
      <Panel
        title="What changes"
        intro="Applies to every occasion. Listings, photos, phone numbers and who can see them, enquiry and callback forms, and these staff pages never change."
      >
        <div className="divide-y divide-border">
          {PARTS.map((p) => (
            <label key={p.key} className="flex cursor-pointer items-start gap-3 py-3">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-[var(--primary)]"
                checked={data.settings.parts[p.key]}
                disabled={busy}
                onChange={(e) =>
                  void run(
                    '/admin/occasions/options',
                    {
                      method: 'PUT',
                      json: {
                        ...data.settings,
                        parts: { ...data.settings.parts, [p.key]: e.target.checked },
                      },
                    },
                    'Saved. Live on the site within a minute.',
                  )
                }
              />
              <span>
                <span className="block text-sm font-semibold text-secondary">{p.label}</span>
                <span className="block text-sm text-muted-foreground">{p.text}</span>
              </span>
            </label>
          ))}
        </div>
      </Panel>

      {dialog?.kind === 'text' && (
        <TextDialog
          occasion={dialog.occasion}
          busy={busy}
          onClose={() => setDialog(null)}
          onSave={(text) =>
            run(
              `/admin/occasions/${dialog.occasion.key}/text`,
              { method: 'PUT', json: text },
              `${dialog.occasion.name} text saved.`,
            )
          }
        />
      )}
      {(dialog?.kind === 'schedule' || dialog?.kind === 'dates') && (
        <DatesDialog
          title={
            dialog.kind === 'schedule'
              ? `Schedule ${dialog.occasion.name}`
              : `Change dates: ${dialog.name}`
          }
          initial={
            dialog.kind === 'dates'
              ? { from: dialog.row.from, to: dialog.row.to }
              : { from: data.today, to: data.today }
          }
          today={data.today}
          busy={busy}
          onClose={() => setDialog(null)}
          onSave={(dates) =>
            dialog.kind === 'schedule'
              ? run(
                  `/admin/occasions/${dialog.occasion.key}/schedule`,
                  { method: 'POST', json: dates },
                  `${dialog.occasion.name} scheduled for ${short(dates.from)} – ${short(dates.to)}.`,
                )
              : run(
                  `/admin/occasions/schedule/${encodeURIComponent(dialog.row.id)}`,
                  { method: 'PUT', json: dates },
                  `${dialog.name} now runs ${short(dates.from)} – ${short(dates.to)}.`,
                )
          }
        />
      )}
    </div>
  );
}

function TextDialog({
  occasion,
  busy,
  onClose,
  onSave,
}: {
  occasion: OccasionCard;
  busy: boolean;
  onClose: () => void;
  onSave: (t: { greeting: string; banner: string }) => Promise<boolean>;
}) {
  const [form, setForm] = useState(occasion.text);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await onSave(form)) onClose();
  }
  return (
    <Modal title={`Edit text: ${occasion.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Greeting strip" hint={`Leave empty for: “${occasion.defaultText.greeting}”`}>
          <TextInput
            value={form.greeting}
            maxLength={140}
            placeholder={occasion.defaultText.greeting}
            onChange={(e) => setForm({ ...form, greeting: e.target.value })}
          />
        </Field>
        <Field label="Banner" hint={`Leave empty for: “${occasion.defaultText.banner}”`}>
          <TextInput
            value={form.banner}
            maxLength={160}
            placeholder={occasion.defaultText.banner}
            onChange={(e) => setForm({ ...form, banner: e.target.value })}
          />
        </Field>
        <p className="text-xs text-muted-foreground">
          Keep it a greeting. No medical claims, offers or discounts.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            Save text
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DatesDialog({
  title,
  initial,
  today,
  busy,
  onClose,
  onSave,
}: {
  title: string;
  initial: { from: string; to: string };
  today: string;
  busy: boolean;
  onClose: () => void;
  onSave: (d: { from: string; to: string }) => Promise<boolean>;
}) {
  const [form, setForm] = useState(initial);
  const [fields, setFields] = useState<Record<string, string>>({});
  async function submit(e: FormEvent) {
    e.preventDefault();
    setFields({});
    if (form.to < form.from) {
      setFields({ to: 'The last day must be on or after the first day' });
      return;
    }
    try {
      if (await onSave(form)) onClose();
    } catch (err) {
      setFields(issuesOf(err));
    }
  }
  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First day" error={fields.from}>
            <TextInput
              type="date"
              required
              value={form.from}
              onChange={(e) => setForm({ ...form, from: e.target.value })}
            />
          </Field>
          <Field label="Last day" error={fields.to}>
            <TextInput
              type="date"
              required
              min={form.from || today}
              value={form.to}
              onChange={(e) => setForm({ ...form, to: e.target.value })}
            />
          </Field>
        </div>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarClock className="h-3.5 w-3.5" /> On from 12:00 am on the first day to 11:59 pm on
          the last day, India time.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            Save dates
          </Button>
        </div>
      </form>
    </Modal>
  );
}
