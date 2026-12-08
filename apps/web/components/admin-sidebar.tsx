'use client';

import { cn } from '@doctordm/ui';
import { ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getMe, type Me } from '@/lib/client-api';
import { ADMIN_NAV } from './admin-nav';

/** Staff sidebar: sections of admin pages, filtered by the signed-in user's permissions. */
export function AdminSidebar() {
  const pathname = usePathname();
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    void getMe().then(setMe);
  }, []);

  const allowed = (p: string) => me?.permissions.includes(p) ?? false;
  // The most specific matching link is active ("/admin/imports/history/" over "/admin/imports/").
  const active = ADMIN_NAV.flatMap((s) => s.items)
    .filter((i) => pathname === i.href || pathname.startsWith(i.href) || `${pathname}/` === i.href)
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <nav aria-label="Staff pages" className="space-y-6 text-sm">
      {ADMIN_NAV.map((section) => {
        const items = section.items.filter((i) => me === undefined || allowed(i.permission));
        if (!items.length) return null;
        const isClosed = closed[section.title];
        return (
          <div key={section.title}>
            <button
              type="button"
              onClick={() => setClosed((c) => ({ ...c, [section.title]: !isClosed }))}
              className="mb-2 flex w-full items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
              aria-expanded={!isClosed}
            >
              <ChevronDown
                className={cn('size-3 transition-transform', isClosed && '-rotate-90')}
              />
              {section.title}
            </button>
            {!isClosed && (
              <ul className="space-y-1">
                {items.map(({ href, label, icon: Icon }) => {
                  const on = href === active;
                  return (
                    <li key={href}>
                      <Link
                        href={href}
                        aria-current={on ? 'page' : undefined}
                        className={cn(
                          'flex items-center gap-3 rounded-lg border-l-[3px] px-3 py-2.5 font-medium transition-colors',
                          on
                            ? 'border-primary bg-primary-soft text-primary'
                            : 'border-transparent text-secondary hover:bg-muted',
                        )}
                      >
                        <Icon className="size-[18px]" aria-hidden />
                        {label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
      {me === null && (
        <p className="px-3 text-xs text-muted-foreground">
          <Link href="/login/?next=/admin/claims/" className="text-primary underline">
            Log in
          </Link>{' '}
          with a staff account.
        </p>
      )}
    </nav>
  );
}
