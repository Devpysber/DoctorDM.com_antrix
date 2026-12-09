import { CookieSettingsLink } from '@/components/cookie-consent';
import Link from 'next/link';
import { LogoMark } from './logo';
import { type PopularLink, popularSearches } from '@/lib/popular-searches';
import { FOOTER_NAV } from './nav';

export async function SiteFooter() {
  // The footer must never take a page down: without a database, it simply has no popular links.
  const popular = await popularSearches().catch(() => ({
    cities: [] as PopularLink[],
    combos: [] as PopularLink[],
  }));
  const hasPopular = popular.cities.length + popular.combos.length > 0;
  return (
    <footer className="mt-24 bg-secondary text-secondary-foreground">
      {hasPopular && (
        <div className="border-b border-white/10">
          <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
            <h2 className="text-sm font-semibold text-secondary-foreground">Popular searches</h2>
            <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2.5">
              {[...popular.cities, ...popular.combos].map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="text-sm text-secondary-foreground/70 hover:text-secondary-foreground"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="max-w-xs">
          <div className="flex items-center gap-2">
            <LogoMark />
            <span className="font-heading text-xl font-bold">DoctorDM</span>
          </div>
          <p className="mt-4 text-sm text-secondary-foreground/75">
            Find Healthcare. Verify Information. Stay Connected.
          </p>
          <p className="mt-4 text-xs text-secondary-foreground/60">
            DoctorDM shares factual information about healthcare professionals and institutions. It
            does not provide medical advice, and verification is not an endorsement of clinical
            competence.
          </p>
        </div>
        {Object.entries(FOOTER_NAV).map(([heading, links]) => (
          <div key={heading}>
            <h2 className="text-sm font-semibold text-secondary-foreground">{heading}</h2>
            <ul className="mt-4 space-y-2.5">
              {links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="text-sm text-secondary-foreground/70 hover:text-secondary-foreground"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-secondary-foreground/60 sm:flex-row sm:justify-between sm:px-6">
          <p>© {new Date().getFullYear()} DoctorDM. A Psyber Technologies product.</p>
          <p>Listings are ordered neutrally. DoctorDM never sells rankings or patient referrals.</p>
          <CookieSettingsLink className="text-left underline-offset-2 hover:text-secondary-foreground hover:underline" />
        </div>
      </div>
    </footer>
  );
}
