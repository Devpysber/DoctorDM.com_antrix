import Link from 'next/link';
import type { PlaceLink } from '@/lib/place-index';

/** A titled group of links to related landing pages, with how many listings each one has. */
export function LandingLinks({
  title,
  links,
  suffix = '',
  max = 24,
}: {
  title: string;
  links: PlaceLink[];
  /** Added to each label, e.g. " in Mumbai", so the link text says where it goes. */
  suffix?: string;
  max?: number;
}) {
  if (!links.length) return null;
  return (
    <nav aria-label={title}>
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="mt-4 flex flex-wrap gap-2">
        {links.slice(0, max).map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="flex items-center gap-2 rounded-full border border-border bg-card py-1.5 pl-3.5 pr-2 text-sm transition hover:border-primary/40 hover:text-primary"
            >
              <span>
                {l.label}
                {suffix}
              </span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                <span className="sr-only">(</span>
                {l.count}
                <span className="sr-only"> listed)</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
