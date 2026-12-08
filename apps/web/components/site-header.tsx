'use client';

import { Button, cn } from '@doctordm/ui';
import { Menu, Search, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getMe } from '@/lib/client-api';
import { Logo } from './logo';
import { AUDIENCE_NAV, MAIN_NAV } from './nav';

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    void getMe().then((me) => setSignedIn(Boolean(me)));
  }, [pathname]);
  const account = signedIn
    ? { href: '/account/', label: 'My account' }
    : { href: '/login/', label: 'Log in' };
  const isActive = (href: string) => pathname === href || pathname.startsWith(href);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/75">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="hidden flex-1 items-center gap-1 lg:flex">
          {MAIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
                isActive(item.href) && 'bg-primary-soft text-primary',
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <Link
            href="/find-a-doctor/"
            aria-label="Search"
            className="rounded-md p-2 text-muted-foreground hover:bg-muted"
          >
            <Search className="h-5 w-5" />
          </Link>
          <Button variant="ghost" size="sm" asChild>
            <Link href={account.href}>{account.label}</Link>
          </Button>
          <Button variant="accent" size="sm" asChild>
            <Link href="/claim-profile/">Claim Your Profile</Link>
          </Button>
        </div>
        <button
          type="button"
          className="ml-auto rounded-md p-2 text-secondary hover:bg-muted lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>
      {open && (
        <nav
          id="mobile-nav"
          aria-label="Mobile"
          className="border-t border-border bg-card px-4 pb-4 lg:hidden"
        >
          <ul className="grid gap-1 py-2">
            {[...MAIN_NAV, ...AUDIENCE_NAV].map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className="block rounded-md px-3 py-2.5 text-base font-medium text-secondary hover:bg-muted"
                >
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" asChild>
              <Link href={account.href}>{account.label}</Link>
            </Button>
            <Button variant="accent" asChild>
              <Link href="/claim-profile/">Claim Profile</Link>
            </Button>
          </div>
        </nav>
      )}
    </header>
  );
}
