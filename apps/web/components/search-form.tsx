import { Button, cn } from '@doctordm/ui';
import { MapPin, Search } from 'lucide-react';

type City = { name: string; slug: string; localities: { name: string; slug: string }[] };

/**
 * Main search (PRD 5.2 hero): query, city, locality. A plain GET form, so it works without JavaScript
 * and every result page has a shareable URL.
 */
export function SearchForm({
  cities,
  action = '/find-a-doctor/',
  defaults = {},
  variant = 'hero',
}: {
  cities: City[];
  action?: string;
  defaults?: { q?: string; city?: string; locality?: string };
  variant?: 'hero' | 'compact';
}) {
  const field =
    'h-12 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20';
  return (
    <form
      action={action}
      role="search"
      className={cn(
        'grid gap-2 sm:grid-cols-[1fr_170px_170px_auto]',
        variant === 'hero' && 'rounded-xl bg-card p-2 shadow-lg ring-1 ring-black/5',
      )}
    >
      <label className="relative">
        <span className="sr-only">Search doctors, specialties or institutions</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          name="q"
          defaultValue={defaults.q}
          placeholder="Search doctors, specialties or institutions"
          className={cn(field, 'pl-9')}
        />
      </label>
      <label className="relative">
        <span className="sr-only">City</span>
        <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <select
          name="city"
          defaultValue={defaults.city ?? ''}
          className={cn(field, 'appearance-none pl-9')}
        >
          <option value="">All cities</option>
          {cities.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr-only">Locality</span>
        <select
          name="locality"
          defaultValue={defaults.locality ?? ''}
          className={cn(field, 'appearance-none')}
        >
          <option value="">Any locality</option>
          {cities.map((c) => (
            <optgroup key={c.slug} label={c.name}>
              {c.localities.map((l) => (
                <option key={l.slug} value={l.slug}>
                  {l.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <Button type="submit" size="lg" className="h-12">
        <Search className="h-4 w-4" /> Search
      </Button>
    </form>
  );
}
