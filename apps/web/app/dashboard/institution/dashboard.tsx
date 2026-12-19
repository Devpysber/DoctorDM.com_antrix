'use client';

import { VERIFICATION_DISCLAIMER, type VerificationLabel } from '@doctordm/shared';
import { Button, Card, Chip, cn, VerificationBadge } from '@doctordm/ui';
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  Circle,
  Clock,
  FilePenLine,
  History,
  LayoutDashboard,
  Lightbulb,
  MapPin,
  Plus,
  Stethoscope,
  Trash2,
  UserRound,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { InviteBanner } from '@/components/invite-banner';
import { useRouter } from 'next/navigation';
import { type FormEvent, type ReactNode, useCallback, useEffect, useState } from 'react';
import { PlanNavLinks } from '@/components/plans/plan-pages';
import { ChangeStatus } from '@/components/change-status';
import { Field, FormError, Select, TextInput, inputCls } from '@/components/form';
import { ApiError, api, fieldErrors, getMe } from '@/lib/client-api';
import {
  formatDateString,
  formatHours,
  institutionHref,
  institutionTypeText,
  professionalHref,
  scopeText,
  splitSampleName,
} from '@/lib/format';
import { changeFieldText, changeValueText } from '@/lib/profile-changes';

type Mine = { id: string; slug: string; name: string; type: string; role: string };
type Change = {
  id: string;
  fieldPath: string;
  oldValue: unknown;
  newValue: unknown;
  status: string;
  decisionNote: string | null;
  createdAt: string;
  requestedBy?: string;
};
type Branch = {
  id: string;
  name: string;
  isMain: boolean;
  phone: string | null;
  email: string | null;
  operatingHours: unknown;
  address: {
    line1: string;
    line2: string | null;
    locality: string | null;
    city: string;
    state: string;
    postalCode: string;
  } | null;
};
type Doctor = {
  id: string;
  status: 'PROPOSED_BY_PROFESSIONAL' | 'PROPOSED_BY_INSTITUTION' | 'CONFIRMED';
  role: string | null;
  branch: string | null;
  department: string | null;
  professional: {
    id: string;
    slug: string;
    fullName: string;
    title: string;
    verificationLabel: VerificationLabel;
    isClaimed: boolean;
  };
};
type Overview = {
  role: 'OWNER' | 'ADMIN' | 'EDITOR';
  branchScoped: boolean;
  institution: {
    id: string;
    slug: string;
    name: string;
    type: string;
    about: string | null;
    website: string | null;
    verificationLabel: VerificationLabel;
    isSample: boolean;
    updatedAt: string;
  };
  claim: { reference: string; decidedAt: string } | null;
  lastCheck: {
    source: string;
    scope: string[];
    checkedAt: string;
    expiresAt: string | null;
  } | null;
  identifiers: { id: string; label: string; value: string; issuedBy: string | null }[];
  branches: Branch[];
  departments: { id: string; name: string }[];
  facilities: { id: string; name: string }[];
  doctors: Doctor[];
  checklist: { key: string; done: boolean; tip: string }[];
  completeness: number;
  changes: Change[];
};
type Options = {
  departments: { id: string; name: string }[];
  facilities: { id: string; name: string }[];
  professionals: { id: string; fullName: string; title: string }[];
};
type Done = (message: string) => Promise<void>;

const SECTIONS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'profile', label: 'Clinic profile', icon: Building2 },
  { id: 'locations', label: 'Timings and contact', icon: Clock },
  { id: 'services', label: 'Departments and facilities', icon: Stethoscope },
  { id: 'doctors', label: 'Doctors', icon: Users },
  { id: 'verification', label: 'Verification', icon: BadgeCheck },
  { id: 'corrections', label: 'Corrections', icon: FilePenLine },
  { id: 'history', label: 'Change history', icon: History },
];

const ROLE_TEXT = {
  OWNER: 'You own this listing',
  ADMIN: 'You manage this listing',
  EDITOR: 'You edit this listing',
};

export function InstitutionDashboard() {
  const router = useRouter();
  const [mine, setMine] = useState<Mine[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void getMe().then(async (me) => {
      if (!me) return router.replace('/login/?next=/dashboard/institution/');
      const list = await api<Mine[]>('/me/institutions');
      setMine(list);
      setSelected(list[0]?.id ?? null);
    });
  }, [router]);

  const load = useCallback(async () => {
    if (!selected) return;
    setData(await api<Overview>(`/me/institutions/${selected}`));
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
        <Building2 className="mx-auto h-10 w-10 text-primary" />
        <h1 className="mt-4 text-2xl font-bold">You do not manage a clinic or hospital yet</h1>
        <p className="mt-2 text-muted-foreground">
          Find your listing and claim it as an authorised representative. Once our team approves the
          claim, your clinic dashboard appears here.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <Button asChild>
            <Link href="/claim-profile/#clinic">Claim your clinic</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/account/">My account</Link>
          </Button>
        </div>
      </Card>
    );

  const d = data!;
  const { name, isSample } = splitSampleName(d.institution.name);
  const doctorRequests = d.doctors.filter((x) => x.status === 'PROPOSED_BY_PROFESSIONAL');
  const confirmed = d.doctors.filter((x) => x.status === 'CONFIRMED');
  const pendingChanges = d.changes.filter((c) => c.status === 'PENDING');
  const canManageDoctors = d.role !== 'EDITOR';
  const wide = !d.branchScoped;

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <nav className="hidden lg:block" aria-label="Dashboard">
        <div className="sticky top-24 space-y-1">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Clinic dashboard
          </p>
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium text-secondary hover:bg-primary-soft hover:text-primary"
            >
              <s.icon className="size-4" aria-hidden />
              {s.label}
              {s.id === 'doctors' && doctorRequests.length > 0 && (
                <span className="ml-auto rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
                  {doctorRequests.length}
                </span>
              )}
            </a>
          ))}
          <div className="my-2 border-t border-border" />
          <PlanNavLinks kind="institution" id={selected!} />
        </div>
      </nav>

      <div className="min-w-0 space-y-8">
        <header id="overview" className="scroll-mt-24">
          {mine.length > 1 && (
            <Select
              aria-label="Listing"
              className="mb-4 max-w-sm"
              value={selected ?? ''}
              onChange={(e) => {
                setData(null);
                setSelected(e.target.value);
              }}
            >
              {mine.map((m) => (
                <option key={m.id} value={m.id}>
                  {splitSampleName(m.name).name}
                </option>
              ))}
            </Select>
          )}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">
                {ROLE_TEXT[d.role]}
                {d.branchScoped && ' (one location)'}
                {isSample && ' · Sample listing'}
              </p>
              <h1 className="text-3xl font-bold">{name}</h1>
              <p className="mt-1 text-muted-foreground">
                {institutionTypeText(d.institution.type)} ·{' '}
                {[...new Set(d.branches.map((b) => b.address?.city).filter(Boolean))].join(', ')}
              </p>
            </div>
            <div className="flex gap-2">
              <Button asChild variant="outline">
                <Link href={institutionHref(d.institution.type, d.institution.slug)}>
                  View public listing
                </Link>
              </Button>
              <Button asChild variant="outline" className="lg:hidden">
                <Link href={`/dashboard/institution/enquiries/?id=${selected!}`}>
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

        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Stat label="Listing status">
            <VerificationBadge label={d.institution.verificationLabel} />
          </Stat>
          <Stat label="Listing completeness">
            <span className="text-2xl font-bold">{d.completeness}%</span>
            <div className="mt-2 h-1.5 rounded-full bg-muted">
              <div
                className="h-1.5 rounded-full bg-primary"
                style={{ width: `${d.completeness}%` }}
              />
            </div>
          </Stat>
          <Stat label="Doctors listed">
            <span className="text-2xl font-bold">{confirmed.length}</span>
          </Stat>
          <Stat label="Waiting for you or our team">
            <span className="text-2xl font-bold">
              {doctorRequests.length + pendingChanges.length}
            </span>
          </Stat>
        </div>

        <ProfileTips checklist={d.checklist} />

        <Section
          id="profile"
          title="Clinic profile"
          intro="Factual information about your clinic. It appears on your public listing straight away."
        >
          {wide ? (
            <DetailsForm data={d} onDone={done} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Your access covers one location. Ask the listing owner to update these details.
            </p>
          )}
        </Section>

        <Section
          id="locations"
          title="Timings and contact"
          intro="Opening hours and official contact details for each location. Changes go live straight away; an address change is checked by our team first."
        >
          <div className="space-y-4">
            {d.branches.map((b) => (
              <BranchCard key={b.id} institutionId={d.institution.id} branch={b} onDone={done} />
            ))}
          </div>
        </Section>

        <Section
          id="services"
          title="Departments and facilities"
          intro="What your clinic offers, chosen from our standard lists so patients can search for it. List only what you actually provide."
        >
          {wide ? (
            <ServicesForm data={d} onDone={done} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Your access covers one location. Ask the listing owner to update these.
            </p>
          )}
        </Section>

        <Section
          id="doctors"
          title="Doctors"
          intro="Doctors who practise here. A doctor appears on your listing only after both of you confirm. You cannot change a doctor's qualifications or registration."
        >
          <DoctorsPanel data={d} canManage={canManageDoctors} onDone={done} />
        </Section>

        <Section
          id="verification"
          title="Verification"
          intro="What our team has checked about this listing."
        >
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border border-border p-4">
              {d.lastCheck ? (
                <>
                  <p className="font-medium">
                    Checked {scopeText(d.lastCheck.scope).join(', ')} against {d.lastCheck.source}
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {formatDateString(d.lastCheck.checkedAt)}
                    {d.lastCheck.expiresAt &&
                      ` · Next check due ${formatDateString(d.lastCheck.expiresAt)}`}
                    {d.claim && ` · Claim ${d.claim.reference}`}
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground">No checks recorded yet.</p>
              )}
            </div>
            <div className="rounded-lg border border-border p-4">
              <p className="font-medium">Registrations</p>
              {d.identifiers.length === 0 ? (
                <p className="mt-1 text-muted-foreground">
                  None listed yet. Add one under Corrections.
                </p>
              ) : (
                <ul className="mt-2 space-y-1">
                  {d.identifiers.map((x) => (
                    <li key={x.id}>
                      {x.label}: <span className="font-mono">{x.value}</span>
                      {x.issuedBy && <span className="text-muted-foreground"> · {x.issuedBy}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{VERIFICATION_DISCLAIMER}</p>
          </div>
        </Section>

        <Section
          id="corrections"
          title="Corrections"
          intro="Changes to your listing's name, registration or address affect what patients rely on, so our team reviews them first."
        >
          {d.role === 'EDITOR' ? (
            <p className="text-sm text-muted-foreground">
              Ask the listing owner or an administrator to request these changes.
            </p>
          ) : (
            <div className="grid gap-4 xl:grid-cols-3">
              {wide && <NameForm data={d} onDone={done} />}
              {wide && <IdentifierForm institutionId={d.institution.id} onDone={done} />}
              <AddressForm data={d} onDone={done} />
            </div>
          )}
        </Section>

        <Section
          id="history"
          title="Change history"
          intro="Every change to this listing, who made it and what was decided."
        >
          <ChangeHistory institutionId={d.institution.id} changes={d.changes} onDone={done} />
        </Section>

        <p className="text-xs text-muted-foreground">
          DoctorDM lists factual information only. We do not publish patient ratings, testimonials
          or paid placements, and search results are never ordered by payment.
        </p>
      </div>
    </div>
  );
}

// ── Layout pieces ───────────────────────────────────────────────────────────────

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

function SubCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <h3 className="font-semibold">{title}</h3>
      <div className="mt-3 space-y-3">{children}</div>
    </div>
  );
}

function useSubmit(onDone: Done) {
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

function ProfileTips({ checklist }: { checklist: Overview['checklist'] }) {
  const open = checklist.filter((c) => !c.done);
  return (
    <Card className={cn('p-5', open.length ? 'border-primary/30 bg-primary-soft/40' : '')}>
      <h2 className="flex items-center gap-2 font-semibold">
        <Lightbulb className="size-4 text-primary" aria-hidden />
        {open.length ? 'Improve your listing' : 'Your listing is complete'}
      </h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {checklist.map((c) => (
          <li key={c.key} className="flex items-start gap-2 text-sm">
            {c.done ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-label="Done" />
            ) : (
              <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label="To do" />
            )}
            <span className={c.done ? 'text-muted-foreground line-through' : ''}>{c.tip}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ── Profile ─────────────────────────────────────────────────────────────────────

function DetailsForm({ data, onDone }: { data: Overview; onDone: Done }) {
  const [about, setAbout] = useState(data.institution.about ?? '');
  const [website, setWebsite] = useState(data.institution.website ?? '');
  const { busy, error, fields, run } = useSubmit(onDone);

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        api(`/me/institutions/${data.institution.id}/details`, {
          method: 'PATCH',
          json: { about, website },
        }),
      'Your clinic details were saved.',
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <Field
        label="About your clinic"
        hint={`Factual, no promises of results. ${about.length}/2000 characters`}
        error={fields.about}
      >
        <textarea
          className={`${inputCls} h-36 py-2`}
          value={about}
          maxLength={2000}
          placeholder="e.g. A family clinic in Kothrud offering general medicine, paediatrics and physiotherapy since 2009."
          onChange={(e) => setAbout(e.target.value)}
        />
      </Field>
      <Field label="Website" error={fields.website}>
        <TextInput
          type="url"
          value={website}
          placeholder="https://"
          onChange={(e) => setWebsite(e.target.value)}
        />
      </Field>
      <FormError message={error} />
      <Button type="submit" disabled={busy}>
        {busy ? 'Saving…' : 'Save details'}
      </Button>
    </form>
  );
}

// ── Locations ───────────────────────────────────────────────────────────────────

type HoursRow = { days: string; hours: string };

function toRows(value: unknown): HoursRow[] {
  if (!value || typeof value !== 'object') return [];
  return (
    Object.entries(value as Record<string, unknown>)
      .filter(([k]) => k !== 'open24x7')
      .map(([days, hours]) => ({ days, hours: String(hours) }))
      // jsonb does not keep key order, so show rows Monday first.
      .sort((a, b) => dayRank(a.days) - dayRank(b.days))
  );
}

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const dayRank = (days: string) => {
  const i = DAYS.indexOf(days.split('-')[0] ?? '');
  return i === -1 ? DAYS.length : i;
};

function BranchCard({
  institutionId,
  branch,
  onDone,
}: {
  institutionId: string;
  branch: Branch;
  onDone: Done;
}) {
  const [editing, setEditing] = useState<'hours' | 'contact' | null>(null);
  const a = branch.address;
  const hours = formatHours(branch.operatingHours);

  return (
    <div className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 font-semibold text-secondary">
            {splitSampleName(branch.name).name}
            {branch.isMain && <Chip className="py-0">Main</Chip>}
          </p>
          {a && (
            <p className="mt-1 flex items-start gap-1.5 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
              {[splitSampleName(a.line1).name, a.line2, a.locality, a.city, a.state]
                .filter(Boolean)
                .join(', ')}{' '}
              {a.postalCode}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setEditing('hours')}>
            Edit timings
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEditing('contact')}>
            Edit contact
          </Button>
        </div>
      </div>
      <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-xs text-muted-foreground">Opening hours</dt>
          <dd>{hours.length ? hours.join(' · ') : 'Not added yet'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Phone</dt>
          <dd>{branch.phone ?? 'Not added yet'}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Email</dt>
          <dd className="break-all">{branch.email ?? 'Not added yet'}</dd>
        </div>
      </dl>
      {editing === 'hours' && (
        <HoursEditor
          institutionId={institutionId}
          branch={branch}
          onDone={async (m) => {
            setEditing(null);
            await onDone(m);
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      {editing === 'contact' && (
        <ContactEditor
          institutionId={institutionId}
          branch={branch}
          onDone={async (m) => {
            setEditing(null);
            await onDone(m);
          }}
          onCancel={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function HoursEditor({
  institutionId,
  branch,
  onDone,
  onCancel,
}: {
  institutionId: string;
  branch: Branch;
  onDone: Done;
  onCancel: () => void;
}) {
  const initial = branch.operatingHours as Record<string, unknown> | null;
  const [open24x7, setOpen24x7] = useState(initial?.open24x7 === true);
  const [rows, setRows] = useState<HoursRow[]>(() => {
    const r = toRows(branch.operatingHours);
    return r.length ? r : [{ days: 'mon-sat', hours: '09:00-20:00' }];
  });
  const { busy, error, run } = useSubmit(onDone);

  return (
    <div className="mt-4 space-y-3 rounded-md bg-muted p-4">
      <label className="flex items-center gap-2 text-sm font-medium">
        <input
          type="checkbox"
          checked={open24x7}
          onChange={(e) => setOpen24x7(e.target.checked)}
          className="size-4 accent-[var(--primary)]"
        />
        Open 24 hours, 7 days
      </label>
      {!open24x7 && (
        <>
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
                placeholder="09:00-20:00"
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
            Days: mon, tue… or a range like mon-sat. Hours: 24-hour time like 09:00-20:00, or
            &quot;closed&quot;.
          </p>
        </>
      )}
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        {!open24x7 && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setRows([...rows, { days: '', hours: '' }])}
            disabled={rows.length >= 7}
          >
            <Plus className="size-4" /> Add row
          </Button>
        )}
        <Button
          size="sm"
          disabled={busy}
          onClick={() =>
            void run(
              () =>
                api(`/me/institutions/${institutionId}/branches/${branch.id}/hours`, {
                  method: 'PUT',
                  json: { open24x7, hours: open24x7 ? [] : rows.filter((r) => r.days && r.hours) },
                }),
              `Opening hours for ${splitSampleName(branch.name).name} were saved.`,
            )
          }
        >
          {busy ? 'Saving…' : 'Save timings'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function ContactEditor({
  institutionId,
  branch,
  onDone,
  onCancel,
}: {
  institutionId: string;
  branch: Branch;
  onDone: Done;
  onCancel: () => void;
}) {
  const [phone, setPhone] = useState(branch.phone ?? '');
  const [email, setEmail] = useState(branch.email ?? '');
  const { busy, error, fields, run } = useSubmit(onDone);

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        api(`/me/institutions/${institutionId}/branches/${branch.id}/contact`, {
          method: 'PUT',
          json: { phone, email },
        }),
      `Contact details for ${splitSampleName(branch.name).name} were saved.`,
    );
  }

  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 rounded-md bg-muted p-4 sm:grid-cols-2">
      <Field label="Official phone" error={fields.phone}>
        <TextInput
          type="tel"
          value={phone}
          placeholder="020 2345 6789"
          onChange={(e) => setPhone(e.target.value)}
        />
      </Field>
      <Field label="Official email" error={fields.email}>
        <TextInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <div className="sm:col-span-2">
        <FormError message={error} />
        <div className="mt-2 flex gap-2">
          <Button type="submit" size="sm" disabled={busy}>
            {busy ? 'Saving…' : 'Save contact'}
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    </form>
  );
}

// ── Departments and facilities ──────────────────────────────────────────────────

function useOptions(institutionId: string, q = '') {
  const [options, setOptions] = useState<Options | null>(null);
  useEffect(() => {
    const t = setTimeout(
      () => {
        void api<Options>(
          `/me/institutions/${institutionId}/options${q ? `?q=${encodeURIComponent(q)}` : ''}`,
        ).then(setOptions);
      },
      q ? 250 : 0,
    );
    return () => clearTimeout(t);
  }, [institutionId, q]);
  return options;
}

function ServicesForm({ data, onDone }: { data: Overview; onDone: Done }) {
  const options = useOptions(data.institution.id);
  const [departments, setDepartments] = useState(() => new Set(data.departments.map((x) => x.id)));
  const [facilities, setFacilities] = useState(() => new Set(data.facilities.map((x) => x.id)));
  const { busy, error, run } = useSubmit(onDone);

  if (!options) return <div className="h-32 animate-pulse rounded-md bg-muted" />;

  const toggle = (set: Set<string>, id: string, update: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    update(next);
  };

  const group = (
    title: string,
    items: { id: string; name: string }[],
    set: Set<string>,
    update: (s: Set<string>) => void,
  ) => (
    <fieldset>
      <legend className="text-sm font-semibold text-secondary">{title}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {items.map((o) => {
          const on = set.has(o.id);
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(set, o.id, update)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
                on
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-secondary hover:border-primary hover:text-primary',
              )}
            >
              {on && <CheckCircle2 className="-ml-0.5 mr-1 inline size-3.5" aria-hidden />}
              {o.name}
            </button>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <div className="space-y-5">
      {group('Departments and specialities', options.departments, departments, setDepartments)}
      {group('Facilities', options.facilities, facilities, setFacilities)}
      <FormError message={error} />
      <Button
        disabled={busy}
        onClick={() =>
          void run(
            () =>
              api(`/me/institutions/${data.institution.id}/services`, {
                method: 'PUT',
                json: { departmentIds: [...departments], facilityIds: [...facilities] },
              }),
            'Departments and facilities were saved.',
          )
        }
      >
        {busy ? 'Saving…' : 'Save departments and facilities'}
      </Button>
      <p className="text-xs text-muted-foreground">
        Missing something from the list?{' '}
        <Link href="/contact/?topic=listing" className="font-medium text-primary hover:underline">
          Tell us
        </Link>
        .
      </p>
    </div>
  );
}

// ── Doctors ─────────────────────────────────────────────────────────────────────

function DoctorsPanel({
  data,
  canManage,
  onDone,
}: {
  data: Overview;
  canManage: boolean;
  onDone: Done;
}) {
  const { busy, error, run } = useSubmit(onDone);
  const requests = data.doctors.filter((x) => x.status === 'PROPOSED_BY_PROFESSIONAL');
  const listed = data.doctors.filter((x) => x.status === 'CONFIRMED');
  const invited = data.doctors.filter((x) => x.status === 'PROPOSED_BY_INSTITUTION');
  const act = (d: Doctor, action: 'confirm' | 'decline' | 'end', message: string) =>
    void run(
      () =>
        api(`/me/institutions/${data.institution.id}/doctors/${d.id}/${action}`, {
          method: 'POST',
        }),
      message,
    );
  const nameOf = (d: Doctor) => splitSampleName(d.professional.fullName).name;

  return (
    <div className="space-y-6">
      <FormError message={error} />
      {requests.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-secondary">
            Doctors asking to be listed ({requests.length})
          </h3>
          <ul className="mt-2 space-y-2">
            {requests.map((d) => (
              <DoctorRow key={d.id} d={d}>
                {canManage && (
                  <>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => act(d, 'confirm', `${nameOf(d)} is now listed.`)}
                    >
                      Confirm
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => act(d, 'decline', `You declined ${nameOf(d)}.`)}
                    >
                      Decline
                    </Button>
                  </>
                )}
              </DoctorRow>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold text-secondary">Listed doctors ({listed.length})</h3>
        {listed.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No doctors listed yet.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {listed.map((d) => (
              <DoctorRow key={d.id} d={d}>
                {canManage && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => act(d, 'end', `${nameOf(d)} no longer appears on your listing.`)}
                  >
                    Remove
                  </Button>
                )}
              </DoctorRow>
            ))}
          </ul>
        )}
      </div>

      {invited.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-secondary">
            Waiting for the doctor to confirm ({invited.length})
          </h3>
          <ul className="mt-2 space-y-2">
            {invited.map((d) => (
              <DoctorRow key={d.id} d={d}>
                <span className="text-xs text-muted-foreground">
                  {d.professional.isClaimed
                    ? 'The doctor will see your request in their dashboard.'
                    : 'This doctor has not claimed their profile yet.'}
                </span>
                {canManage && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() => act(d, 'end', 'Your request was cancelled.')}
                  >
                    Cancel
                  </Button>
                )}
              </DoctorRow>
            ))}
          </ul>
        </div>
      )}

      {canManage ? (
        <AddDoctorForm data={data} onDone={onDone} />
      ) : (
        <p className="text-sm text-muted-foreground">
          Ask the listing owner or an administrator to add or remove doctors.
        </p>
      )}
    </div>
  );
}

function DoctorRow({ d, children }: { d: Doctor; children?: ReactNode }) {
  const { name } = splitSampleName(d.professional.fullName);
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
      <div className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary">
        <UserRound className="size-5" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <Link
          href={professionalHref(d.professional.slug)}
          className="font-semibold text-secondary hover:text-primary hover:underline"
        >
          {name}
        </Link>
        <p className="text-sm text-muted-foreground">
          {[d.professional.title, d.role, d.department, d.branch].filter(Boolean).join(' · ')}
        </p>
      </div>
      <VerificationBadge label={d.professional.verificationLabel} />
      <div className="flex items-center gap-2">{children}</div>
    </li>
  );
}

function AddDoctorForm({ data, onDone }: { data: Overview; onDone: Done }) {
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<{ id: string; fullName: string } | null>(null);
  const [role, setRole] = useState('');
  const [branchId, setBranchId] = useState('');
  const options = useOptions(data.institution.id, picked || q.trim().length < 2 ? '' : q.trim());
  const results = !picked && q.trim().length >= 2 ? (options?.professionals ?? []) : [];
  const { busy, error, run } = useSubmit(onDone);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!picked) return;
    const ok = await run(
      () =>
        api(`/me/institutions/${data.institution.id}/doctors`, {
          method: 'POST',
          json: {
            professionalId: picked.id,
            role: role || undefined,
            branchId: branchId || undefined,
          },
        }),
      `We asked ${splitSampleName(picked.fullName).name} to confirm.`,
    );
    if (ok) {
      setPicked(null);
      setQ('');
      setRole('');
    }
  }

  return (
    <SubCard title="Add a doctor who practises here">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Search doctors on DoctorDM by name">
            <TextInput
              value={picked ? splitSampleName(picked.fullName).name : q}
              placeholder="Type at least 2 letters"
              onChange={(e) => {
                setPicked(null);
                setQ(e.target.value);
              }}
            />
          </Field>
          {results.length > 0 && (
            <ul className="mt-1 max-h-56 overflow-auto rounded-md border border-border bg-card">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-sm hover:bg-primary-soft"
                    onClick={() => setPicked(r)}
                  >
                    <span className="font-medium">{splitSampleName(r.fullName).name}</span>
                    <span className="text-muted-foreground"> · {r.title}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Field label="Role (optional)">
          <TextInput
            value={role}
            placeholder="Consultant, visiting doctor…"
            onChange={(e) => setRole(e.target.value)}
          />
        </Field>
        {data.branches.length > 1 && !data.branchScoped && (
          <Field label="Location (optional)">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">All locations</option>
              {data.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {splitSampleName(b.name).name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <div className="sm:col-span-2">
          <FormError message={error} />
          <Button type="submit" size="sm" disabled={busy || !picked}>
            Ask the doctor to confirm
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">
            Doctor not on DoctorDM?{' '}
            <Link
              href="/contact/?topic=missing-profile"
              className="font-medium text-primary hover:underline"
            >
              Tell us
            </Link>{' '}
            and we will check their registration before adding them.
          </p>
        </div>
      </form>
    </SubCard>
  );
}

// ── Reviewed corrections ────────────────────────────────────────────────────────

function NameForm({ data, onDone }: { data: Overview; onDone: Done }) {
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const { busy, error, fields, run } = useSubmit(onDone);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const ok = await run(
      () =>
        api(`/me/institutions/${data.institution.id}/change-requests`, {
          method: 'POST',
          json: { kind: 'NAME', name, reason },
        }),
      'Your name correction was sent for review.',
    );
    if (ok) {
      setName('');
      setReason('');
    }
  }

  return (
    <SubCard title="Correct the listing name">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Name as registered" error={fields.name}>
          <TextInput
            value={name}
            placeholder={splitSampleName(data.institution.name).name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Why it should change" error={fields.reason}>
          <TextInput value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <FormError message={error} />
        <Button type="submit" size="sm" disabled={busy}>
          Send for review
        </Button>
      </form>
    </SubCard>
  );
}

const SCHEMES = [
  ['CLINICAL_ESTABLISHMENT_REGISTRATION', 'Clinical establishment registration'],
  ['HFR_ID', 'ABDM Health Facility Registry ID'],
  ['NABH', 'NABH accreditation'],
  ['NABL', 'NABL accreditation'],
  ['OTHER', 'Other registration'],
] as const;

function IdentifierForm({ institutionId, onDone }: { institutionId: string; onDone: Done }) {
  const [scheme, setScheme] = useState<string>(SCHEMES[0][0]);
  const [value, setValue] = useState('');
  const [issuedBy, setIssuedBy] = useState('');
  const { busy, error, fields, run } = useSubmit(onDone);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const ok = await run(
      () =>
        api(`/me/institutions/${institutionId}/change-requests`, {
          method: 'POST',
          json: { kind: 'IDENTIFIER_ADD', scheme, value, issuedBy: issuedBy || undefined },
        }),
      'Your registration was sent for review.',
    );
    if (ok) {
      setValue('');
      setIssuedBy('');
    }
  }

  return (
    <SubCard title="Add a registration">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Type">
          <Select value={scheme} onChange={(e) => setScheme(e.target.value)}>
            {SCHEMES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Number or ID" error={fields.value}>
          <TextInput value={value} required onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="Issued by (optional)">
          <TextInput
            value={issuedBy}
            placeholder="e.g. Pune Municipal Corporation"
            onChange={(e) => setIssuedBy(e.target.value)}
          />
        </Field>
        <FormError message={error} />
        <Button type="submit" size="sm" disabled={busy}>
          Send for review
        </Button>
      </form>
    </SubCard>
  );
}

function AddressForm({ data, onDone }: { data: Overview; onDone: Done }) {
  const withAddress = data.branches.filter((b) => b.address);
  const [branchId, setBranchId] = useState(withAddress[0]?.id ?? '');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const { busy, error, fields, run } = useSubmit(onDone);
  if (withAddress.length === 0) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const ok = await run(
      () =>
        api(`/me/institutions/${data.institution.id}/change-requests`, {
          method: 'POST',
          json: { kind: 'ADDRESS', branchId, line1, line2: line2 || undefined, postalCode },
        }),
      'Your address correction was sent for review.',
    );
    if (ok) {
      setLine1('');
      setLine2('');
      setPostalCode('');
    }
  }

  return (
    <SubCard title="Correct an address">
      <form onSubmit={submit} className="space-y-3">
        {withAddress.length > 1 && (
          <Field label="Location">
            <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              {withAddress.map((b) => (
                <option key={b.id} value={b.id}>
                  {splitSampleName(b.name).name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Building and street" error={fields.line1}>
          <TextInput value={line1} required onChange={(e) => setLine1(e.target.value)} />
        </Field>
        <Field label="Area or landmark (optional)">
          <TextInput value={line2} onChange={(e) => setLine2(e.target.value)} />
        </Field>
        <Field label="PIN code" error={fields.postalCode}>
          <TextInput
            inputMode="numeric"
            value={postalCode}
            required
            onChange={(e) => setPostalCode(e.target.value)}
          />
        </Field>
        <FormError message={error} />
        <Button type="submit" size="sm" disabled={busy}>
          Send for review
        </Button>
        <p className="text-xs text-muted-foreground">
          Moved to another city? Contact us and we will update the listing.
        </p>
      </form>
    </SubCard>
  );
}

function ChangeHistory({
  institutionId,
  changes,
  onDone,
}: {
  institutionId: string;
  changes: Change[];
  onDone: Done;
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
            <th className="py-2 pr-4 font-semibold">When</th>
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
                          api(
                            `/me/institutions/${institutionId}/change-requests/${c.id}/withdraw`,
                            {
                              method: 'POST',
                            },
                          ),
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
