import { Button, cn } from '@doctordm/ui';
import { MapPin, Search } from 'lucide-react';

type City = { name: string; slug: string; localities: { name: string; slug: string }[] };

/**
 * Main search (PRD 5.2 hero): city, locality and query. A plain GET form, so it works without
 * JavaScript and every result page has a shareable URL. The hero variant is one joined bar with
 * location first, the way people think ("where, then who").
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
  const hero = variant === 'hero';
  const field = cn(
    'h-14 w-full bg-transparent px-3 text-[15px] text-foreground placeholder:text-muted-foreground focus:outline-none',
    !hero &&
      'h-12 rounded-md border border-input bg-card text-sm focus:border-primary focus:ring-2 focus:ring-primary/20',
  );
  return (
    <form
      action={action}
      role="search"
      className={cn(
        'grid gap-2',
        hero
          ? 'grid-cols-2 rounded-2xl bg-card p-2 shadow-xl shadow-primary/10 ring-1 ring-black/5 sm:grid-cols-[200px_170px_1fr_auto] sm:gap-0 sm:rounded-full sm:pl-4'
          : 'sm:grid-cols-[170px_170px_1fr_auto]',
      )}
    >
      <label
        className={cn(
          'relative flex items-center',
          hero &&
            'rounded-xl bg-muted sm:rounded-none sm:border-r sm:border-border sm:bg-transparent',
        )}
      >
        <span className="sr-only">City</span>
        <MapPin className="pointer-events-none absolute left-3 h-5 w-5 text-primary" />
        <select
          name="city"
          defaultValue={defaults.city ?? ''}
          className={cn(field, 'appearance-none pl-10 font-medium')}
        >
          <option value="">All cities</option>
          {cities.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label
        className={cn(
          'relative flex items-center',
          hero &&
            'rounded-xl bg-muted sm:rounded-none sm:border-r sm:border-border sm:bg-transparent',
        )}
      >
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
      <label
        className={cn(
          'relative flex items-center',
          hero &&
            'order-first col-span-2 rounded-xl bg-muted sm:order-none sm:col-span-1 sm:rounded-none sm:bg-transparent',
        )}
      >
        <span className="sr-only">Search doctors, specialties, clinics or hospitals</span>
        <Search className="pointer-events-none absolute left-3 h-5 w-5 text-muted-foreground" />
        <input
          name="q"
          defaultValue={defaults.q}
          placeholder="Search doctors, specialties, clinics, hospitals"
          className={cn(field, 'pl-10')}
        />
      </label>
      <Button
        type="submit"
        size="lg"
        className={cn(
          'h-12',
          hero && 'col-span-2 h-14 rounded-xl px-8 text-base sm:col-span-1 sm:rounded-full',
        )}
      >
        <Search className="h-4 w-4" /> Search
      </Button>
    </form>
  );
}
