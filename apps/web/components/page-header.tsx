import Link from 'next/link';
import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { breadcrumbJsonLd } from '@/lib/jsonld';
import { JsonLd } from './json-ld';

/** Visible breadcrumbs plus matching BreadcrumbList structured data. */
export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
      <JsonLd data={breadcrumbJsonLd(items)} />
      <ol className="flex flex-wrap items-center gap-1">
        <li>
          <Link href="/" className="hover:text-primary">
            Home
          </Link>
        </li>
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-1">
            <ChevronRight className="h-3.5 w-3.5" />
            {item.href ? (
              <Link href={item.href} className="hover:text-primary">
                {item.label}
              </Link>
            ) : (
              <span aria-current="page" className="text-foreground">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function PageHeader({
  title,
  intro,
  breadcrumbs,
  children,
}: {
  title: string;
  intro?: string;
  breadcrumbs: { href?: string; label: string }[];
  children?: ReactNode;
}) {
  return (
    <div className="border-b border-border bg-gradient-to-b from-primary-soft/70 to-background">
      <div className="mx-auto max-w-7xl px-4 pb-10 pt-8 sm:px-6">
        <Breadcrumbs items={breadcrumbs} />
        <h1 className="mt-4 text-3xl font-bold sm:text-4xl">{title}</h1>
        {intro && <p className="mt-2 max-w-2xl text-muted-foreground">{intro}</p>}
        {children && <div className="mt-6">{children}</div>}
      </div>
    </div>
  );
}
