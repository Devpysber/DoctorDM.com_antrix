import { Button, cn } from '@doctordm/ui';
import { Search, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

const selectCls =
  'h-10 min-w-0 rounded-full border border-input bg-card pl-4 pr-8 text-sm font-medium text-secondary focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';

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
    <label className="block">
      <span className="sr-only">{label}</span>
      <select
        name={name}
        defaultValue={value ?? ''}
        className={cn(
          selectCls,
          'w-full sm:w-auto',
          value && 'border-primary bg-primary-soft text-primary',
        )}
      >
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

export function FilterCheckbox({
  name,
  label,
  checked,
}: {
  name: string;
  label: string;
  checked: boolean;
}) {
  return (
    <label
      className={cn(
        'col-span-2 flex h-10 cursor-pointer items-center gap-2 rounded-full border border-input bg-card px-4 text-sm font-medium text-secondary has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-primary',
      )}
    >
      <input
        type="checkbox"
        name={name}
        value="1"
        defaultChecked={checked}
        className="h-4 w-4 rounded border-input accent-[var(--primary)]"
      />
      {label}
    </label>
  );
}

/**
 * Filters as a horizontal bar of chips above the results (no tall sidebar), as a GET form: it
 * works without JavaScript and every state has a URL.
 */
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
    <form
      action={action}
      className="grid grid-cols-2 gap-2 rounded-2xl border border-border bg-card p-3 shadow-sm sm:flex sm:flex-wrap sm:items-center"
    >
      <span className="hidden items-center gap-1.5 px-2 text-sm font-semibold text-secondary lg:flex">
        <SlidersHorizontal className="h-4 w-4 text-primary" /> Filters
      </span>
      <label className="relative col-span-2 block sm:min-w-56 sm:flex-1">
        <span className="sr-only">Name or keyword</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          name="q"
          defaultValue={q}
          placeholder="Name or keyword"
          className={cn(selectCls, 'w-full pl-10 font-normal placeholder:text-muted-foreground')}
        />
      </label>
      {children}
      <div className="col-span-2 flex gap-2">
        <Button type="submit" className="h-10 flex-1 rounded-full px-6 sm:flex-none">
          Apply
        </Button>
        <Button variant="ghost" className="h-10 rounded-full" asChild>
          <Link href={action}>Clear</Link>
        </Button>
      </div>
    </form>
  );
}
