/** Plain-English labels for the admin import pages. */
export const OUTCOME_TEXT: Record<string, { label: string; tone: string }> = {
  CREATED: { label: 'New', tone: 'bg-emerald-50 text-emerald-700' },
  MATCHED_EXISTING: { label: 'Already listed', tone: 'bg-sky-50 text-sky-700' },
  UPDATED_EXISTING: { label: 'Updated', tone: 'bg-blue-50 text-blue-700' },
  DUPLICATE_IN_BATCH: { label: 'Repeat in file', tone: 'bg-amber-50 text-amber-800' },
  SKIPPED: { label: 'Skipped', tone: 'bg-slate-100 text-slate-700' },
  ERROR: { label: 'Error', tone: 'bg-red-50 text-red-700' },
};

export const SKIP_TEXT: Record<string, string> = {
  NOT_HEALTHCARE: 'Not a healthcare business',
  OUTSIDE_INDIA: 'Outside India',
  NO_NAME: 'No name',
  NO_POSTAL_CODE: 'No PIN code',
  NO_CITY: 'No city',
  NO_STATE: 'No state',
  EXCLUDED_CITY: 'City left out',
  NO_DOCTOR_NAME: "No doctor's name",
  NOT_A_PERSON: 'Doctor row names a clinic, not a person',
  NO_PRACTICE_OR_REGISTRATION: 'Doctor without a practice or registration number',
  UNKNOWN_CATEGORY: 'Doctor category unknown',
};

export const TYPE_TEXT: Record<string, string> = {
  HOSPITAL: 'Hospital',
  CLINIC: 'Clinic',
  DIAGNOSTIC_CENTRE: 'Diagnostic centre',
  DENTAL_CLINIC: 'Dental clinic',
  PHYSIOTHERAPY_CENTRE: 'Physiotherapy centre',
  HEALTHCARE_CENTRE: 'Healthcare centre',
  OTHER: 'Other',
  DOCTOR: 'Doctor',
};

export const BATCH_STATUS_TEXT: Record<string, { label: string; tone: string }> = {
  DRAFT: { label: 'Not started', tone: 'bg-slate-100 text-slate-700' },
  RUNNING: { label: 'Running', tone: 'bg-blue-50 text-blue-700' },
  COMPLETED: { label: 'Completed', tone: 'bg-emerald-50 text-emerald-700' },
  FAILED: { label: 'Failed', tone: 'bg-red-50 text-red-700' },
  CANCELLED: { label: 'Stopped', tone: 'bg-amber-50 text-amber-800' },
};

export const SOURCE_TEXT: Record<string, string> = {
  'google-maps-csv': 'Google Maps listing export',
  'bing-maps-xlsx': 'Bing Maps listing export',
  generic: 'Spreadsheet (DoctorDM template or your own columns)',
};

export function Pill({ text }: { text: { label: string; tone: string } | undefined }) {
  if (!text) return null;
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${text.tone}`}
    >
      {text.label}
    </span>
  );
}
