'use client';

import { Button } from '@doctordm/ui';
import { Navigation, Phone } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError, getMe } from '@/lib/client-api';

type Kind = 'institution' | 'professional';
type Phones = { phones: { id: string; name: string; phone: string }[] };

let signedIn: Promise<boolean> | null = null;
const isSignedIn = () => (signedIn ??= getMe().then(Boolean));

const display = (phone: string) =>
  phone.replace(/\s+/g, '').replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');

/** undefined while checking; one /auth/me call is shared by every button on the page. */
function useSignedIn() {
  const [v, setV] = useState<boolean>();
  useEffect(() => {
    void isSignedIn().then(setV);
  }, []);
  return v;
}

function useLoginRedirect() {
  const router = useRouter();
  const path = usePathname();
  return () => {
    signedIn = null;
    router.push(`/login/?next=${encodeURIComponent(path)}&why=contact`);
  };
}

/**
 * Phone numbers are only for signed-in visitors: the page HTML never contains them. A click
 * asks the API (which checks the session) and then shows the number and dials it.
 */
export function ShowPhone({
  kind,
  slug,
  label = 'Show number',
  iconOnly = false,
  variant = 'outline',
  className,
}: {
  kind: Kind;
  slug: string;
  label?: string;
  iconOnly?: boolean;
  variant?: 'outline' | 'ghost';
  className?: string;
}) {
  const toLogin = useLoginRedirect();
  const [phone, setPhone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  if (phone && !iconOnly) {
    return (
      <Button variant={variant} className={className} asChild>
        <a href={`tel:${phone.replace(/\s+/g, '')}`}>
          <Phone className="h-4 w-4" /> {display(phone)}
        </a>
      </Button>
    );
  }

  async function reveal() {
    if (phone) return void (window.location.href = `tel:${phone.replace(/\s+/g, '')}`);
    setBusy(true);
    try {
      if (!(await isSignedIn())) return toLogin();
      const r = await api<Phones>(`/contact/${kind}/${slug}`);
      const first = r.phones[0]?.phone;
      if (!first) return setNote('No phone number listed.');
      setPhone(first);
      if (iconOnly) window.location.href = `tel:${first.replace(/\s+/g, '')}`;
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return toLogin();
      setNote('Could not load the number. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      className={className}
      onClick={reveal}
      disabled={busy}
      aria-label={iconOnly ? 'Call' : undefined}
      title={note ?? 'Log in to see the phone number'}
    >
      <Phone className={iconOnly ? 'h-5 w-5' : 'h-4 w-4'} />
      {!iconOnly && (note ?? label)}
    </Button>
  );
}

/** Directions open Google Maps for signed-in visitors; others are sent to log in first. */
export function DirectionsButton({
  href,
  label = 'Directions',
  iconOnly = false,
  className,
}: {
  href: string;
  label?: string;
  iconOnly?: boolean;
  className?: string;
}) {
  const toLogin = useLoginRedirect();
  const signedIn = useSignedIn();
  const icon = <Navigation className={iconOnly ? 'h-5 w-5' : 'h-4 w-4'} />;
  if (signedIn) {
    return (
      <Button variant="outline" className={className} asChild>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={iconOnly ? 'Directions' : undefined}
        >
          {icon}
          {!iconOnly && label}
        </a>
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="outline"
      className={className}
      onClick={toLogin}
      aria-label={iconOnly ? 'Directions' : undefined}
      title="Log in to get directions"
    >
      {icon}
      {!iconOnly && label}
    </Button>
  );
}
