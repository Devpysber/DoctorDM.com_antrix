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
  | 'correction_requested'
  | 'share';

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

/**
 * Pages where the Meta Pixel may run (with the visitor's advertising consent): the pages for
 * doctors and clinics that DoctorDM's ads point to, and the claim and sign-up steps after them.
 * Never patient search, listing or profile pages: what a patient looks for is health data, and
 * it is not shared with an ad platform.
 */
export function isAdAudiencePath(pathname: string): boolean {
  return /^\/(professionals|institutions|claim-profile|institution-registration|signup)(\/|$)/.test(
    pathname,
  );
}

export type AdEvent = 'Lead' | 'CompleteRegistration';
type Fbq = (...args: unknown[]) => void;

/**
 * Sends a Meta Pixel standard event, only if the pixel is loaded (consent given) and the visitor
 * is on an ad-audience page. No parameters: never names, contact details or registration data.
 */
export function trackAd(event: AdEvent) {
  if (typeof window === 'undefined') return;
  if (!isAdAudiencePath(window.location.pathname)) return;
  const fbq = (window as unknown as { fbq?: Fbq }).fbq;
  fbq?.('track', event);
}
