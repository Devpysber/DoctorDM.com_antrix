import { formatHours } from './format';

/** Plain-language names for the fields recorded in profile_change_requests. */
export function changeFieldText(fieldPath: string): string {
  if (fieldPath === 'fullName') return 'Name correction';
  if (fieldPath === 'qualifications.add') return 'Add qualification';
  if (fieldPath === 'affiliations.add') return 'Add hospital or clinic';
  if (fieldPath === 'about') return 'Introduction';
  if (fieldPath === 'professionalTitle') return 'Professional title';
  if (fieldPath.endsWith('.consultationHours')) return 'Consultation hours';
  if (fieldPath === 'affiliations.confirmed') return 'Confirmed a clinic';
  if (fieldPath === 'affiliations.declined') return 'Declined a clinic';
  // Clinic and hospital listings
  if (fieldPath === 'name') return 'Listing name';
  if (fieldPath === 'identifiers.add') return 'Add registration';
  if (fieldPath === 'address') return 'Address';
  if (fieldPath === 'website') return 'Website';
  if (fieldPath === 'phone') return 'Phone';
  if (fieldPath === 'email') return 'Email';
  if (fieldPath === 'operatingHours') return 'Opening hours';
  if (fieldPath === 'departments') return 'Departments';
  if (fieldPath === 'facilities') return 'Facilities';
  if (fieldPath === 'doctors.proposed') return 'Added a doctor';
  if (fieldPath === 'doctors.confirmed') return 'Confirmed a doctor';
  if (fieldPath === 'doctors.declined') return 'Declined a doctor';
  if (fieldPath === 'doctors.ended') return 'Removed a doctor';
  return fieldPath;
}

/** Short readable form of an old or new value. */
export function changeValueText(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Empty';
  if (typeof value === 'string') return value.length > 140 ? `${value.slice(0, 140)}…` : value;
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'None';
  if (typeof value === 'object') {
    const v = value as Record<string, unknown>;
    if (typeof v.fullName === 'string') return v.fullName;
    if (typeof v.name === 'string') return v.name;
    if (v.open24x7 === true) return 'Open 24 hours, 7 days';
    if (typeof v.label === 'string') {
      const extra = [v.role, v.awardingInstitution, v.completionYear].filter(Boolean).join(', ');
      return extra ? `${v.label} (${extra})` : v.label;
    }
    const hours = formatHours(value);
    if (hours.length) return hours.join('; ');
  }
  return JSON.stringify(value);
}

export const CHANGE_STATUS_TEXT: Record<string, { label: string; tone: string }> = {
  PENDING: { label: 'Waiting for review', tone: 'bg-amber-50 text-amber-800' },
  APPROVED: { label: 'Applied', tone: 'bg-emerald-50 text-emerald-800' },
  REJECTED: { label: 'Not approved', tone: 'bg-rose-50 text-rose-800' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'bg-slate-100 text-slate-700' },
};
