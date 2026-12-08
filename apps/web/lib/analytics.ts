/**
 * GA4 events (PRD 22.1). Never pass registration numbers, document details, contact details or
 * any form contents: only the event name and non-identifying context.
 */
export type AnalyticsEvent =
  | 'search_submitted'
  | 'search_results_viewed'
  | 'professional_profile_viewed'
  | 'institution_profile_viewed'
  | 'sign_up'
  | 'claim_started'
  | 'claim_submitted'
  | 'correction_requested';

type Params = Record<string, string | number | boolean | undefined>;
type Gtag = (...args: unknown[]) => void;

export function track(event: AnalyticsEvent, params: Params = {}) {
  if (typeof window === 'undefined') return;
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  gtag?.('event', event, params);
}

/** Pages that never send page views to analytics: accounts, staff tools and claims. */
export function isPrivatePath(pathname: string): boolean {
  return /^\/(admin|account|claim-profile|verify-email|login|signup)(\/|$)/.test(pathname);
}
