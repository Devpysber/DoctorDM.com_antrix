'use client';

import { useSyncExternalStore } from 'react';

/**
 * Cookie consent (DPDP Act 2023, section 6): analytics and session recordings run only after the
 * visitor says yes to each, and the choice can be changed or withdrawn at any time from the
 * footer. Strictly necessary cookies (sign-in session, security) need no consent.
 *
 * Bump CONSENT_VERSION when the purposes change, so every visitor is asked again.
 */
export const CONSENT_VERSION = 2;
const STORAGE_KEY = 'ddm_consent';
const CHANGE_EVENT = 'ddm:consent-change';
const OPEN_EVENT = 'ddm:consent-open';
/** Consent is asked again after six months. */
const MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

export type ConsentChoice = {
  /** Google Analytics 4: page views and the events in lib/analytics.ts. */
  analytics: boolean;
  /** Microsoft Clarity: masked session recordings and heatmaps. */
  recordings: boolean;
  /**
   * Meta Pixel, on the pages for doctors and clinics only (components/meta-pixel): measures and
   * reaches professionals who visited DoctorDM's listing pages. Never on patient search pages.
   */
  advertising: boolean;
};

export type StoredConsent = ConsentChoice & { version: number; decidedAt: string };

/** Cookies set by GA4 and Clarity; removed when consent is withdrawn. */
const ANALYTICS_COOKIE = /^(_ga|_gid|_gat)/;
const RECORDING_COOKIE = /^(_clck|_clsk|CLID|MUID|ANONCHK|SM|MR)$/;
/** First-party cookies set by the Meta Pixel. */
const ADVERTISING_COOKIE = /^(_fbp|_fbc)$/;

export function parseConsent(raw: string | null): StoredConsent | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<StoredConsent>;
    if (v.version !== CONSENT_VERSION || typeof v.decidedAt !== 'string') return null;
    const age = (Date.now() - Date.parse(v.decidedAt)) / 1000;
    if (!(age >= 0 && age < MAX_AGE_SECONDS)) return null;
    return {
      version: v.version,
      decidedAt: v.decidedAt,
      analytics: v.analytics === true,
      recordings: v.recordings === true,
      advertising: v.advertising === true,
    };
  } catch {
    return null;
  }
}

let cachedRaw: string | null | undefined;
let cached: StoredConsent | null = null;

function readConsent(): StoredConsent | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage blocked: treat as "not decided"; nothing optional loads.
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseConsent(raw);
  }
  return cached;
}

function expireCookies(pattern: RegExp) {
  const host = window.location.hostname;
  const parts = host.split('.');
  // GA sets its cookies on the registrable domain, so try every parent domain too.
  const domains = ['', ...parts.map((_, i) => `; domain=.${parts.slice(i).join('.')}`)];
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0]?.trim();
    if (!name || !pattern.test(name)) continue;
    for (const d of domains) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d}`;
    }
  }
}

export function saveConsent(choice: ConsentChoice) {
  const before = readConsent();
  const value: StoredConsent = {
    ...choice,
    version: CONSENT_VERSION,
    decidedAt: new Date().toISOString(),
  };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage blocked: the choice lasts for this page only.
    cachedRaw = JSON.stringify(value);
    cached = value;
  }
  if (!choice.analytics) expireCookies(ANALYTICS_COOKIE);
  if (!choice.recordings) expireCookies(RECORDING_COOKIE);
  if (!choice.advertising) expireCookies(ADVERTISING_COOKIE);
  window.dispatchEvent(new Event(CHANGE_EVENT));
  // Scripts that already ran cannot be unloaded: reload so a withdrawal takes effect at once.
  if (
    (before?.analytics && !choice.analytics) ||
    (before?.recordings && !choice.recordings) ||
    (before?.advertising && !choice.advertising)
  ) {
    window.location.reload();
  }
}

/** Opens the consent panel again (footer "Cookie settings"). */
export function openConsentSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function onConsentSettingsOpened(cb: () => void) {
  window.addEventListener(OPEN_EVENT, cb);
  return () => window.removeEventListener(OPEN_EVENT, cb);
}

function subscribe(cb: () => void) {
  window.addEventListener(CHANGE_EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(CHANGE_EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

/**
 * The visitor's stored choice: `undefined` while rendering on the server (decide nothing yet),
 * `null` when they have not chosen, otherwise their choice.
 */
export function useConsent(): StoredConsent | null | undefined {
  return useSyncExternalStore(subscribe, readConsent, () => undefined);
}
