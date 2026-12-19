'use client';

import { Button, Card, cn } from '@doctordm/ui';
import { AlertTriangle, CheckCircle2, ExternalLink, FileText } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Field, FormError, Select, TextInput } from '@/components/form';
import { StatusPill } from '@/components/status-pill';
import { CLAIM_STATUS_TEXT, DOCUMENT_TYPE_TEXT } from '@/lib/claim-status';
import { api, ApiError } from '@/lib/client-api';
import {
  formatDateString,
  institutionHref,
  institutionTypeText,
  splitSampleName,
} from '@/lib/format';

const IDENTIFIER_SCHEME_TEXT: Record<string, string> = {
  CLINICAL_ESTABLISHMENT_REGISTRATION: 'Clinical establishment registration / state licence',
  HFR_ID: 'ABDM Health Facility Registry ID',
};

type ReviewClaim = {
  id: string;
  reference: string;
  status: string;
  createsListing?: boolean;
  submittedFullName: string;
  submittedEmail: string;
  submittedMobile: string | null;
  submittedCity: string | null;
  submittedRegistrationNumber: string | null;
  type: 'PROFESSIONAL' | 'INSTITUTION';
  designation: string | null;
  submittedRegistrationDetails: string | null;
  submittedIdentifierScheme?: string | null;
  institution: {
    name: string;
    slug: string;
    type: string;
    identifiers: { scheme: string; value: string }[];
    branches: {
      name: string;
      phone: string | null;
      email: string | null;
      address: {
        line1: string;
        postalCode: string;
        city: { name: string };
        state: { name: string };
      } | null;
    }[];
  } | null;
  contactVerifiedAt: string | null;
  decisionReason: string | null;
  registrationAuthority: { name: string; code: string } | null;
  claimant: {
    email: string;
    fullName: string | null;
    emailVerifiedAt: string | null;
    createdAt: string;
  };
  professional: {
    fullName: string;
    slug: string;
    category: { name: string };
    registrations: { registrationNumber: string; authority: { name: string; code: string } }[];
  } | null;
  documents: {
    id: string;
    documentType: string;
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    scanStatus: string;
  }[];
  events: {
    toStatus: string;
    reason: string | null;
    createdAt: string;
    actor: { email: string } | null;
  }[];
};

/** Sources a reviewer can record (reference data from the seed), per claim type. */
const SOURCES = {
  PROFESSIONAL: [
    ['NMC_IMR', 'NMC Indian Medical Register'],
    ['DCI_REGISTER', 'Dental Council of India register'],
    ['CLAIM_DOCUMENTS', 'Documents submitted with the claim'],
    ['SAMPLE_SOURCE', '[SAMPLE] Development data — not a real source'],
  ],
  INSTITUTION: [
    ['ABDM_HFR', 'ABDM Health Facility Registry'],
    ['CLAIM_DOCUMENTS', 'Documents submitted with the claim'],
    ['SAMPLE_SOURCE', '[SAMPLE] Development data — not a real source'],
  ],
} as const;
const SCOPES = {
  PROFESSIONAL: [
    ['registration_number', 'Registration number'],
    ['name', 'Name'],
    ['authority', 'Registering council'],
  ],
  INSTITUTION: [
    ['establishment_registration', 'Establishment registration'],
    ['institution_name', 'Institution name'],
    ['address', 'Address'],
    ['representative_authority', "Representative's authority to act"],
  ],
} as const;

export default function ReviewClaimPage() {
  const { reference } = useParams<{ reference: string }>();
  const router = useRouter();
  const [claim, setClaim] = useState<ReviewClaim | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setClaim(await api<ReviewClaim>(`/admin/claims/${reference}`));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401)
        router.replace(`/login/?next=/admin/claims/${reference}/`);
      else setError(err instanceof ApiError ? err.message : 'Could not load this claim.');
    }
  }, [reference, router]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <FormError message={error} />;
  if (!claim) return <Card className="h-64 animate-pulse bg-muted" />;

  const p = claim.professional;
  const listed = p?.registrations ?? [];
  const norm = (v: string | null | undefined) => (v ?? '').toUpperCase().replace(/[\s\-./\\]/g, '');
  const numberMatches = listed.some(
    (r) =>
      norm(r.registrationNumber) === norm(claim.submittedRegistrationNumber) &&
      r.authority.code === claim.registrationAuthority?.code,
  );
  const nameMatches = p
    ? norm(splitSampleName(p.fullName).name.replace(/^Dr\.?\s*/i, '')) ===
      norm(claim.submittedFullName.replace(/^Dr\.?\s*/i, ''))
    : false;
  const decidable = [
    'UNDER_REVIEW',
    'ADDITIONAL_INFORMATION_REQUIRED',
    'APPROVED',
    'SUSPENDED',
  ].includes(claim.status);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/claims/" className="text-sm text-muted-foreground hover:text-primary">
          ← Review queue
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-2xl font-bold">{claim.reference}</h1>
          <StatusPill status={claim.status} />
        </div>
        {claim.createsListing && claim.institution && (
          <p className="mt-3 rounded-md border border-primary/30 bg-primary-soft p-3 text-sm text-secondary">
            <strong>New clinic or hospital registration.</strong> This establishment was not on
            DoctorDM before. The listing below was created from the application and stays hidden
            until you approve. Check the registration under the Clinical Establishments Act or the
            state licence against the uploaded certificate and, where possible, the state or
            national register, and confirm the representative&apos;s authorisation letter.
          </p>
        )}
        {claim.createsListing && claim.professional && (
          <p className="mt-3 rounded-md border border-primary/30 bg-primary-soft p-3 text-sm text-secondary">
            <strong>New listing application.</strong> This doctor was not on DoctorDM before. The
            profile below was created from their application and stays hidden until you approve.
            Check the degree certificate as well as the registration.
          </p>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {claim.institution && <InstitutionCompare claim={claim} />}
          {claim.professional && (
            <Card className="p-6">
              <h2 className="text-lg font-semibold">Submitted details vs. the profile</h2>
              <table className="mt-4 w-full text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="pb-2 font-medium">Field</th>
                    <th className="pb-2 font-medium">Claimant submitted</th>
                    <th className="pb-2 font-medium">Profile on DoctorDM</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  <Row
                    label="Name"
                    a={claim.submittedFullName}
                    b={p ? splitSampleName(p.fullName).name : '—'}
                    ok={nameMatches}
                  />
                  <Row
                    label="Council"
                    a={claim.registrationAuthority?.name}
                    b={listed.map((r) => r.authority.name).join(', ') || 'None listed'}
                    ok={numberMatches}
                  />
                  <Row
                    label="Registration no."
                    a={claim.submittedRegistrationNumber}
                    b={listed.map((r) => r.registrationNumber).join(', ') || 'None listed'}
                    ok={numberMatches}
                    mono
                  />
                  <Row label="Category" a="—" b={p?.category.name} />
                  <Row label="City" a={claim.submittedCity} b="—" />
                </tbody>
              </table>
              <p className="mt-4 flex items-start gap-2 rounded-md bg-muted p-3 text-xs text-muted-foreground">
                <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />A match with the DoctorDM
                profile is not verification. Check the official register and record it below.
              </p>
            </Card>
          )}

          <Card className="p-6">
            <h2 className="text-lg font-semibold">Documents</h2>
            <ul className="mt-4 divide-y divide-border rounded-md border border-border">
              {claim.documents.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                  <FileText className="h-5 w-5 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-secondary">
                      {DOCUMENT_TYPE_TEXT[d.documentType]?.split(' (')[0]}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {d.originalFilename} · {(d.sizeBytes / 1024).toFixed(0)} KB · virus scan:{' '}
                      {d.scanStatus.toLowerCase()}
                    </p>
                  </div>
                  <a
                    href={`/api/v1/admin/claims/${claim.reference}/documents/${d.id}/`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                  >
                    Open <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </li>
              ))}
              {claim.documents.length === 0 && (
                <li className="px-4 py-3 text-sm text-muted-foreground">No documents.</li>
              )}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Every document you open is recorded in the audit log.
            </p>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold">History</h2>
            <ol className="mt-4 space-y-3 text-sm">
              {claim.events.map((e, i) => (
                <li key={i} className="flex flex-wrap gap-x-3">
                  <span className="w-40 text-muted-foreground">
                    {formatDateString(e.createdAt)}
                  </span>
                  <span className="font-medium text-secondary">
                    {CLAIM_STATUS_TEXT[e.toStatus]?.label ?? e.toStatus}
                  </span>
                  <span className="text-muted-foreground">
                    {e.actor?.email ?? 'system'}
                    {e.reason ? ` — ${e.reason}` : ''}
                  </span>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <aside className="space-y-6">
          <Card className="p-6 text-sm">
            <h2 className="text-base font-semibold">Claimant</h2>
            <dl className="mt-3 space-y-2">
              <Item k="Account" v={`${claim.claimant.fullName ?? ''} (${claim.claimant.email})`} />
              <Item k="Account email verified" v={claim.claimant.emailVerifiedAt ? 'Yes' : 'No'} />
              <Item
                k="Contact email"
                v={`${claim.submittedEmail}${claim.contactVerifiedAt ? ' · verified' : ''}`}
              />
              <Item k="Mobile" v={claim.submittedMobile ?? '—'} />
            </dl>
          </Card>
          {decidable ? (
            <DecisionForm claim={claim} onDone={load} />
          ) : (
            <Card className="p-6 text-sm text-muted-foreground">
              No decision is possible while the claim is{' '}
              {CLAIM_STATUS_TEXT[claim.status]?.label.toLowerCase()}.
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

function InstitutionCompare({ claim }: { claim: ReviewClaim }) {
  const i = claim.institution!;
  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold">Representative and listing</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        <Link
          href={institutionHref(i.type, i.slug)}
          className="font-medium text-primary hover:underline"
          target="_blank"
        >
          {splitSampleName(i.name).name}
        </Link>{' '}
        · {institutionTypeText(i.type)}
      </p>
      <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <Item k="Representative" v={`${claim.submittedFullName}, ${claim.designation ?? '—'}`} />
        <Item k="Official email" v={claim.submittedEmail} />
        {claim.submittedIdentifierScheme ? (
          <>
            <Item
              k="Registration submitted"
              v={`${IDENTIFIER_SCHEME_TEXT[claim.submittedIdentifierScheme] ?? claim.submittedIdentifierScheme}: ${claim.submittedRegistrationNumber ?? '—'}`}
            />
            <Item k="Issued by" v={claim.submittedRegistrationDetails ?? '—'} />
            <Item k="Representative mobile" v={claim.submittedMobile ?? '—'} />
          </>
        ) : (
          <div className="sm:col-span-2">
            <Item
              k="Registration details submitted"
              v={claim.submittedRegistrationDetails ?? '—'}
            />
          </div>
        )}
        <div className="sm:col-span-2">
          <Item
            k="Registrations on DoctorDM"
            v={i.identifiers.map((x) => `${x.scheme}: ${x.value}`).join(', ') || 'None listed'}
          />
        </div>
      </dl>
      <h3 className="mt-5 text-sm font-semibold">Locations on DoctorDM</h3>
      <ul className="mt-2 space-y-2 text-sm">
        {i.branches.map((b) => (
          <li key={b.name} className="rounded-md border border-border p-3">
            <p className="font-medium text-secondary">{b.name}</p>
            <p className="text-muted-foreground">
              {b.address
                ? `${splitSampleName(b.address.line1).name}, ${b.address.city.name}, ${b.address.state.name} ${b.address.postalCode}`
                : 'No address'}
              {b.phone && ` · ${b.phone}`}
              {b.email && ` · ${b.email}`}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-4 flex items-start gap-2 rounded-md bg-muted p-3 text-xs text-muted-foreground">
        <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
        Check the establishment against the ABDM Health Facility Registry or the state register, and
        confirm the authorisation letter names this person. Record what you checked below.
      </p>
    </Card>
  );
}

function Row({
  label,
  a,
  b,
  ok,
  mono,
}: {
  label: string;
  a?: string | null;
  b?: string | null;
  ok?: boolean;
  mono?: boolean;
}) {
  return (
    <tr>
      <td className="py-2.5 pr-3 text-muted-foreground">{label}</td>
      <td className={cn('py-2.5 pr-3 font-medium text-secondary', mono && 'font-mono')}>
        {a ?? '—'}
      </td>
      <td className={cn('py-2.5 pr-3', mono && 'font-mono')}>{b ?? '—'}</td>
      <td className="py-2.5">
        {ok === true && <CheckCircle2 className="h-4 w-4 text-success" aria-label="matches" />}
        {ok === false && (
          <AlertTriangle className="h-4 w-4 text-warning" aria-label="does not match" />
        )}
      </td>
    </tr>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{k}</dt>
      <dd className="font-medium text-secondary">{v}</dd>
    </div>
  );
}

function DecisionForm({ claim, onDone }: { claim: ReviewClaim; onDone: () => Promise<void> }) {
  const [action, setAction] = useState<'APPROVE' | 'REQUEST_INFORMATION' | 'REJECT' | 'SUSPEND'>(
    claim.status === 'APPROVED' ? 'SUSPEND' : 'APPROVE',
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const options =
    claim.status === 'APPROVED'
      ? (['SUSPEND'] as const)
      : claim.status === 'SUSPENDED'
        ? (['APPROVE', 'REJECT'] as const)
        : claim.status === 'ADDITIONAL_INFORMATION_REQUIRED'
          ? (['REJECT'] as const)
          : (['APPROVE', 'REQUEST_INFORMATION', 'REJECT'] as const);
  const labels = {
    APPROVE: 'Approve',
    REQUEST_INFORMATION: 'Ask for more information',
    REJECT: 'Reject',
    SUSPEND: 'Suspend',
  };

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/claims/${claim.reference}/decision`, {
        method: 'POST',
        json: {
          action,
          reason: f.get('reason'),
          verification:
            action === 'APPROVE'
              ? {
                  sourceCode: f.get('sourceCode'),
                  sourceReference: f.get('sourceReference') || undefined,
                  scope: f.getAll('scope'),
                }
              : undefined,
        },
      });
      await onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not record the decision.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold">Decision</h2>
      <form onSubmit={onSubmit} className="mt-4 space-y-4">
        <FormError message={error} />
        <div className="grid gap-2">
          {options.map((o) => (
            <label
              key={o}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium',
                action === o ? 'border-primary bg-primary-soft text-primary' : 'border-border',
              )}
            >
              <input
                type="radio"
                name="action"
                value={o}
                checked={action === o}
                onChange={() => setAction(o)}
                className="accent-[var(--primary)]"
              />
              {labels[o]}
            </label>
          ))}
        </div>
        {action === 'APPROVE' && (
          <div className="space-y-3 rounded-md bg-muted p-4">
            <Field label="Register checked">
              <Select name="sourceCode" required defaultValue="">
                <option value="" disabled>
                  Choose the source
                </option>
                {SOURCES[claim.type].map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <fieldset>
              <legend className="text-sm font-medium text-secondary">What matched</legend>
              <div className="mt-2 space-y-1.5">
                {SCOPES[claim.type].map(([v, l]) => (
                  <label key={v} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      name="scope"
                      value={v}
                      defaultChecked
                      className="accent-[var(--primary)]"
                    />{' '}
                    {l}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="Register reference (optional)" hint="e.g. search URL or record ID">
              <TextInput name="sourceReference" />
            </Field>
          </div>
        )}
        <Field
          label={
            action === 'REQUEST_INFORMATION'
              ? 'What do you need from the claimant?'
              : 'Reason (sent to the claimant and logged)'
          }
        >
          <textarea
            name="reason"
            required
            minLength={5}
            rows={3}
            className="mt-1.5 w-full rounded-md border border-input bg-card p-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </Field>
        <Button
          type="submit"
          className="w-full"
          disabled={busy}
          variant={action === 'REJECT' || action === 'SUSPEND' ? 'secondary' : 'default'}
        >
          {busy ? 'Saving…' : labels[action]}
        </Button>
      </form>
    </Card>
  );
}
