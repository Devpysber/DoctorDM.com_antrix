import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@doctordm/ui';

/**
 * Which page numbers to show: always the first and last page, the current page and its
 * neighbours, with 'gap' where pages are skipped. 1 … 4 5 6 … 274 instead of 274 buttons.
 */
export function pageWindow(page: number, pageCount: number, siblings = 1): (number | 'gap')[] {
  if (pageCount <= 5 + 2 * siblings) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const pages = new Set<number>([1, pageCount]);
  for (let p = page - siblings; p <= page + siblings; p++) {
    if (p >= 1 && p <= pageCount) pages.add(p);
  }
  // Show a lone skipped page instead of an ellipsis that would hide just one number.
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  for (const p of sorted) {
    const prev = out[out.length - 1];
    if (typeof prev === 'number' && p - prev === 2) out.push(prev + 1);
    else if (typeof prev === 'number' && p - prev > 2) out.push('gap');
    out.push(p);
  }
  return out;
}

const itemCls =
  'flex h-10 min-w-10 items-center justify-center rounded-full border px-3 text-sm font-medium transition-colors';

export function Pagination({
  page,
  pageCount,
  basePath,
  params,
}: {
  page: number;
  pageCount: number;
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  if (pageCount <= 1) return null;
  const current = Math.min(Math.max(1, page), pageCount);
  const href = (p: number) => {
    const qs = new URLSearchParams(
      Object.entries({ ...params, page: p > 1 ? String(p) : undefined }).filter(
        (e): e is [string, string] => Boolean(e[1]),
      ),
    ).toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };
  const step = (target: number, label: string, dir: 'prev' | 'next') => {
    const icon =
      dir === 'prev' ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />;
    const body = (
      <>
        {dir === 'prev' && icon}
        <span className="hidden sm:inline">{label}</span>
        {dir === 'next' && icon}
      </>
    );
    const disabled = target < 1 || target > pageCount;
    return disabled ? (
      <span
        aria-disabled="true"
        className={cn(itemCls, 'gap-1 border-border bg-card text-muted-foreground/50')}
      >
        {body}
      </span>
    ) : (
      <Link
        href={href(target)}
        rel={dir}
        aria-label={`${label} page`}
        className={cn(
          itemCls,
          'gap-1 border-border bg-card hover:border-primary/40 hover:text-primary',
        )}
      >
        {body}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Pagination"
      className="mt-10 flex flex-wrap items-center justify-center gap-1.5"
    >
      {step(current - 1, 'Previous', 'prev')}
      {/* Numbers on larger screens; a plain "Page 3 of 274" on phones. */}
      <span className="px-3 text-sm text-muted-foreground sm:hidden">
        Page {current} of {pageCount}
      </span>
      {pageWindow(current, pageCount).map((p, idx) =>
        p === 'gap' ? (
          <span
            key={`gap-${idx}`}
            aria-hidden="true"
            className="hidden h-10 min-w-8 items-center justify-center text-sm text-muted-foreground sm:flex"
          >
            …
          </span>
        ) : (
          <Link
            key={p}
            href={href(p)}
            aria-current={p === current ? 'page' : undefined}
            aria-label={`Page ${p}`}
            className={cn(
              itemCls,
              'hidden sm:flex',
              p === current
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card hover:border-primary/40 hover:text-primary',
            )}
          >
            {p}
          </Link>
        ),
      )}
      {step(current + 1, 'Next', 'next')}
    </nav>
  );
}
