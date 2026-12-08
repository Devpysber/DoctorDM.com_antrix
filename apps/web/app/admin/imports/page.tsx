'use client';

import { Button, Card, cn } from '@doctordm/ui';
import { AlertTriangle, Check, Download, FileUp, Loader2, Sheet } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { FormError, inputCls } from '@/components/form';
import { api, ApiError } from '@/lib/client-api';
import { formatDateString } from '@/lib/format';
import { OUTCOME_TEXT, Pill, SKIP_TEXT, SOURCE_TEXT, TYPE_TEXT } from '@/lib/import-text';

type Mapping = Record<string, string>;
type Column = { header: string; blocked: string | null; filled: number; samples: string[] };
type Draft = {
  id: string;
  status: string;
  fileName: string;
  channel: string;
  rowCount: number;
  sourceKind: string;
  alreadyImportedAt: string | null;
  mapping: Mapping;
  columns: Column[];
};
type Field = { key: string; label: string; hint?: string; required?: boolean };
type Report = {
  rows: number;
  outcomes: Record<string, number>;
  skipReasons: Record<string, number>;
  created: { doctors: number; byType: Record<string, number> };
  duplicateCandidates: number;
};
type PreviewRow = {
  row: number;
  kind: 'institution' | 'doctor';
  name: string;
  type: string | null;
  city: string | null;
  outcome: string;
  reason: string | null;
  matched: { name: string; via: string } | null;
  notes: string[];
};
type Analysis = {
  report: Report;
  kinds: { institution: number; doctor: number };
  protectedMatches: number;
  cities: { key: string; name: string; stateName: string; rows: number; isNew: boolean }[];
  duplicates: PreviewRow[];
  preview: PreviewRow[];
};
type Progress = {
  id: string;
  status: string;
  fileName: string;
  rowCount: number;
  processedRows: number;
  stats: Report | null;
  error: string | null;
  active: boolean;
};

const STEPS = [
  'Upload file',
  'Analyze',
  'Column mapping',
  'Duplicates & cities',
  'Preview & confirm',
  'Progress',
];

const VIA_TEXT: Record<string, string> = {
  'listing-id': 'same listing ID',
  'phone+pin': 'same phone and PIN code',
  'website+pin': 'same website and PIN code',
  'name+pin': 'same name and PIN code',
  registration: 'same registration number',
  'name+practice': 'same name at the same practice',
};

function Stepper({ step }: { step: number }) {
  return (
    <Card className="px-5 py-4">
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < step ? 'done' : n === step ? 'current' : 'todo';
          return (
            <li key={label} className="flex items-center gap-3">
              <span className="flex items-center gap-2">
                <span
                  className={cn(
                    'flex size-6 items-center justify-center rounded-full border text-xs font-semibold',
                    state === 'current' && 'border-primary bg-primary text-primary-foreground',
                    state === 'done' && 'border-primary bg-primary-soft text-primary',
                    state === 'todo' && 'border-border text-muted-foreground',
                  )}
                >
                  {state === 'done' ? <Check className="size-3.5" /> : n}
                </span>
                <span
                  className={cn(
                    'font-medium',
                    state === 'current' ? 'text-primary' : 'text-secondary',
                    state === 'todo' && 'text-muted-foreground',
                  )}
                >
                  {label}
                </span>
              </span>
              {n < STEPS.length && <span className="text-muted-foreground">→</span>}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: string }) {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn('mt-1 text-2xl font-bold text-secondary', tone)}>{value}</p>
    </div>
  );
}

function Panel({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Card className="p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-secondary">{title}</h2>
        {actions}
      </div>
      {children}
    </Card>
  );
}

function RowsTable({ rows, showMatch }: { rows: PreviewRow[]; showMatch?: boolean }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nothing to show.</p>;
  return (
    <div className="max-h-[480px] overflow-auto rounded-lg border border-border">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2">Row</th>
            <th className="px-3 py-2">Name</th>
            <th className="px-3 py-2">Type</th>
            <th className="px-3 py-2">City</th>
            <th className="px-3 py-2">Result</th>
            <th className="px-3 py-2">{showMatch ? 'Matches' : 'Details'}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r) => (
            <tr key={r.row} className="align-top">
              <td className="px-3 py-2 font-mono text-xs text-muted-foreground">{r.row}</td>
              <td className="px-3 py-2 font-medium text-secondary">{r.name || '—'}</td>
              <td className="px-3 py-2">{r.type ? (TYPE_TEXT[r.type] ?? r.type) : '—'}</td>
              <td className="px-3 py-2">{r.city ?? '—'}</td>
              <td className="px-3 py-2">
                <Pill text={OUTCOME_TEXT[r.outcome]} />
              </td>
              <td className="px-3 py-2 text-xs text-muted-foreground">
                {r.matched ? (
                  <>
                    <span className="font-medium text-secondary">{r.matched.name}</span>
                    <span className="block">
                      {VIA_TEXT[r.matched.via] ?? r.matched.via}
                      {r.reason?.includes('owner-managed') && ' · owner-managed, never changed'}
                    </span>
                  </>
                ) : r.outcome === 'SKIPPED' || r.outcome === 'ERROR' ? (
                  (SKIP_TEXT[r.reason ?? ''] ?? r.reason)
                ) : null}
                {r.notes.length > 0 && (
                  <span className="block text-amber-700">{r.notes.join('; ')}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SheetSync({
  onDraft,
  onError,
}: {
  onDraft: (d: Draft) => void;
  onError: (m: string) => void;
}) {
  const [sheet, setSheet] = useState<{ url: string; lastSyncedAt?: string } | null | undefined>();
  const [editing, setEditing] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ sheet: { url: string; lastSyncedAt?: string } | null }>('/admin/imports/sheet')
      .then((r) => setSheet(r.sheet))
      .catch(() => setSheet(null));
  }, []);

  const save = async (value: string | null) => {
    setBusy(true);
    try {
      const r = await api<{ sheet: typeof sheet }>('/admin/imports/sheet', {
        method: 'PUT',
        json: { url: value },
      });
      setSheet(r.sheet ?? null);
      setEditing(false);
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Could not save the link.');
    } finally {
      setBusy(false);
    }
  };

  const sync = async () => {
    setBusy(true);
    try {
      onDraft(await api<Draft>('/admin/imports/sheet/sync', { method: 'POST' }));
    } catch (err) {
      onError(err instanceof ApiError ? err.message : 'Could not read the sheet.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-lg font-bold text-secondary">
            <Sheet className="size-5 text-primary" aria-hidden /> Google Sheet sync
          </h2>
          {sheet === undefined ? (
            <p className="mt-1 text-sm text-muted-foreground">Loading…</p>
          ) : sheet && !editing ? (
            <p className="mt-1 text-sm text-muted-foreground">
              Linked to{' '}
              <a
                href={sheet.url}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline"
              >
                your Google Sheet
              </a>
              . {sheet.lastSyncedAt ? `Last read ${formatDateString(sheet.lastSyncedAt)}. ` : ''}
              &quot;Sync now&quot; reads it and opens it in the steps below, so you still check it
              before anything is saved.{' '}
              <button
                type="button"
                className="text-primary underline"
                onClick={() => (setUrl(sheet.url), setEditing(true))}
              >
                Change link
              </button>
            </p>
          ) : (
            <div className="mt-2 space-y-2">
              <p className="text-sm text-muted-foreground">
                Keep your listings in a Google Sheet with the same columns as the sample CSV. Share
                it as &quot;Anyone with the link can view&quot;, then paste the link here.
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  className={cn(inputCls, 'mt-0 max-w-xl flex-1')}
                  placeholder="https://docs.google.com/spreadsheets/d/…"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                />
                <Button disabled={busy || !url.trim()} onClick={() => void save(url.trim())}>
                  Save link
                </Button>
                {sheet && (
                  <Button variant="outline" onClick={() => setEditing(false)}>
                    Cancel
                  </Button>
                )}
              </div>
            </div>
          )}
        </div>
        <Button disabled={!sheet || busy || editing} onClick={() => void sync()}>
          {busy && <Loader2 className="size-4 animate-spin" />} Sync now
        </Button>
      </div>
    </Card>
  );
}

function UploadStep({
  onDraft,
  updateExisting,
  setUpdateExisting,
}: {
  onDraft: (d: Draft) => void;
  updateExisting: boolean;
  setUpdateExisting: (v: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const body = new FormData();
      body.append('file', file);
      onDraft(await api<Draft>('/admin/imports/upload', { method: 'POST', body }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <SheetSync onDraft={onDraft} onError={setError} />
      <FormError message={error} />
      <Card className="p-6">
        <div
          onDragOver={(e) => (e.preventDefault(), setOver(true))}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void send(e.dataTransfer.files[0]);
          }}
          className={cn(
            'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-16 text-center transition-colors',
            over ? 'border-primary bg-primary-soft' : 'border-primary/40 bg-primary-soft/40',
          )}
        >
          {busy ? (
            <Loader2 className="size-10 animate-spin text-primary" aria-hidden />
          ) : (
            <FileUp className="size-10 text-primary" aria-hidden />
          )}
          <p className="mt-4 text-xl font-bold text-secondary">
            {busy ? 'Reading your file…' : 'Drag & drop your CSV or Excel file here'}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Doctors, clinics and hospitals. Google Maps and Bing Maps exports work as they are; any
            other spreadsheet can be matched up in the next steps. Up to 20 MB.
          </p>
          <Button className="mt-5" disabled={busy} onClick={() => input.current?.click()}>
            Browse files
          </Button>
          <input
            ref={input}
            type="file"
            accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={(e) => void send(e.target.files?.[0])}
          />
        </div>
        <div className="mt-5 space-y-3 text-center text-sm text-muted-foreground">
          <p>
            Template columns:{' '}
            <strong className="text-secondary">
              type, name, practice_name, address, city, state, pincode, phone, website, latitude,
              longitude, listing_id
            </strong>
            , and for doctors{' '}
            <strong className="text-secondary">
              professional_category, specialties, qualifications, registration_council,
              registration_number, registration_year
            </strong>
            . Rating, review, photo and email columns are always left out.
          </p>
          <a
            href="/api/v1/admin/imports/template.csv"
            className="inline-flex items-center gap-1.5 font-medium text-primary underline"
          >
            <Download className="size-4" /> Download a sample CSV template
          </a>
          <label className="flex items-center justify-center gap-2 font-medium text-secondary">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              checked={updateExisting}
              onChange={(e) => setUpdateExisting(e.target.checked)}
            />
            Update listings that already exist (fills in non-empty columns; claimed and
            owner-verified listings are never changed)
          </label>
        </div>
      </Card>
    </div>
  );
}

function Wizard() {
  const router = useRouter();
  const params = useSearchParams();
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [fields, setFields] = useState<Field[]>([]);
  const [mapping, setMapping] = useState<Mapping>({});
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [excluded, setExcluded] = useState<string[]>([]);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [publish, setPublish] = useState(true);
  const [sourceNote, setSourceNote] = useState('');
  const [progress, setProgress] = useState<Progress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Field[]>('/admin/imports/fields')
      .then(setFields)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401)
          router.replace('/login/?next=/admin/imports/');
        else if (err instanceof ApiError && err.status === 403)
          setError(
            'Your staff account cannot import listings. Ask an administrator for the "listings.import" permission.',
          );
      });
  }, [router]);

  const openDraft = useCallback(
    (d: Draft) => {
      setDraft(d);
      setMapping(d.mapping);
      setAnalysis(null);
      setExcluded([]);
      setError(null);
      setStep(2);
      router.replace(`/admin/imports/?id=${d.id}`);
    },
    [router],
  );

  // Reopen a draft or follow a running import from a link (?id=…).
  const id = params.get('id');
  useEffect(() => {
    if (!id || draft?.id === id || progress?.id === id) return;
    api<Progress & Partial<Draft>>(`/admin/imports/${id}`)
      .then((b) => {
        if (b.status === 'DRAFT' && b.columns) {
          setDraft(b as Draft);
          setMapping(b.mapping ?? {});
          setStep(2);
        } else {
          setProgress(b);
          setStep(6);
        }
      })
      .catch(() => router.replace('/admin/imports/'));
  }, [id, draft?.id, progress?.id, router]);

  // Poll while the import runs.
  useEffect(() => {
    if (step !== 6 || !progress || progress.status !== 'RUNNING') return;
    const t = setTimeout(() => {
      api<Progress>(`/admin/imports/${progress.id}`)
        .then(setProgress)
        .catch(() => undefined);
    }, 1000);
    return () => clearTimeout(t);
  }, [step, progress]);

  const analyze = async (next: number, exclude = excluded) => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      setAnalysis(
        await api<Analysis>(`/admin/imports/${draft.id}/analyze`, {
          method: 'POST',
          json: { mapping, updateExisting, excludedCities: exclude },
        }),
      );
      setStep(next);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not analyse the file.');
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    if (!draft) return;
    setBusy(true);
    setError(null);
    try {
      setProgress(
        await api<Progress>(`/admin/imports/${draft.id}/start`, {
          method: 'POST',
          json: { mapping, updateExisting, excludedCities: excluded, sourceNote, publish },
        }),
      );
      setStep(6);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not start the import.');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    const target = progress?.id ?? draft?.id;
    if (!target) return;
    await api(`/admin/imports/${target}/cancel`, { method: 'POST' }).catch(() => undefined);
    if (progress) setProgress({ ...progress, status: 'CANCELLED' });
    else restart();
  };

  const restart = () => {
    setDraft(null);
    setAnalysis(null);
    setProgress(null);
    setSourceNote('');
    setStep(1);
    router.replace('/admin/imports/');
  };

  const mappedFields = new Set(Object.values(mapping).filter(Boolean));
  const usable = draft?.columns.filter((c) => !c.blocked) ?? [];
  const blocked = draft?.columns.filter((c) => c.blocked) ?? [];
  const r = analysis?.report;
  const back = (n: number) => (
    <Button variant="outline" onClick={() => setStep(n)} disabled={busy}>
      Back
    </Button>
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold text-secondary">Import listings</h1>
        <p className="mt-1 text-muted-foreground">
          Add doctors, clinics and hospitals from a CSV, Excel file or Google Sheet, with duplicate
          checks, city choices and column matching. Only facts are imported: never ratings, reviews,
          photos or emails.
        </p>
      </header>

      <Stepper step={step} />
      <FormError message={error} />

      {step === 1 && (
        <UploadStep
          onDraft={openDraft}
          updateExisting={updateExisting}
          setUpdateExisting={setUpdateExisting}
        />
      )}

      {step === 2 && draft && (
        <Panel
          title="Analyze"
          actions={<span className="text-sm text-muted-foreground">{draft.fileName}</span>}
        >
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Rows" value={draft.rowCount.toLocaleString('en-IN')} />
            <Stat label="Columns" value={draft.columns.length} />
            <Stat label="Matched automatically" value={Object.keys(draft.mapping).length} />
            <Stat label="Left out" value={blocked.length} />
          </div>
          <p className="mt-4 text-sm">
            Looks like:{' '}
            <strong className="text-secondary">
              {SOURCE_TEXT[draft.sourceKind] ?? draft.sourceKind}
            </strong>
          </p>
          {draft.alreadyImportedAt && (
            <p className="mt-3 flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              This exact file was already imported on {formatDateString(draft.alreadyImportedAt)}.
              Importing it again only adds rows that are new; nothing is duplicated.
            </p>
          )}
          {blocked.length > 0 && (
            <div className="mt-4">
              <p className="text-sm font-semibold text-secondary">
                These columns are always left out:
              </p>
              <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                {blocked.map((c) => (
                  <li key={c.header}>
                    <span className="font-mono text-secondary">{c.header}</span>: {c.blocked}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="mt-6 flex justify-between gap-3">
            <Button variant="outline" onClick={() => void cancel()}>
              Start over
            </Button>
            <Button onClick={() => setStep(3)}>Continue to column mapping</Button>
          </div>
        </Panel>
      )}

      {step === 3 && draft && (
        <Panel title="Column mapping">
          <p className="mb-4 text-sm text-muted-foreground">
            Choose which DoctorDM field each column fills. <strong>Name</strong> and an{' '}
            <strong>address or PIN code</strong> are needed. A row is a doctor when its type says
            doctor, or when it has a practice name, qualifications or a registration number.
          </p>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Column in your file</th>
                  <th className="px-3 py-2">Example values</th>
                  <th className="px-3 py-2">DoctorDM field</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {usable.map((c) => (
                  <tr key={c.header}>
                    <td className="px-3 py-2 font-mono text-secondary">
                      {c.header}
                      <span className="block font-sans text-xs text-muted-foreground">
                        {c.filled.toLocaleString('en-IN')} of{' '}
                        {draft.rowCount.toLocaleString('en-IN')} filled
                      </span>
                    </td>
                    <td className="max-w-xs px-3 py-2 text-xs text-muted-foreground">
                      {c.samples.map((s) => (
                        <span key={s} className="block truncate">
                          {s}
                        </span>
                      ))}
                    </td>
                    <td className="px-3 py-2">
                      <select
                        className={cn(inputCls, 'mt-0 h-10 min-w-56')}
                        value={mapping[c.header] ?? ''}
                        onChange={(e) => setMapping((m) => ({ ...m, [c.header]: e.target.value }))}
                      >
                        <option value="">Don&apos;t import</option>
                        {fields.map((f) => (
                          <option
                            key={f.key}
                            value={f.key}
                            disabled={mappedFields.has(f.key) && mapping[c.header] !== f.key}
                          >
                            {f.label}
                            {f.required ? ' (required)' : ''}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-6 flex justify-between gap-3">
            {back(2)}
            <Button disabled={busy} onClick={() => void analyze(4)}>
              {busy && <Loader2 className="size-4 animate-spin" />} Check duplicates & cities
            </Button>
          </div>
        </Panel>
      )}

      {step === 4 && analysis && r && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <Stat label="New" value={r.outcomes.CREATED ?? 0} tone="text-emerald-700" />
            <Stat label="Already listed" value={r.outcomes.MATCHED_EXISTING ?? 0} />
            <Stat
              label="Will update"
              value={r.outcomes.UPDATED_EXISTING ?? 0}
              tone="text-primary"
            />
            <Stat label="Repeats in file" value={r.outcomes.DUPLICATE_IN_BATCH ?? 0} />
            <Stat label="Skipped" value={r.outcomes.SKIPPED ?? 0} />
          </div>
          <Panel
            title={`Duplicates (${analysis.duplicates.length}${analysis.duplicates.length === 200 ? '+' : ''})`}
          >
            <p className="mb-3 text-sm text-muted-foreground">
              Rows that match a listing already on DoctorDM, or an earlier row of this file. They
              never create a second listing.{' '}
              {updateExisting
                ? 'You chose to update existing listings: unclaimed ones take the new values; claimed and owner-verified ones are never changed.'
                : 'Existing listings only gain missing details (an empty phone or website).'}
              {analysis.protectedMatches > 0 &&
                ` ${analysis.protectedMatches} match owner-managed listings and are left exactly as they are.`}
            </p>
            <RowsTable rows={analysis.duplicates} showMatch />
          </Panel>
          <Panel title={`Cities (${analysis.cities.length})`}>
            <p className="mb-3 text-sm text-muted-foreground">
              Untick a city to leave its rows out of this import. Cities marked new are added to
              DoctorDM.
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {analysis.cities.map((c) => (
                <label
                  key={c.key}
                  className="flex items-center gap-3 rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted"
                >
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--primary)]"
                    checked={!excluded.includes(c.key)}
                    onChange={(e) =>
                      setExcluded((x) =>
                        e.target.checked ? x.filter((k) => k !== c.key) : [...x, c.key],
                      )
                    }
                  />
                  <span className="flex-1">
                    <span className="font-medium text-secondary">{c.name}</span>
                    <span className="text-muted-foreground">, {c.stateName}</span>
                  </span>
                  {c.isNew && (
                    <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary">
                      new
                    </span>
                  )}
                  <span className="text-xs text-muted-foreground">{c.rows}</span>
                </label>
              ))}
            </div>
          </Panel>
          <div className="flex justify-between gap-3">
            {back(3)}
            <Button disabled={busy} onClick={() => void analyze(5)}>
              {busy && <Loader2 className="size-4 animate-spin" />} Preview import
            </Button>
          </div>
        </div>
      )}

      {step === 5 && analysis && r && draft && (
        <div className="space-y-6">
          <Panel title="Preview & confirm">
            <div className="grid gap-3 sm:grid-cols-4">
              <Stat label="Rows" value={r.rows.toLocaleString('en-IN')} />
              <Stat label="New listings" value={r.outcomes.CREATED ?? 0} tone="text-emerald-700" />
              <Stat label="Updated" value={r.outcomes.UPDATED_EXISTING ?? 0} tone="text-primary" />
              <Stat label="Skipped" value={(r.outcomes.SKIPPED ?? 0) + (r.outcomes.ERROR ?? 0)} />
            </div>
            <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div>
                <p className="font-semibold text-secondary">New by type</p>
                <ul className="mt-1 text-muted-foreground">
                  {Object.entries(r.created.byType).map(([t, n]) => (
                    <li key={t}>
                      {TYPE_TEXT[t] ?? t}: {n}
                    </li>
                  ))}
                  {!Object.keys(r.created.byType).length && <li>None</li>}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-secondary">Skipped because</p>
                <ul className="mt-1 text-muted-foreground">
                  {Object.entries(r.skipReasons).map(([k, n]) => (
                    <li key={k}>
                      {SKIP_TEXT[k] ?? k}: {n}
                    </li>
                  ))}
                  {!Object.keys(r.skipReasons).length && <li>Nothing skipped</li>}
                </ul>
              </div>
            </div>
            {r.duplicateCandidates > 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                {r.duplicateCandidates} new listings have a very similar name to another at the same
                PIN code. They are imported and queued for staff to merge or keep.
              </p>
            )}
          </Panel>
          <Panel title={`First ${analysis.preview.length} rows`}>
            <RowsTable rows={analysis.preview} />
          </Panel>
          <Panel title="Confirm">
            <div className="space-y-4">
              <label className="block text-sm font-medium text-secondary">
                Where does this data come from?
                <input
                  className={inputCls}
                  maxLength={300}
                  placeholder="e.g. Google Maps export for Pune clinics, December 2026"
                  value={sourceNote}
                  onChange={(e) => setSourceNote(e.target.value)}
                />
                <span className="mt-1 block text-xs font-normal text-muted-foreground">
                  Saved with the import so every listing can be traced to its source.
                </span>
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-secondary">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--primary)]"
                  checked={publish}
                  onChange={(e) => setPublish(e.target.checked)}
                />
                Show new listings on the public site straight away (untick to keep them hidden for
                review)
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-secondary">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--primary)]"
                  checked={updateExisting}
                  onChange={(e) => {
                    setUpdateExisting(e.target.checked);
                    void (async () => {
                      setBusy(true);
                      try {
                        setAnalysis(
                          await api<Analysis>(`/admin/imports/${draft.id}/analyze`, {
                            method: 'POST',
                            json: {
                              mapping,
                              updateExisting: e.target.checked,
                              excludedCities: excluded,
                            },
                          }),
                        );
                      } finally {
                        setBusy(false);
                      }
                    })();
                  }}
                />
                Update listings that already exist (claimed and owner-verified listings are never
                changed)
              </label>
            </div>
            <div className="mt-6 flex justify-between gap-3">
              {back(4)}
              <Button disabled={busy || sourceNote.trim().length < 3} onClick={() => void start()}>
                {busy && <Loader2 className="size-4 animate-spin" />} Import{' '}
                {r.rows.toLocaleString('en-IN')} rows
              </Button>
            </div>
          </Panel>
        </div>
      )}

      {step === 6 && progress && (
        <Panel
          title="Progress"
          actions={<span className="text-sm text-muted-foreground">{progress.fileName}</span>}
        >
          {(() => {
            const pct = progress.rowCount
              ? Math.round((progress.processedRows / progress.rowCount) * 100)
              : 0;
            const s = progress.stats;
            const running = progress.status === 'RUNNING';
            return (
              <div className="space-y-5">
                <div>
                  <div className="mb-2 flex justify-between text-sm">
                    <span className="font-medium text-secondary">
                      {running
                        ? progress.active
                          ? 'Importing…'
                          : 'Paused: the server restarted during this import'
                        : progress.status === 'COMPLETED'
                          ? 'Import complete'
                          : progress.status === 'CANCELLED'
                            ? 'Import stopped'
                            : 'Import failed'}
                    </span>
                    <span className="text-muted-foreground">
                      {progress.processedRows.toLocaleString('en-IN')} of{' '}
                      {progress.rowCount.toLocaleString('en-IN')} rows
                    </span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        'h-full rounded-full bg-primary transition-all',
                        running && 'animate-pulse',
                      )}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
                {progress.error && <FormError message={progress.error} />}
                {s && (
                  <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                    <Stat label="New" value={s.outcomes.CREATED ?? 0} tone="text-emerald-700" />
                    <Stat label="Doctors added" value={s.created.doctors ?? 0} />
                    <Stat label="Already listed" value={s.outcomes.MATCHED_EXISTING ?? 0} />
                    <Stat
                      label="Updated"
                      value={s.outcomes.UPDATED_EXISTING ?? 0}
                      tone="text-primary"
                    />
                    <Stat label="Repeats" value={s.outcomes.DUPLICATE_IN_BATCH ?? 0} />
                    <Stat
                      label="Skipped"
                      value={(s.outcomes.SKIPPED ?? 0) + (s.outcomes.ERROR ?? 0)}
                    />
                  </div>
                )}
                <div className="flex flex-wrap gap-3">
                  {running && progress.active && (
                    <Button variant="outline" onClick={() => void cancel()}>
                      Stop import
                    </Button>
                  )}
                  {running && !progress.active && (
                    <Button
                      onClick={() =>
                        void api<Progress>(`/admin/imports/${progress.id}/resume`, {
                          method: 'POST',
                        }).then(setProgress)
                      }
                    >
                      Resume
                    </Button>
                  )}
                  {!running && <Button onClick={restart}>Import another file</Button>}
                  <Button variant="outline" asChild>
                    <Link href={`/admin/imports/history/?id=${progress.id}`}>See every row</Link>
                  </Button>
                  <Button variant="ghost" asChild>
                    <Link href="/admin/listings/">All listings</Link>
                  </Button>
                </div>
              </div>
            );
          })()}
        </Panel>
      )}
    </div>
  );
}

export default function AdminImportsPage() {
  return (
    <Suspense>
      <Wizard />
    </Suspense>
  );
}
