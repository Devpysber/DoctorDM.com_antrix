'use client';

import type { OccasionDecoration, PublicOccasionTheme } from '@doctordm/shared';
import { cn } from '@doctordm/ui';
import { ArrowRight, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  createContext,
  type CSSProperties,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';
import { api } from '@/lib/client-api';

/**
 * Occasion themes on the public site (admin "Occasion theme"). Only the look changes: colours,
 * a greeting strip, short decorations, a logo badge and banners. Listings, contact gating and
 * staff pages are never touched.
 */

type Ctx = { theme: PublicOccasionTheme | null; preview: boolean; exitPreview: () => void };
const OccasionContext = createContext<Ctx>({ theme: null, preview: false, exitPreview: () => {} });

const PREVIEW_PARAM = 'occasion-preview';
const PREVIEW_KEY = 'ddm:occasion-preview';
const TAP_KEY = 'ddm:occasion-tap';

/** Staff pages never change. Account and dashboard pages get only the light touches. */
const STAFF = /^\/(admin|__staging)(\/|$)/;
const DASHBOARD =
  /^\/(account|dashboard|claim-profile|login|signup|verify-email|email-preferences)(\/|$)/;

function zone(pathname: string): 'staff' | 'dashboard' | 'public' {
  if (STAFF.test(pathname)) return 'staff';
  if (DASHBOARD.test(pathname)) return 'dashboard';
  return 'public';
}

function send(body: object) {
  try {
    const blob = new Blob([JSON.stringify(body)], { type: 'application/json' });
    if (!navigator.sendBeacon?.('/api/v1/occasions/track/', blob))
      void fetch('/api/v1/occasions/track/', {
        method: 'POST',
        body: blob,
        keepalive: true,
        credentials: 'omit',
      });
  } catch {
    // Counting must never break the page.
  }
}

/** Called by the callback and enquiry forms after a successful send. */
export function noteOccasionLead() {
  try {
    const key = sessionStorage.getItem(TAP_KEY);
    if (!key) return;
    sessionStorage.removeItem(TAP_KEY);
    send({ key, event: 'lead' });
  } catch {
    // ignore
  }
}

export function OccasionProvider({
  live,
  children,
}: {
  live: PublicOccasionTheme | null;
  children: ReactNode;
}) {
  const [preview, setPreview] = useState<PublicOccasionTheme | null>(null);
  const pathname = usePathname();

  // Staff preview: ?occasion-preview=<key> on any page, kept for this tab only.
  useEffect(() => {
    const url = new URL(window.location.href);
    const asked = url.searchParams.get(PREVIEW_PARAM);
    let key: string | null;
    try {
      if (asked === 'off') sessionStorage.removeItem(PREVIEW_KEY);
      key = asked && asked !== 'off' ? asked : sessionStorage.getItem(PREVIEW_KEY);
    } catch {
      key = asked;
    }
    if (!key) return;
    api<PublicOccasionTheme>(`/admin/occasions/preview/${encodeURIComponent(key)}`)
      .then((t) => {
        setPreview(t);
        try {
          sessionStorage.setItem(PREVIEW_KEY, t.key);
        } catch {
          // ignore
        }
      })
      .catch(() => setPreview(null)); // Not staff: visitors never see a preview.
  }, []);

  const theme = preview ?? live;

  // One count per page per tab while a theme is live (never for previews or staff pages).
  useEffect(() => {
    if (!live || preview || zone(pathname) === 'staff') return;
    const k = `ddm:occasion-view:${live.key}:${pathname}`;
    try {
      if (sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, '1');
    } catch {
      // count anyway
    }
    send({ key: live.key, event: 'view' });
  }, [live, preview, pathname]);

  const exitPreview = () => {
    try {
      sessionStorage.removeItem(PREVIEW_KEY);
    } catch {
      // ignore
    }
    setPreview(null);
  };

  return (
    <OccasionContext.Provider value={{ theme, preview: Boolean(preview), exitPreview }}>
      {children}
    </OccasionContext.Provider>
  );
}

function useOccasion() {
  const ctx = useContext(OccasionContext);
  const pathname = usePathname();
  const z = zone(pathname);
  const t = ctx.theme;
  if (!t || z === 'staff' || (z === 'dashboard' && !t.parts.dashboards))
    return { ...ctx, t: null, z };
  return { ...ctx, t, z };
}

function tap(t: PublicOccasionTheme, part: 'greeting' | 'banner', preview: boolean) {
  if (preview) return;
  send({ key: t.key, event: 'tap', part });
  try {
    sessionStorage.setItem(TAP_KEY, t.key);
  } catch {
    // ignore
  }
}

/** Colours, greeting strip, decorations and logo badge. Rendered above the site header. */
export function OccasionChrome() {
  const { t, z, preview, exitPreview } = useOccasion();
  if (!t) return null;
  const p = t.parts;
  const colours = p.colours && z === 'public';
  const css = [
    colours &&
      `--primary:${t.primary};--primary-soft:${t.primarySoft};--ring:${t.primary};--accent:${t.accent};`,
    p.logoBadge && `--occasion-badge:"${t.emoji}";`,
  ]
    .filter(Boolean)
    .join('');

  return (
    <>
      {css && <style>{`:root{${css}}`}</style>}
      {preview && (
        <div className="flex items-center justify-center gap-3 bg-secondary px-4 py-1.5 text-xs font-medium text-secondary-foreground">
          Preview of the {t.name} theme. Only you can see it.
          <button
            type="button"
            onClick={exitPreview}
            className="inline-flex items-center gap-1 rounded-full border border-white/30 px-2 py-0.5 hover:bg-white/10"
          >
            <X className="h-3 w-3" aria-hidden /> Exit preview
          </button>
        </div>
      )}
      {p.greeting && (
        <div
          className="occasion-strip relative text-white"
          style={{ backgroundImage: `linear-gradient(90deg, ${t.from}, ${t.to})` }}
          data-occasion={t.key}
        >
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-2 text-center text-sm">
            <span aria-hidden>{t.emoji}</span>
            <span className="font-medium">{t.greeting}</span>
            {z === 'public' && (
              <Link
                href="/find-a-doctor/"
                onClick={() => tap(t, 'greeting', preview)}
                className="ml-1 hidden shrink-0 items-center gap-1 font-semibold underline underline-offset-2 sm:inline-flex"
              >
                Find care near you <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            )}
          </div>
          {p.decorations && <span className="occasion-lights" aria-hidden />}
        </div>
      )}
      {p.decorations && <Falling kind={t.decoration} id={t.key} preview={preview} />}
    </>
  );
}

const SYMBOLS: Record<OccasionDecoration, string[]> = {
  lights: ['✦'],
  snow: ['❄', '❅', '•'],
  stars: ['✦', '✧', '·'],
  diyas: ['🪔', '✦'],
  colours: ['●'],
  kites: ['🪁'],
  flags: ['●'],
  flowers: ['🌼', '🌸', '✿'],
  moon: ['☾', '✦', '✧'],
  hearts: ['♥', '✦'],
};
const TINTS: Partial<Record<OccasionDecoration, string[]>> = {
  colours: ['#ec4899', '#8b5cf6', '#f59e0b', '#10b981', '#3b82f6'],
  flags: ['#f97316', '#ffffff', '#16a34a'],
  snow: ['#bfdbfe', '#e0f2fe'],
  hearts: ['#f43f5e', '#fb7185'],
  stars: ['#fbbf24', '#fde68a'],
  moon: ['#fbbf24', '#fde68a'],
};

/**
 * A short shower over the first screen: once per occasion per tab, for about a minute.
 * Hidden for visitors who ask for reduced motion (CSS), and never blocks clicks.
 */
function Falling({
  kind,
  id,
  preview,
}: {
  kind: OccasionDecoration;
  id: string;
  preview: boolean;
}) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const k = `ddm:occasion-shower:${id}`;
    try {
      if (!preview && sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, '1');
    } catch {
      // show once anyway
    }
    setOn(true);
    const timer = setTimeout(() => setOn(false), 60_000);
    return () => clearTimeout(timer);
  }, [id, preview]);
  if (!on) return null;
  const symbols = SYMBOLS[kind];
  const tints = TINTS[kind];
  return (
    <div className="occasion-shower" aria-hidden>
      {Array.from({ length: 18 }, (_, i) => {
        const style = {
          left: `${(i * 37) % 100}%`,
          animationDelay: `${(i * 0.9) % 9}s`,
          animationDuration: `${9 + ((i * 7) % 6)}s`,
          fontSize: `${12 + ((i * 5) % 10)}px`,
          color: tints ? tints[i % tints.length] : undefined,
        } as CSSProperties;
        return (
          <span key={i} style={style}>
            {symbols[i % symbols.length]}
          </span>
        );
      })}
    </div>
  );
}

/** Festive banner for the home and directory pages. */
export function OccasionBanner({ className }: { className?: string }) {
  const { t, z, preview } = useOccasion();
  if (!t || !t.parts.banners || z !== 'public') return null;
  return (
    <div className={cn('mx-auto max-w-7xl px-4 sm:px-6', className)}>
      <Link
        href="/find-a-doctor/"
        onClick={() => tap(t, 'banner', preview)}
        data-occasion-banner={t.key}
        className="group relative flex items-center gap-4 overflow-hidden rounded-2xl px-5 py-4 text-white shadow-sm sm:px-6"
        style={{ backgroundImage: `linear-gradient(110deg, ${t.from}, ${t.to})` }}
      >
        <span className="text-3xl" aria-hidden>
          {t.emoji}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-heading text-base font-bold sm:text-lg">{t.name}</span>
          <span className="block text-sm text-white/90">{t.banner}</span>
        </span>
        <span className="hidden shrink-0 items-center gap-1 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold group-hover:bg-white/25 sm:inline-flex">
          Find care <ArrowRight className="h-4 w-4" aria-hidden />
        </span>
      </Link>
    </div>
  );
}
