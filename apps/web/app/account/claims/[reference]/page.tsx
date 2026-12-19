'use client';

import { Button, Card } from '@doctordm/ui';
import { CheckCircle2, Clock, FileText, MailCheck, Upload, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { CodeForm } from '@/components/auth-forms';
import { ClaimSteps } from '@/components/claim-steps';
import { FormError, Select } from '@/components/form';
import { StatusPill } from '@/components/status-pill';
import { CLAIM_STATUS_TEXT, DOCUMENT_TYPE_TEXT } from '@/lib/claim-status';
import { api, ApiError } from '@/lib/client-api';
import { track } from '@/lib/analytics';
import { formatDateString, institutionHref, splitSampleName } from '@/lib/format';

type Claim = {
  reference: string;
  status: string;
  type: 'PROFESSIONAL' | 'INSTITUTION';
  /** True for a new-listing application (doctor was not listed before). */
  createsListing?: boolean;
  professional: { fullName: string; slug: string } | null;
  institution: { name: string; slug: string; type: string } | null;
  requiredDocuments: string[];
  designation: string | null;
  submittedRegistrationDetails: string | null;
  submittedEmail: string;
  registrationAuthority: string | null;
  submittedRegistrationNumber: string | null;
  decisionReason: string | null;
  documents: { id: string; documentType: string; originalFilename: string; sizeBytes: number }[];
  history: { status: string; at: string }[];
};

const STEP_FOR_STATUS: Record<string, number> = {
  PENDING_CONTACT_VERIFICATION: 2,
  AWAITING_DOCUMENTS: 3,
  ADDITIONAL_INFORMATION_REQUIRED: 3,
  UNDER_REVIEW: 4,
  APPROVED: 5,
};

export default function ClaimStatusPage() {
  const { reference } = useParams<{ reference: string }>();
  const router = useRouter();
  const [claim, setClaim] = useState<Claim | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setClaim(await api<Claim>(`/claims/${reference}`));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401)
        router.replace(`/login/?next=/account/claims/${reference}/`);
      else setError(err instanceof ApiError ? err.message : 'Could not load this claim.');
    }
  }, [reference, router]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <FormError message={error} />;
  if (!claim) return <Card className="h-64 animate-pulse bg-muted" />;

  const status = CLAIM_STATUS_TEXT[claim.status];
  const isInstitution = claim.type === 'INSTITUTION';
  const name = claim.professional
    ? splitSampleName(claim.professional.fullName).name
    : claim.institution
      ? splitSampleName(claim.institution.name).name
      : '';
  const publicHref = claim.professional
    ? `/professional/${claim.professional.slug}/`
    : claim.institution
      ? institutionHref(claim.institution.type, claim.institution.slug)
      : null;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/account/" className="text-sm text-muted-foreground hover:text-primary">
          ← My account
        </Link>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold sm:text-3xl">
            {claim.createsListing ? 'Listing application' : 'Claim'} {claim.reference}
          </h1>
          <StatusPill status={claim.status} />
        </div>
        <p className="mt-1 text-muted-foreground">
          {isInstitution ? 'Listing' : 'Profile'}:{' '}
          {claim.createsListing && claim.status !== 'APPROVED' ? (
            <span className="font-medium text-secondary">
              {name} <span className="text-muted-foreground">(goes live once approved)</span>
            </span>
          ) : (
            publicHref && (
              <Link href={publicHref} className="font-medium text-primary hover:underline">
                {name}
              </Link>
            )
          )}
        </p>
      </div>

      {STEP_FOR_STATUS[claim.status] !== undefined && (
        <Card className="p-5">
          <ClaimSteps current={STEP_FOR_STATUS[claim.status]!} />
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-6">
          {claim.status === 'PENDING_CONTACT_VERIFICATION' && (
            <Card className="p-6">
              <h2 className="flex items-center gap-2 text-lg font-semibold">
                <MailCheck className="h-5 w-5 text-primary" /> Verify your contact email
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                We sent a 6-digit code to {claim.submittedEmail}.
              </p>
              <div className="mt-4 max-w-sm">
                <CodeForm
                  submitPath={`/claims/${claim.reference}/contact/verify`}
                  resendPath={`/claims/${claim.reference}/contact/resend`}
                  onDone={load}
                />
              </div>
            </Card>
          )}

          {(claim.status === 'AWAITING_DOCUMENTS' ||
            claim.status === 'ADDITIONAL_INFORMATION_REQUIRED') && (
            <DocumentsStep claim={claim} onChange={load} />
          )}

          {claim.status === 'UNDER_REVIEW' && (
            <Card className="flex gap-4 p-6">
              <Clock className="h-8 w-8 shrink-0 text-primary" />
              <div>
                <h2 className="text-lg font-semibold">Your claim is being reviewed</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {status?.help} We will email you when there is a decision.
                </p>
              </div>
            </Card>
          )}

          {claim.status === 'APPROVED' && (
            <Card className="flex gap-4 border-success/30 bg-emerald-50/50 p-6">
              <CheckCircle2 className="h-8 w-8 shrink-0 text-success" />
              <div>
                <h2 className="text-lg font-semibold">Claim approved</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Your account now manages this {isInstitution ? 'listing' : 'profile'}.
                </p>
                <Button asChild size="sm" className="mt-3">
                  <Link
                    href={isInstitution ? '/dashboard/institution/' : '/dashboard/professional/'}
                  >
                    {isInstitution ? 'Open the clinic dashboard' : 'Open your dashboard'}
                  </Link>
                </Button>
              </div>
            </Card>
          )}

          {claim.status === 'REJECTED' && (
            <Card className="flex gap-4 p-6">
              <XCircle className="h-8 w-8 shrink-0 text-rose-600" />
              <div>
                <h2 className="text-lg font-semibold">Claim not approved</h2>
                {claim.decisionReason && (
                  <p className="mt-1 text-sm text-muted-foreground">
                    Reason: {claim.decisionReason}
                  </p>
                )}
              </div>
            </Card>
          )}

          <Card className="p-6">
            <h2 className="text-base font-semibold">Submitted details</h2>
            <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              {isInstitution ? (
                <>
                  <div>
                    <dt className="text-xs text-muted-foreground">Designation</dt>
                    <dd className="font-medium text-secondary">{claim.designation}</dd>
                  </div>
                  {claim.submittedRegistrationNumber && (
                    <div>
                      <dt className="text-xs text-muted-foreground">Registration number</dt>
                      <dd className="font-mono font-medium text-secondary">
                        {claim.submittedRegistrationNumber}
                      </dd>
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <dt className="text-xs text-muted-foreground">
                      {claim.submittedRegistrationNumber ? 'Issued by' : 'Registration details'}
                    </dt>
                    <dd className="font-medium text-secondary">
                      {claim.submittedRegistrationDetails}
                    </dd>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <dt className="text-xs text-muted-foreground">Registering council</dt>
                    <dd className="font-medium text-secondary">{claim.registrationAuthority}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Registration number</dt>
                    <dd className="font-mono font-medium text-secondary">
                      {claim.submittedRegistrationNumber}
                    </dd>
                  </div>
                </>
              )}
              <div>
                <dt className="text-xs text-muted-foreground">Contact email</dt>
                <dd className="font-medium text-secondary">{claim.submittedEmail}</dd>
              </div>
            </dl>
          </Card>
        </div>

        <aside>
          <Card className="p-6">
            <h2 className="text-base font-semibold">History</h2>
            <ol className="mt-4 space-y-3 border-l border-border pl-4">
              {claim.history.map((h, i) => (
                <li key={i} className="relative text-sm">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                  <p className="font-medium text-secondary">
                    {CLAIM_STATUS_TEXT[h.status]?.label ?? h.status}
                  </p>
                  <p className="text-xs text-muted-foreground">{formatDateString(h.at)}</p>
                </li>
              ))}
            </ol>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function DocumentsStep({ claim, onChange }: { claim: Claim; onChange: () => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const uploaded = new Set(claim.documents.map((d) => d.documentType));
  const required = claim.requiredDocuments;
  const missing = required.filter((t) => !uploaded.has(t));
  const hidden =
    claim.type === 'INSTITUTION'
      ? ['REGISTRATION_CERTIFICATE', 'DEGREE_CERTIFICATE']
      : ['AUTHORISATION_LETTER', 'INSTITUTION_REGISTRATION'];

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    setError(null);
    try {
      await api(`/claims/${claim.reference}/documents`, {
        method: 'POST',
        body: new FormData(form),
      });
      form.reset();
      await onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await api(`/claims/${claim.reference}/submit`, { method: 'POST' });
      track('claim_submitted', { claim_type: 'professional' });
      await onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not submit.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Upload className="h-5 w-5 text-primary" /> Upload documents
      </h2>
      {claim.status === 'ADDITIONAL_INFORMATION_REQUIRED' && claim.decisionReason && (
        <p className="mt-3 rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">
          <strong>Note from our team:</strong> {claim.decisionReason}
        </p>
      )}
      <p className="mt-2 text-sm text-muted-foreground">
        PDF, JPEG or PNG, up to 10 MB each. Documents are stored privately and seen only by our
        verification team.
      </p>
      <FormError message={error} />
      <ul className="mt-4 space-y-2">
        {required.map((t) => (
          <li key={t} className="flex items-center gap-2 text-sm">
            {uploaded.has(t) ? (
              <CheckCircle2 className="h-4 w-4 text-success" />
            ) : (
              <span className="h-4 w-4 rounded-full border-2 border-border" />
            )}
            {DOCUMENT_TYPE_TEXT[t]}{' '}
            <span className="text-xs text-muted-foreground">(required)</span>
          </li>
        ))}
      </ul>
      {claim.documents.length > 0 && (
        <ul className="mt-4 divide-y divide-border rounded-md border border-border">
          {claim.documents.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <FileText className="h-4 w-4 text-muted-foreground" />
              <span className="flex-1 truncate">{d.originalFilename}</span>
              <span className="text-xs text-muted-foreground">
                {DOCUMENT_TYPE_TEXT[d.documentType]?.split(' (')[0]}
              </span>
            </li>
          ))}
        </ul>
      )}
      {/* Keyed on the next missing document, so after each upload the type moves on to it
          (form.reset() alone would put back the first default and re-upload the same type). */}
      <form
        key={missing[0] ?? 'OTHER'}
        onSubmit={upload}
        className="mt-5 grid gap-3 rounded-md bg-muted p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      >
        <label className="block text-sm font-medium text-secondary">
          Document type
          <Select name="documentType" defaultValue={missing[0] ?? 'OTHER'}>
            {Object.entries(DOCUMENT_TYPE_TEXT)
              .filter(([k]) => !hidden.includes(k))
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
          </Select>
        </label>
        <label className="block text-sm font-medium text-secondary">
          File
          <input
            type="file"
            name="file"
            required
            accept="application/pdf,image/jpeg,image/png"
            className="mt-1.5 block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-card file:px-3 file:py-2.5 file:text-sm file:font-semibold"
          />
        </label>
        <Button type="submit" variant="outline" disabled={busy}>
          Upload
        </Button>
      </form>
      <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <Button size="lg" onClick={submit} disabled={busy || missing.length > 0}>
          Submit for review
        </Button>
        {missing.length > 0 && (
          <span className="text-sm text-muted-foreground">
            Upload the required documents first.
          </span>
        )}
      </div>
    </Card>
  );
}
