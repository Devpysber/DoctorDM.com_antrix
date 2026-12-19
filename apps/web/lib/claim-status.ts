/** Plain-language claim statuses (PRD 7.5) for claimants and staff. */
export const CLAIM_STATUS_TEXT: Record<string, { label: string; tone: string; help: string }> = {
  DRAFT: { label: 'Draft', tone: 'bg-slate-100 text-slate-700', help: 'Not submitted yet.' },
  SUBMITTED: { label: 'Submitted', tone: 'bg-sky-50 text-sky-800', help: 'We have your details.' },
  PENDING_CONTACT_VERIFICATION: {
    label: 'Verify contact email',
    tone: 'bg-amber-50 text-amber-800',
    help: 'Enter the code we emailed to your contact address.',
  },
  AWAITING_DOCUMENTS: {
    label: 'Upload documents',
    tone: 'bg-amber-50 text-amber-800',
    help: 'Upload the documents listed, then submit.',
  },
  UNDER_REVIEW: {
    label: 'Under review',
    tone: 'bg-sky-50 text-sky-800',
    help: 'Our verification team is checking your details against the official register.',
  },
  ADDITIONAL_INFORMATION_REQUIRED: {
    label: 'More information needed',
    tone: 'bg-amber-50 text-amber-800',
    help: 'Read the note from our team, upload what is asked for, then submit again.',
  },
  APPROVED: {
    label: 'Approved',
    tone: 'bg-emerald-50 text-emerald-800',
    help: 'Your account now manages this profile.',
  },
  REJECTED: {
    label: 'Not approved',
    tone: 'bg-rose-50 text-rose-800',
    help: 'See the reason below.',
  },
  WITHDRAWN: {
    label: 'Withdrawn',
    tone: 'bg-slate-100 text-slate-700',
    help: 'You withdrew this claim.',
  },
  SUSPENDED: {
    label: 'Suspended',
    tone: 'bg-rose-50 text-rose-800',
    help: 'Access from this claim is suspended.',
  },
};

export const DOCUMENT_TYPE_TEXT: Record<string, string> = {
  REGISTRATION_CERTIFICATE: 'Registration certificate',
  GOVERNMENT_ID: 'Photo ID (masked Aadhaar, PAN, passport or driving licence)',
  DEGREE_CERTIFICATE: 'Degree certificate',
  AUTHORISATION_LETTER: "Authorisation letter (on the institution's letterhead)",
  INSTITUTION_REGISTRATION:
    'Establishment registration certificate or state licence (Clinical Establishments Act or state act)',
  OTHER: 'Other supporting document',
};
