'use client';

import { Button, cn } from '@doctordm/ui';
import { MessageCircle, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Field, FormError, TextInput, inputCls } from '@/components/form';
import { ApiError, api, fieldErrors } from '@/lib/client-api';

/** Opens the WhatsApp dialog from anywhere on the page (e.g. a profile's own button). */
export const WHATSAPP_EVENT = 'ddm:whatsapp';

type Listing = { kind: 'institution' | 'professional'; slug: string; name: string };

/** Pages where the floating button would get in the way of staff or account work. */
const HIDDEN =
  /^\/(admin|account|dashboard|claim-profile|login|signup|verify-email|email-preferences)(\/|$)/;
/** Pages for doctors and clinics (where ads land): the chat is about getting listed. */
const FOR_PROFESSIONALS = /^\/(professionals|institutions|institution-registration)(\/|$)/;
/** Profile pages have a fixed action bar at the bottom on phones: sit above it. */
const PROFILE = /^\/(hospital|clinic|professional)\/[^/]+\/?$/;

/** The listing the visitor is looking at, read from the marker the profile page renders. */
function currentListing(): Listing | null {
  const el = document.querySelector<HTMLElement>('[data-wa-listing]');
  const { kind, slug, name } = el?.dataset ?? {};
  if (!slug || !name || (kind !== 'institution' && kind !== 'professional')) return null;
  return { kind, slug, name };
}

/** Invisible marker on a profile page, so the WhatsApp button knows which listing it is. */
export function WhatsAppListingMarker(l: Listing) {
  return (
    <span hidden data-wa-listing="" data-kind={l.kind} data-slug={l.slug} data-name={l.name} />
  );
}

/** "WhatsApp" button for a profile's action row. Opens the same dialog as the floating one. */
export function WhatsAppInlineButton({ className }: { className?: string }) {
  return (
    <Button
      variant="outline"
      className={className}
      onClick={() => window.dispatchEvent(new Event(WHATSAPP_EVENT))}
    >
      <MessageCircle className="h-4 w-4 text-[#128c4a]" aria-hidden /> WhatsApp
    </Button>
  );
}

/**
 * Site-wide WhatsApp support button (shown once staff save DoctorDM's number). The visitor
 * leaves a name and mobile first: that becomes a patient contact and a lead for the listing they
 * are looking at, so the team can follow up even if the chat goes quiet. WhatsApp then opens
 * with the message typed in, quoting the listing and a reference code.
 */
export function WhatsAppButton({ enabled }: { enabled: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [listing, setListing] = useState<Listing | null>(null);

  const show = useCallback(() => {
    const l = currentListing();
    setListing(l);
    setOpen(true);
    if (l) beacon(window.location.pathname, 'whatsapp_open');
  }, []);

  useEffect(() => {
    window.addEventListener(WHATSAPP_EVENT, show);
    return () => window.removeEventListener(WHATSAPP_EVENT, show);
  }, [show]);

  if (!enabled || HIDDEN.test(pathname)) return null;
  return (
    <>
      <button
        type="button"
        onClick={show}
        aria-label="Chat with DoctorDM on WhatsApp"
        className={cn(
          'fixed right-4 z-40 flex h-14 items-center gap-2 rounded-full bg-[#128c4a] pl-4 pr-5 text-sm font-semibold text-white shadow-lg transition hover:bg-[#0f7a40] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#128c4a]/30 sm:bottom-6',
          PROFILE.test(pathname) ? 'bottom-24' : 'bottom-5',
        )}
      >
        <MessageCircle className="h-6 w-6" aria-hidden />
        <span className="hidden sm:inline">WhatsApp us</span>
      </button>
      {open && (
        <WhatsAppDialog
          listing={listing}
          forProfessionals={FOR_PROFESSIONALS.test(pathname)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function WhatsAppDialog({
  listing,
  forProfessionals = false,
  onClose,
}: {
  listing: Listing | null;
  forProfessionals?: boolean;
  onClose: () => void;
}) {
  const [form, setForm] = useState({ name: '', phone: '', email: '', need: '', website: '' });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [link, setLink] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const name = listing?.name.replace(/^\[SAMPLE\]\s*/, '');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    dialog.current?.querySelector<HTMLElement>('input')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (form.name.trim().length < 2) local.name = 'Enter your name';
    if (!consent) local.consent = 'Please confirm to continue';
    setFields(local);
    setError(null);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const r = await api<{ url: string; ref: string }>('/whatsapp/leads', {
        method: 'POST',
        json: {
          ...(listing ? { subjectType: listing.kind, slug: listing.slug } : {}),
          ...form,
          pagePath: window.location.pathname,
          consent,
        },
      });
      setLink(r.url);
      // Same tab: popup blockers stop new windows opened after an await.
      window.location.assign(r.url);
    } catch (err) {
      setFields(fieldErrors(err));
      setError(
        err instanceof ApiError && err.status === 429
          ? 'Too many attempts. Please wait a few minutes and try again.'
          : err instanceof ApiError
            ? err.message
            : 'Could not open WhatsApp. Please try again.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wa-title"
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-card p-6 shadow-xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="wa-title" className="flex items-center gap-2 text-xl font-bold">
              <MessageCircle className="h-5 w-5 text-[#128c4a]" aria-hidden /> Chat on WhatsApp
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {name
                ? `Ask DoctorDM about ${name}. We'll help you reach them.`
                : forProfessionals
                  ? 'Questions about getting listed or claiming your free profile? Our team will help on WhatsApp.'
                  : 'Ask DoctorDM to help you find a doctor, clinic or hospital.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1 text-muted-foreground hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {link ? (
          <div className="mt-6 space-y-4 text-sm">
            <p>Opening WhatsApp… If nothing happens, use the button below.</p>
            <Button asChild className="w-full bg-[#128c4a] hover:bg-[#0f7a40]">
              <a href={link}>Open WhatsApp</a>
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-4" noValidate>
            <Field label="Your name" error={fields.name}>
              <TextInput
                value={form.name}
                onChange={(e) => set('name')(e.target.value)}
                autoComplete="name"
                invalid={Boolean(fields.name)}
                required
              />
            </Field>
            <Field
              label="Mobile number"
              error={fields.phone}
              hint="We use it to follow up if the chat goes quiet."
            >
              <TextInput
                value={form.phone}
                onChange={(e) => set('phone')(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
                placeholder="98xxx xxxxx"
                invalid={Boolean(fields.phone)}
                required
              />
            </Field>
            <Field label="Email (optional)" error={fields.email}>
              <TextInput
                type="email"
                value={form.email}
                onChange={(e) => set('email')(e.target.value)}
                autoComplete="email"
                invalid={Boolean(fields.email)}
              />
            </Field>
            <Field
              label="What do you need? (optional)"
              error={fields.need}
              hint={
                forProfessionals
                  ? 'For example: my clinic is listed and I want to claim it.'
                  : "For example: an appointment, timings, fees. Please don't share medical reports here."
              }
            >
              <textarea
                value={form.need}
                onChange={(e) => set('need')(e.target.value)}
                maxLength={300}
                rows={2}
                className={cn(inputCls, 'h-auto py-2')}
              />
            </Field>
            {/* Honeypot: hidden from people, filled by bots. */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden
              className="hidden"
              value={form.website}
              onChange={(e) => set('website')(e.target.value)}
            />
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1"
              />
              <span>
                I am 18 or older and I agree that DoctorDM may save my details
                {name ? `, share them with ${name},` : ''} and contact me about this request (
                <Link href="/privacy/" className="text-primary underline">
                  privacy notice
                </Link>
                ).
                {fields.consent && (
                  <span className="mt-1 block text-xs text-red-600">{fields.consent}</span>
                )}
              </span>
            </label>
            <FormError message={error} />
            <Button
              type="submit"
              disabled={busy}
              className="h-11 w-full bg-[#128c4a] hover:bg-[#0f7a40]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
              {busy ? 'Opening…' : 'Continue to WhatsApp'}
            </Button>
            <p className="text-xs text-muted-foreground">
              Not for emergencies. In an emergency call 112 or go to the nearest hospital.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}

/** Cookieless first-party counter (no identifiers). Bots and private pages are ignored server-side. */
export function beacon(path: string, event: 'view' | 'whatsapp_open' = 'view') {
  try {
    const body = new Blob([JSON.stringify({ path, event })], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/v1/track/', body))
      void fetch('/api/v1/track/', { method: 'POST', body, keepalive: true, credentials: 'omit' });
  } catch {
    // Counting must never break the page.
  }
}

/** Counts one view per page per browser tab session. */
export function PageBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (HIDDEN.test(pathname)) return;
    const key = `ddm:viewed:${pathname}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      // Private mode without storage: count anyway.
    }
    beacon(pathname);
  }, [pathname]);
  return null;
}
