import type { RequestType } from '@doctordm/validation';

/** What people can ask for on /report/, in the order shown. Also names the types for staff. */
export const REQUEST_LABELS: Record<RequestType, string> = {
  LISTING_CORRECTION: 'Something on a listing is wrong',
  LISTING_REMOVAL: 'Remove my listing',
  CONTENT_COMPLAINT: 'Report unlawful or misleading content',
  ACCESS: 'Get a copy of my personal data',
  CORRECTION: 'Correct my personal data',
  ERASURE: 'Delete my personal data',
  WITHDRAW_CONSENT: 'Withdraw my consent',
  GRIEVANCE: 'Complain to the Grievance Officer',
};

export function isRequestType(v: string | undefined): v is RequestType {
  return !!v && Object.hasOwn(REQUEST_LABELS, v);
}
