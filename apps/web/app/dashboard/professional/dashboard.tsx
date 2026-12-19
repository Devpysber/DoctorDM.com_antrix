'use client';

import { VERIFICATION_LABEL_TEXT, type VerificationLabel } from '@doctordm/shared';
import { Button, Card, VerificationBadge } from '@doctordm/ui';
import {
  BadgeCheck,
  Building2,
  FilePenLine,
  History,
  LayoutDashboard,
  Plus,
  Trash2,
  UserRound,
} from 'lucide-react';
import Link from 'next/link';
import { InviteBanner } from '@/components/invite-banner';
import { useRouter } from 'next/navigation';
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { PlanNavLinks } from '@/components/plans/plan-pages';
import { ChangeStatus } from '@/components/change-status';
import { Field, FormError, Select, TextInput, inputCls } from '@/components/form';
import { ApiError, api, fieldErrors, getMe } from '@/lib/client-api';
import { formatDateString, formatHours, professionalHref, splitSampleName } from '@/lib/format';
import { changeFieldText, changeValueText } from '@/lib/profile-changes';
import { OnboardingChecklist, onboardingPercent, onboardingSteps } from './onboarding-checklist';

type Mine = { id: string; slug: string; fullName: string; role: string };
type Change = {
  id: string;
  fieldPath: string;
  oldValue: unknown;
  newValue: unknown;
  reason: string | null;
  status: string;
  decisionNote: string | null;
  createdAt: string;
  reviewedAt: string | null;
  requestedBy?: string;
};
type Overview = {
  role: 'OWNER' | 'MANAGER';
  profile: {
    id: string;
    slug: string;
    fullName: string;
    professionalTitle: string | null;
    about: string | null;
    onlineConsultModes: string[];
    onlineConsultUrl: string | null;
    category: string;
    verificationLabel: VerificationLabel;
    isSample: boolean;
    lastVerifiedAt: string | null;
  };
  registrations: {
    id: string;
    authority: string;
    registrationNumber: string;
    lastCheck: { result: string; checkedAt: string; expiresAt: string | null } | null;
  }[];
  qualifications: {
    id: string;
    name: string;
    fullName: string;
    awardingInstitution: string | null;
    completionYear: number | null;
    verificationStatus: string;
  }[];
  specialties: { name: string; isPrimary: boolean }[];
  affiliations: {
    id: string;
    institution: { name: string; slug: string; type: string };
    branch: string | null;
    role: string | null;
    status: string;
    consultationHours: unknown;
  }[];
  missing: string[];
  changes: Change[];
};

const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'profile', label: 'My profile', icon: UserRound },
  { id: 'verification', label: 'Verification', icon: BadgeCheck },
  { id: 'practice', label: 'Practice information', icon: Building2 },
  { id: 'corrections', label: 'Corrections and additions', icon: FilePenLine },
  { id: 'history', label: 'Change history', icon: History },
];

export function ProfessionalDashboard() {
  const router = useRouter();
  const [mine, setMine] = useState<Mine[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void getMe().then(async (me) => {
      if (!me) return router.replace('/login/?next=/dashboard/professional/');
      const list = await api<Mine[]>('/me/professionals');
      setMine(list);
      setSelected(list[0]?.id ?? null);
    });
  }, [router]);

  const load = useCallback(async () => {
    if (!selected) return;
    setData(await api<Overview>(`/me/professionals/${selected}`));
  }, [selected]);

  useEffect(() => {
    void load();
  }, [load]);

  const done = useCallback(
    async (message: string) => {
      setNotice(message);
      await load();
    },
    [load],
  );

  if (mine === null || (selected && !data)) return <Card className="h-64 animate-pulse bg-muted" />;

  if (mine.length === 0)
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        <h1 className="text-2xl font-bold">You do not manage a profile yet</h1>
        <p className="mt-2 text-muted-foreground">
          Claim your existing profile, or apply for a new listing if you are not on DoctorDM yet.
          Once our team approves it, your dashboard appears here.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href="/claim-profile/">Claim your profile</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/claim-profile/new/">Get listed</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/account/">My account</Link>
          </Button>
        </div>
      </Card>
    );

  const d = data!;
  const { name, isSample } = splitSampleName(d.profile.fullName);
  const pending = d.changes.filter((c) => c.status === 'PENDING');
  const steps = onboardingSteps({ ...d.profile, ...d });

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <nav className="hidden lg:block" aria-label="Dashboard">
        <div className="sticky top-24 space-y-1">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Professional dashboard
          </p>
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-secondary hover:bg-primary-soft hover:text-primary"
            >
              <s.icon className="size-4" aria-hidden />
              {s.label}
            </a>
          ))}
          <div className="my-2 border-t border-border" />
          <PlanNavLinks kind="professional" id={selected!} />
        </div>
      </nav>

      <div className="min-w-0 space-y-8">
        <header id="overview" className="scroll-mt-24">
          {mine.length > 1 && (
            <Select
              aria-label="Profile"
              className="mb-4 max-w-sm"
              value={selected ?? ''}
              onChange={(e) => {
                setData(null);
                setSelected(e.target.value);
              }}
            >
              {mine.map((m) => (
                <option key={m.id} value={m.id}>
                  {splitSampleName(m.fullName).name}
                </option>
              ))}
            </Select>
          )}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">
                {d.role === 'OWNER' ? 'You own this profile' : 'You manage this profile'}
                {isSample && ' · Sample profile'}
              </p>
              <h1 className="text-3xl font-bold">{name}</h1>
              <p className="mt-1 text-muted-foreground">
                {d.profile.professionalTitle ?? d.profile.category}
              </p>
            </div>
            <div className="flex gap-2">
              <Button asChild variant="outline">
                <Link href={professionalHref(d.profile.slug)}>View public profile</Link>
              </Button>
              <Button asChild variant="outline" className="lg:hidden">
                <Link href={`/dashboard/professional/enquiries/?id=${d.profile.id}`}>
                  Enquiries and Pro
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link href="/account/">My account</Link>
              </Button>
            </div>
          </div>
        </header>

        <InviteBanner peer />

        {notice && (
          <p
            role="status"
            className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {notice}
          </p>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Profile status">
            <VerificationBadge label={d.profile.verificationLabel} />
          </Stat>
          <Stat label="Changes waiting for review">
            <span className="text-2xl font-bold">{pending.length}</span>
          </Stat>
          <Stat label="Profile completeness">
            <span className="text-2xl font-bold">{onboardingPercent(steps)}%</span>
          </Stat>
        </div>

        <OnboardingChecklist steps={steps} />

        <Section
          id="profile"
          title="My profile"
          intro="These details appear on your public profile straight away."
        >
          <DetailsForm data={d} onDone={done} />
        </Section>

        <Section
          id="verification"
          title="Verification"
          intro="What our team has checked. Verification confirms registration details only; it is not an endorsement of clinical skill."
        >
          <div className="space-y-3">
            {d.registrations.map((r) => (
              <div key={r.id} className="rounded-lg border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">
                    {r.authority} registration{' '}
                    <span className="font-mono text-sm text-muted-foreground">
                      {r.registrationNumber}
                    </span>
                  </p>
                  <span className="text-sm">
                    {r.lastCheck
                      ? r.lastCheck.result === 'CONFIRMED'
                        ? 'Checked against the register'
                        : `Last check: ${r.lastCheck.result.toLowerCase().replace(/_/g, ' ')}`
                      : 'Not checked yet'}
                  </span>
                </div>
                {r.lastCheck && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Checked {formatDateString(r.lastCheck.checkedAt)}
                    {r.lastCheck.expiresAt &&
                      ` · Next check due ${formatDateString(r.lastCheck.expiresAt)}`}
                  </p>
                )}
              </div>
            ))}
            <div className="rounded-lg border border-border p-4">
              <p className="font-medium">Qualifications</p>
              {d.qualifications.length === 0 ? (
                <p className="mt-1 text-sm text-muted-foreground">None listed yet.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm">
                  {d.qualifications.map((q) => (
                    <li key={q.id} className="flex flex-wrap justify-between gap-2">
                      <span>
                        <strong>{q.name}</strong>
                        {[q.awardingInstitution, q.completionYear].filter(Boolean).length > 0 &&
                          ` · ${[q.awardingInstitution, q.completionYear].filter(Boolean).join(', ')}`}
                      </span>
                      <span className="text-muted-foreground">
                        {q.verificationStatus === 'VERIFIED' ? 'Verified' : 'Listed as submitted'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Public label: {VERIFICATION_LABEL_TEXT[d.profile.verificationLabel]}. Changing your
              name or adding a qualification goes to our team for review first.
            </p>
          </div>
        </Section>

        <Section
          id="practice"
          title="Practice information"
          intro="Where you practise and when patients can see you. Hours update on your profile straight away."
        >
          <OnlineConsultationForm data={d} onDone={done} />
          {d.affiliations.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hospital or clinic yet. Add one under Corrections and additions.
            </p>
          ) : (
            <div className="space-y-4">
              {d.affiliations.map((a) => (
                <HoursEditor key={a.id} profileId={d.profile.id} affiliation={a} onDone={done} />
              ))}
              <p className="text-xs text-muted-foreground">
                Clinic address and phone numbers are managed on the clinic&apos;s own page.
              </p>
            </div>
          )}
        </Section>

        <Section
          id="corrections"
          title="Corrections and additions"
          intro="These changes affect verified or trusted details, so our team reviews them before they appear."
        >
          <div className="grid gap-4 xl:grid-cols-3">
            <NameForm data={d} onDone={done} />
            <QualificationForm
              profileId={d.profile.id}
              onDone={done}
              disabled={d.role !== 'OWNER'}
            />
            <AffiliationForm profileId={d.profile.id} onDone={done} />
          </div>
        </Section>

        <Section
          id="history"
          title="Change history"
          intro="Every change to your profile, with who asked and what was decided."
        >
          <ChangeHistory profileId={d.profile.id} changes={d.changes} onDone={done} />
        </Section>
      </div>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-muted-foreground">{label}</p>
      <div className="mt-2">{children}</div>
    </Card>
  );
}

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro: string;
  children: ReactNode;
}) {
  return (
    <Card id={id} className="scroll-mt-24 p-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{intro}</p>
      <div className="mt-5">{children}</div>
    </Card>
  );
}

function useSubmit(onDone: (m: string) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  async function run(fn: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError(null);
    setFields({});
    try {
      await fn();
      await onDone(message);
      return true;
    } catch (e) {
      setFields(fieldErrors(e));
      setError(e instanceof ApiError ? e.message : 'Something went wrong.');
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, fields, run };
}

function DetailsForm({ data, onDone }: { data: Overview; onDone: (m: string) => Promise<void> }) {
  const [title, setTitle] = useState(data.profile.professionalTitle ?? '');
  const [about, setAbout] = useState(data.profile.about ?? '');
  const { busy, error, fields, run } = useSubmit(onDone);

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        api(`/me/professionals/${data.profile.id}/details`, {
          method: 'PATCH',
          json: { professionalTitle: title, about },
        }),
      'Your profile details were saved.',
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field
        label="Professional title"
        hint='For example "Consultant Cardiologist".'
        error={fields.professionalTitle}
      >
        <TextInput value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field
        label="About your practice"
        hint={`${about.length}/2000 characters`}
        error={fields.about}
      >
        <textarea
          className={`${inputCls} h-36 py-2`}
          value={about}
          maxLength={2000}
          onChange={(e) => setAbout(e.target.value)}
        />
      </Field>
      <FormError message={error} />
      <Button type="submit" disabled={busy}>
        {busy ? 'Saving…' : 'Save details'}
      </Button>
    </form>
  );
}

const CONSULT_MODES = [
  { value: 'VIDEO', label: 'Video' },
  { value: 'PHONE', label: 'Phone' },
  { value: 'CHAT', label: 'Chat' },
] as const;

/** Online consultation is listed as a fact; patients book through the doctor's own service. */
function OnlineConsultationForm({
  data,
  onDone,
}: {
  data: Overview;
  onDone: (m: string) => Promise<void>;
}) {
  const [modes, setModes] = useState<string[]>(data.profile.onlineConsultModes);
  const [url, setUrl] = useState(data.profile.onlineConsultUrl ?? '');
  const { busy, error, fields, run } = useSubmit(onDone);
  const verified = data.profile.verificationLabel === 'REGISTRATION_VERIFIED';

  function toggle(mode: string) {
    setModes((m) => (m.includes(mode) ? m.filter((x) => x !== mode) : [...m, mode]));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        api(`/me/professionals/${data.profile.id}/online-consultation`, {
          method: 'PUT',
          json: { modes, bookingUrl: url },
        }),
      modes.length
        ? 'Your online consultation details were saved.'
        : 'Online consultation was removed from your profile.',
    );
  }

  return (
    <form onSubmit={submit} className="mb-6 space-y-4 rounded-lg border border-border p-4">
      <div>
        <p className="font-medium">Online consultation</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Tell patients if you consult online through your own service. DoctorDM shows this on your
          profile with a link to your booking page. We do not host, arrange or take payment for
          consultations.
        </p>
      </div>
      <fieldset>
        <legend className="text-sm font-medium text-secondary">I consult online by</legend>
        <div className="mt-2 flex flex-wrap gap-4">
          {CONSULT_MODES.map((m) => (
            <label key={m.value} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={modes.includes(m.value)}
                onChange={() => toggle(m.value)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              {m.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field
        label="Your booking page (optional)"
        hint="A full https:// link to the page where patients book with you."
        error={fields.bookingUrl}
      >
        <TextInput
          type="url"
          inputMode="url"
          placeholder="https://"
          value={url}
          maxLength={300}
          disabled={modes.length === 0}
          onChange={(e) => setUrl(e.target.value)}
        />
      </Field>
      {!verified && modes.length > 0 && (
        <p className="text-xs text-muted-foreground">
          This appears on your public profile once your registration is verified.
        </p>
      )}
      <FormError message={error} />
      <Button type="submit" variant="outline" disabled={busy}>
        {busy ? 'Saving…' : 'Save online consultation'}
      </Button>
    </form>
  );
}

type HoursRow = { days: string; hours: string };

function toRows(value: unknown): HoursRow[] {
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value as Record<string, unknown>)
    .filter(([k]) => k !== 'open24x7')
    .map(([days, hours]) => ({ days, hours: String(hours) }));
}

function HoursEditor({
  profileId,
  affiliation,
  onDone,
}: {
  profileId: string;
  affiliation: Overview['affiliations'][number];
  onDone: (m: string) => Promise<void>;
}) {
  const [rows, setRows] = useState<HoursRow[]>(() => toRows(affiliation.consultationHours));
  const [editing, setEditing] = useState(false);
  const { busy, error, run } = useSubmit(onDone);
  const shown = formatHours(affiliation.consultationHours);

  async function save() {
    const ok = await run(
      () =>
        api(`/me/professionals/${profileId}/affiliations/${affiliation.id}/hours`, {
          method: 'PUT',
          json: { hours: rows.filter((r) => r.days && r.hours) },
        }),
      `Consultation hours at ${affiliation.institution.name} were saved.`,
    );
    if (ok) setEditing(false);
  }

  return (
    <div className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{splitSampleName(affiliation.institution.name).name}</p>
          <p className="text-sm text-muted-foreground">
            {[affiliation.role, affiliation.branch].filter(Boolean).join(' · ') ||
              'Practice location'}
            {affiliation.status === 'PROPOSED_BY_PROFESSIONAL' && ' · Waiting for confirmation'}
          </p>
        </div>
        {affiliation.status === 'PROPOSED_BY_INSTITUTION' ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">
              This clinic says you practise here.
            </span>
            {(['confirm', 'decline'] as const).map((action) => (
              <Button
                key={action}
                size="sm"
                variant={action === 'confirm' ? 'default' : 'outline'}
                disabled={busy}
                onClick={() =>
                  void run(
                    () =>
                      api(
                        `/me/professionals/${profileId}/affiliations/${affiliation.id}/${action}`,
                        { method: 'POST' },
                      ),
                    action === 'confirm'
                      ? `${affiliation.institution.name} is now on your profile.`
                      : 'You declined the request.',
                  )
                }
              >
                {action === 'confirm' ? 'Confirm' : 'Decline'}
              </Button>
            ))}
          </div>
        ) : (
          !editing && (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              {shown.length ? 'Edit hours' : 'Add hours'}
            </Button>
          )
        )}
      </div>
      {!editing ? (
        <p className="mt-2 text-sm">{shown.length ? shown.join(' · ') : 'No hours added yet.'}</p>
      ) : (
        <div className="mt-3 space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <TextInput
                aria-label="Days"
                className="mt-0 w-36"
                placeholder="mon-fri"
                value={r.days}
                onChange={(e) =>
                  setRows(rows.map((x, j) => (j === i ? { ...x, days: e.target.value } : x)))
                }
              />
              <TextInput
                aria-label="Hours"
                className="mt-0 w-40"
                placeholder="10:00-14:00"
                value={r.hours}
                onChange={(e) =>
                  setRows(rows.map((x, j) => (j === i ? { ...x, hours: e.target.value } : x)))
                }
              />
              <Button
                size="sm"
                variant="ghost"
                aria-label="Remove row"
                onClick={() => setRows(rows.filter((_, j) => j !== i))}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">
            Days: mon, tue… or a range like mon-fri. Hours: 24-hour time like 10:00-14:00, or
            &quot;closed&quot;.
          </p>
          <FormError message={error} />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setRows([...rows, { days: '', hours: '' }])}
              disabled={rows.length >= 7}
            >
              <Plus className="size-4" /> Add row
            </Button>
            <Button size="sm" onClick={() => void save()} disabled={busy}>
              {busy ? 'Saving…' : 'Save hours'}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function RequestCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <h3 className="font-semibold">{title}</h3>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  );
}

function NameForm({ data, onDone }: { data: Overview; onDone: (m: string) => Promise<void> }) {
  const [fullName, setFullName] = useState('');
  const [reason, setReason] = useState('');
  const { busy, error, fields, run } = useSubmit(onDone);
  const disabled = data.role !== 'OWNER';

  async function submit(e: FormEvent) {
    e.preventDefault();
    const ok = await run(
      () =>
        api(`/me/professionals/${data.profile.id}/change-requests`, {
          method: 'POST',
          json: { kind: 'NAME', fullName, reason },
        }),
      'Your name correction was sent for review.',
    );
    if (ok) {
      setFullName('');
      setReason('');
    }
  }

  return (
    <RequestCard title="Correct your name">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Name as on your registration" error={fields.fullName}>
          <TextInput
            value={fullName}
            disabled={disabled}
            placeholder={splitSampleName(data.profile.fullName).name}
            onChange={(e) => setFullName(e.target.value)}
          />
        </Field>
        <Field label="Why it should change" error={fields.reason}>
          <TextInput
            value={reason}
            disabled={disabled}
            onChange={(e) => setReason(e.target.value)}
          />
        </Field>
        <FormError message={disabled ? 'Only the profile owner can request this.' : error} />
        <Button type="submit" size="sm" disabled={busy || disabled}>
          Send for review
        </Button>
      </form>
    </RequestCard>
  );
}

function QualificationForm({
  profileId,
  onDone,
  disabled,
}: {
  profileId: string;
  onDone: (m: string) => Promise<void>;
  disabled: boolean;
}) {
  const [options, setOptions] = useState<{ id: string; name: string; abbreviation: string }[]>([]);
  const [qualificationId, setQualificationId] = useState('');
  const [awardingInstitution, setAwardingInstitution] = useState('');
  const [completionYear, setCompletionYear] = useState('');
  const { busy, error, fields, run } = useSubmit(onDone);

  useEffect(() => {
    void api<{ qualifications: typeof options }>(`/me/professionals/${profileId}/options`).then(
      (r) => setOptions(r.qualifications),
    );
  }, [profileId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const ok = await run(
      () =>
        api(`/me/professionals/${profileId}/change-requests`, {
          method: 'POST',
          json: {
            kind: 'QUALIFICATION_ADD',
            qualificationId,
            awardingInstitution: awardingInstitution || undefined,
            completionYear: completionYear || undefined,
          },
        }),
      'Your qualification was sent for review.',
    );
    if (ok) {
      setQualificationId('');
      setAwardingInstitution('');
      setCompletionYear('');
    }
  }

  return (
    <RequestCard title="Add a qualification">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Qualification" error={fields.qualificationId}>
          <Select
            value={qualificationId}
            disabled={disabled}
            onChange={(e) => setQualificationId(e.target.value)}
            required
          >
            <option value="">Choose…</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.abbreviation} – {o.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Awarded by (optional)">
          <TextInput
            value={awardingInstitution}
            disabled={disabled}
            onChange={(e) => setAwardingInstitution(e.target.value)}
          />
        </Field>
        <Field label="Year completed (optional)" error={fields.completionYear}>
          <TextInput
            inputMode="numeric"
            value={completionYear}
            disabled={disabled}
            onChange={(e) => setCompletionYear(e.target.value)}
          />
        </Field>
        <FormError message={disabled ? 'Only the profile owner can request this.' : error} />
        <Button type="submit" size="sm" disabled={busy || disabled}>
          Send for review
        </Button>
      </form>
    </RequestCard>
  );
}

function AffiliationForm({
  profileId,
  onDone,
}: {
  profileId: string;
  onDone: (m: string) => Promise<void>;
}) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<{ id: string; name: string; type: string }[]>([]);
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(null);
  const [role, setRole] = useState('');
  const { busy, error, run } = useSubmit(onDone);

  useEffect(() => {
    if (picked || q.trim().length < 2) return setResults([]);
    const t = setTimeout(() => {
      void api<{ institutions: typeof results }>(
        `/me/professionals/${profileId}/options?q=${encodeURIComponent(q)}`,
      ).then((r) => setResults(r.institutions));
    }, 250);
    return () => clearTimeout(t);
  }, [q, picked, profileId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!picked) return;
    let sentTo = 'STAFF';
    const ok = await run(
      async () => {
        const r = await api<{ sentTo?: string }>(`/me/professionals/${profileId}/change-requests`, {
          method: 'POST',
          json: { kind: 'AFFILIATION_ADD', institutionId: picked.id, role: role || undefined },
        });
        sentTo = r.sentTo ?? 'STAFF';
      },
      `${splitSampleName(picked.name).name} was sent for review.`,
    );
    if (ok && sentTo === 'INSTITUTION')
      await onDone(
        `${splitSampleName(picked.name).name} manages its own listing, so we asked the clinic to confirm.`,
      );
    if (ok) {
      setPicked(null);
      setQ('');
      setRole('');
    }
  }

  return (
    <RequestCard title="Add a hospital or clinic">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Search by name">
          <TextInput
            value={picked ? splitSampleName(picked.name).name : q}
            placeholder="Type at least 2 letters"
            onChange={(e) => {
              setPicked(null);
              setQ(e.target.value);
            }}
          />
        </Field>
        {results.length > 0 && (
          <ul className="max-h-48 overflow-auto rounded-md border border-border">
            {results.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-primary-soft"
                  onClick={() => {
                    setPicked(r);
                    setResults([]);
                  }}
                >
                  {splitSampleName(r.name).name}
                </button>
              </li>
            ))}
          </ul>
        )}
        <Field label="Your role (optional)">
          <TextInput
            value={role}
            placeholder="Visiting consultant"
            onChange={(e) => setRole(e.target.value)}
          />
        </Field>
        <FormError message={error} />
        <Button type="submit" size="sm" disabled={busy || !picked}>
          Send for review
        </Button>
      </form>
    </RequestCard>
  );
}

function ChangeHistory({
  profileId,
  changes,
  onDone,
}: {
  profileId: string;
  changes: Change[];
  onDone: (m: string) => Promise<void>;
}) {
  const { run } = useSubmit(onDone);
  if (changes.length === 0) return <p className="text-sm text-muted-foreground">No changes yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="py-2 pr-4 font-semibold">Change</th>
            <th className="py-2 pr-4 font-semibold">Before</th>
            <th className="py-2 pr-4 font-semibold">After</th>
            <th className="py-2 pr-4 font-semibold">Requested</th>
            <th className="py-2 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {changes.map((c) => (
            <tr key={c.id} className="align-top">
              <td className="py-3 pr-4 font-medium">{changeFieldText(c.fieldPath)}</td>
              <td className="max-w-48 py-3 pr-4 text-muted-foreground">
                {changeValueText(c.oldValue)}
              </td>
              <td className="max-w-56 py-3 pr-4">{changeValueText(c.newValue)}</td>
              <td className="whitespace-nowrap py-3 pr-4 text-muted-foreground">
                {formatDateString(c.createdAt)}
                {c.requestedBy && <span className="block text-xs">{c.requestedBy}</span>}
              </td>
              <td className="py-3">
                <ChangeStatus status={c.status} />
                {c.decisionNote && c.status !== 'APPROVED' && (
                  <p className="mt-1 text-xs text-muted-foreground">{c.decisionNote}</p>
                )}
                {c.status === 'PENDING' && (
                  <button
                    type="button"
                    className="mt-1 block text-xs font-medium text-primary hover:underline"
                    onClick={() =>
                      void run(
                        () =>
                          api(`/me/professionals/${profileId}/change-requests/${c.id}/withdraw`, {
                            method: 'POST',
                          }),
                        'The change was withdrawn.',
                      )
                    }
                  >
                    Withdraw
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
