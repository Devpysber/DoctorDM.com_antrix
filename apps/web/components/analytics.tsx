'use client';

import { usePathname } from 'next/navigation';
import Script from 'next/script';
import { useEffect } from 'react';
import { isPrivatePath, track, type AnalyticsEvent } from '@/lib/analytics';

type Gtag = (...args: unknown[]) => void;
type GtagWindow = { gtag?: Gtag; dataLayer?: unknown[] };

/** The standard gtag command queue; commands wait in dataLayer until gtag.js has loaded. */
function ensureGtag(id: string): Gtag {
  const w = window as unknown as GtagWindow;
  if (!w.gtag) {
    w.dataLayer = w.dataLayer ?? [];
    w.gtag = function gtag() {
      // gtag.js expects the arguments object itself, not an array.
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer!.push(arguments);
    };
    w.gtag('js', new Date());
    w.gtag('config', id, { send_page_view: false });
  }
  return w.gtag;
}

/**
 * Google Analytics 4 and Microsoft Clarity, loaded only when staff have entered their IDs on
 * /admin/seo/. Page views are sent by hand so that private pages (accounts, staff tools,
 * claims) are never reported. Query strings are not sent: they can hold search text.
 */
export function Analytics({ ga4Id, clarityId }: { ga4Id: string; clarityId: string }) {
  const pathname = usePathname();

  useEffect(() => {
    if (!ga4Id) return;
    const gtag = ensureGtag(ga4Id);
    if (isPrivatePath(pathname)) return;
    gtag('event', 'page_view', {
      page_location: `${window.location.origin}${pathname}`,
      page_path: pathname,
      page_title: document.title,
    });
  }, [ga4Id, pathname]);

  return (
    <>
      {ga4Id && (
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4Id)}`}
          strategy="afterInteractive"
        />
      )}
      {clarityId && (
        <Script id="clarity-init" strategy="afterInteractive">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script",${JSON.stringify(clarityId)});`}
        </Script>
      )}
    </>
  );
}

/** Sends one GA4 event when a page mounts (profile views). */
export function TrackEvent({
  event,
  params,
}: {
  event: AnalyticsEvent;
  params?: Record<string, string | number | boolean | undefined>;
}) {
  const key = JSON.stringify(params ?? {});
  useEffect(() => {
    track(event, JSON.parse(key) as Record<string, string>);
  }, [event, key]);
  return null;
}
