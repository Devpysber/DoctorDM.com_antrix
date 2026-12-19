'use client';

import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect } from 'react';
import { isAdAudiencePath } from '@/lib/analytics';
import { useConsent } from '@/lib/consent';

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
  disablePushState: boolean;
};
type FbqWindow = { fbq?: Fbq; _fbq?: Fbq };

/** Meta's standard command queue: commands wait until fbevents.js has loaded. */
function ensureFbq(pixelId: string): Fbq {
  const w = window as unknown as FbqWindow;
  if (!w.fbq) {
    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    } as Fbq;
    fbq.queue = [];
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = '2.0';
    // No automatic page views on client-side navigation and no automatic button tracking:
    // only the page views sent below, for professional pages, reach Meta.
    fbq.disablePushState = true;
    w.fbq = fbq;
    w._fbq = fbq;
    fbq('set', 'autoConfig', false, pixelId);
    fbq('init', pixelId);
  }
  return w.fbq;
}

/**
 * Meta Pixel for DoctorDM's ads to doctors and clinics. Loads only when staff have entered a
 * pixel ID on /admin/seo/, the visitor said yes to "Advertising" in the cookie banner, AND the
 * visitor is on a page for professionals (lib/analytics isAdAudiencePath). Patient search,
 * listing and profile pages are never reported, even later in the same tab.
 */
export function MetaPixel({ pixelId }: { pixelId: string }) {
  const pathname = usePathname();
  const consent = useConsent();
  const load = Boolean(pixelId) && consent?.advertising === true && isAdAudiencePath(pathname);

  useEffect(() => {
    if (!load) return;
    ensureFbq(pixelId)('track', 'PageView');
  }, [load, pixelId, pathname]);

  if (!load) return null;
  return (
    <Script
      id="meta-pixel"
      src="https://connect.facebook.net/en_US/fbevents.js"
      strategy="afterInteractive"
    />
  );
}
