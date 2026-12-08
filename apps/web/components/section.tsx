import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '@doctordm/ui';

export function Section({
  title,
  intro,
  action,
  children,
  className,
}: {
  title: string;
  intro?: string;
  action?: { href: string; label: string };
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('mx-auto max-w-7xl px-4 pt-20 sm:px-6', className)}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
          {intro && <p className="mt-2 text-muted-foreground">{intro}</p>}
        </div>
        {action && (
          <Link
            href={action.href}
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            {action.label} <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
      <div className="mt-8">{children}</div>
    </section>
  );
}
