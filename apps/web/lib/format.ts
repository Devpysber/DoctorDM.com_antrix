const SAMPLE_PREFIX = '[SAMPLE] ';

/** Split the "[SAMPLE] " prefix from a record name so the UI can show it as a clear tag. */
export function splitSampleName(name: string): { name: string; isSample: boolean } {
  return name.startsWith(SAMPLE_PREFIX)
    ? { name: name.slice(SAMPLE_PREFIX.length), isSample: true }
    : { name, isSample: false };
}

export function initials(name: string): string {
  const parts = splitSampleName(name)
    .name.replace(/^Dr\.?\s+/i, '')
    .split(/\s+/)
    .filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
}

const INSTITUTION_TYPE_TEXT: Record<string, string> = {
  HOSPITAL: 'Hospital',
  CLINIC: 'Clinic',
  DIAGNOSTIC_CENTRE: 'Diagnostic centre',
  DENTAL_CLINIC: 'Dental clinic',
  PHYSIOTHERAPY_CENTRE: 'Physiotherapy centre',
  HEALTHCARE_CENTRE: 'Healthcare centre',
  OTHER: 'Healthcare institution',
};
export const institutionTypeText = (type: string) => INSTITUTION_TYPE_TEXT[type] ?? 'Institution';

/** Public URL for an institution: hospitals at /hospital/, everything else at /clinic/ (PRD 4.4). */
export const institutionHref = (type: string, slug: string) =>
  `/${type === 'HOSPITAL' ? 'hospital' : 'clinic'}/${slug}/`;

export const professionalHref = (slug: string) => `/professional/${slug}/`;

const SCOPE_TEXT: Record<string, string> = {
  registration_number: 'registration number',
  name: 'name',
  authority: 'registering council',
  address: 'address',
  establishment_registration: 'establishment registration',
  institution_name: 'institution name',
  representative_authority: "representative's authority",
};
export const scopeText = (scope: string[]) =>
  scope.map((s) => SCOPE_TEXT[s] ?? s.replace(/_/g, ' '));

export function formatDate(date: Date | null | undefined): string | null {
  if (!date) return null;
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/** Renders stored hours JSON such as { "mon-fri": "10:00-14:00" } as readable lines. */
export function formatHours(value: unknown): string[] {
  if (!value || typeof value !== 'object') return [];
  const obj = value as Record<string, unknown>;
  if (obj.open24x7 === true) return ['Open 24 hours, 7 days'];
  const day = (k: string) =>
    k
      .split('-')
      .map((d) => d.charAt(0).toUpperCase() + d.slice(1))
      .join('–');
  // jsonb does not keep key order, so sort by the first day of each entry.
  const order = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const rank = (k: string) => {
    const i = order.indexOf(k.split('-')[0] ?? '');
    return i === -1 ? order.length : i;
  };
  return Object.entries(obj)
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([k, v]) => `${day(k)}: ${v === 'closed' ? 'Closed' : String(v).replace('-', '–')}`);
}

/** Date and time for ISO strings returned by the API (client components). */
export function formatDateString(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  );
}
