'use client';

import { useState } from 'react';

export type Series = { key: string; label: string; color: string };

/**
 * Daily bar chart (one bar per day, stacked when there are two series). Plain HTML so it needs
 * no chart library: hover or focus a day for its numbers; the legend names each series, and
 * the totals above the chart carry the same numbers as text.
 */
export function DailyBars<T extends { day: string } & Record<string, number | string>>({
  data,
  series,
  height = 140,
  label,
}: {
  data: T[];
  series: Series[];
  height?: number;
  label: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = (d: T) => series.reduce((s, x) => s + Number(d[x.key] ?? 0), 0);
  const max = Math.max(1, ...data.map(total));
  const fmt = (day: string) =>
    new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const h = hover !== null ? data[hover] : null;

  return (
    <figure aria-label={label}>
      <div className="mb-2 flex min-h-5 flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {series.length > 1 &&
          series.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        <span className="ml-auto tabular-nums text-foreground">
          {h
            ? `${fmt(h.day)}: ${series.map((s) => `${Number(h[s.key])} ${s.label.toLowerCase()}`).join(', ')}`
            : `Max ${max.toLocaleString('en-IN')} a day`}
        </span>
      </div>
      <div
        className="flex items-end gap-[2px] border-b border-border"
        style={{ height }}
        onMouseLeave={() => setHover(null)}
      >
        {data.map((d, i) => (
          <button
            key={d.day}
            type="button"
            aria-label={`${fmt(d.day)}: ${series.map((s) => `${Number(d[s.key])} ${s.label}`).join(', ')}`}
            onMouseEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            className="flex h-full min-w-0 flex-1 flex-col-reverse items-stretch gap-[2px] rounded-t-[4px] outline-none hover:bg-muted/60 focus-visible:bg-muted"
          >
            {series.map((s) => {
              const v = Number(d[s.key] ?? 0);
              return v > 0 ? (
                <span
                  key={s.key}
                  className="block rounded-t-[4px] last:rounded-t-[4px]"
                  style={{
                    height: `${(v / max) * 100}%`,
                    background: s.color,
                    opacity: hover === null || hover === i ? 1 : 0.55,
                  }}
                />
              ) : null;
            })}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
        <span>{data[0] && fmt(data[0].day)}</span>
        <span>{data.at(-1) && fmt(data.at(-1)!.day)}</span>
      </div>
    </figure>
  );
}
