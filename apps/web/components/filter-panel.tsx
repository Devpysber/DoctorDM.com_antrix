import { Button } from '@doctordm/ui';
import Link from 'next/link';
import type { ReactNode } from 'react';

const selectCls =
  'mt-1.5 h-10 w-full rounded-md border border-input bg-card px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

export function FilterSelect({
  name,
  label,
  value,
  options,
  anyLabel,
}: {
  name: string;
  label: string;
  value?: string;
  options: { value: string; label: string }[];
  anyLabel: string;
}) {
  return (
    <label className="block text-sm font-medium text-secondary">
      {label}
      <select name={name} defaultValue={value ?? ''} className={selectCls}>
        <option value="">{anyLabel}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Filters as a GET form: works without JavaScript, every state has a URL. */
export function FilterPanel({
  action,
  q,
  children,
}: {
  action: string;
  q?: string;
  children: ReactNode;
}) {
  return (
    <form action={action} className="space-y-4 rounded-lg border border-border bg-card p-5">
      <h2 className="text-base font-semibold">Filters</h2>
      <label className="block text-sm font-medium text-secondary">
        Name or keyword
        <input
          name="q"
          defaultValue={q}
          placeholder="e.g. cardiology"
          className={selectCls.replace('h-10', 'h-10') + ' placeholder:text-muted-foreground'}
        />
      </label>
      {children}
      <div className="flex gap-2 pt-2">
        <Button type="submit" className="flex-1">
          Apply
        </Button>
        <Button variant="ghost" asChild>
          <Link href={action}>Clear</Link>
        </Button>
      </div>
    </form>
  );
}
