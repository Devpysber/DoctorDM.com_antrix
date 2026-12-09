import { Button, Card, Chip, VerificationBadge, cn } from '@doctordm/ui';
import type { VerificationLabel } from '@doctordm/shared';
import {
  Building2,
  Clock,
  ExternalLink,
  Globe,
  Hospital,
  MapPin,
  Navigation,
  Phone,
  Stethoscope,
} from 'lucide-react';
import Link from 'next/link';
import type { InstitutionCardData } from '@/lib/directory';
import {
  directionsHref,
  formatHours,
  institutionHref,
  institutionTypeText,
  splitSampleName,
} from '@/lib/format';
import { SampleTag } from './sample-tag';

/** "+919967267567" -> "+91 99672 67567"; anything else is shown as stored. */
export const displayPhone = (phone: string) =>
  phone.replace(/\s+/g, '').replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');

/** "https://www.example.in/clinic/" -> "example.in" */
export const displayWebsite = (url: string) =>
  url
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/.*$/, '');

/**
 * An institution search result. `row` is the full-width list layout used on the Clinics and
 * Hospitals pages: what it is, where it is, how to reach it, and what to do next. No ratings,
 * reviews or paid placement, by design (PRD and CLAUDE.md rules).
 */
export function InstitutionCard({
  i,
  layout = 'grid',
}: {
  i: InstitutionCardData;
  layout?: 'grid' | 'row';
}) {
  const { name, isSample } = splitSampleName(i.name);
  const row = layout === 'row';
  const main = i.branches[0];
  const place = main?.address;
  const phone = main?.phone;
  const website = main?.website ?? i.website;
  const hours = formatHours(main?.operatingHours);
  const href = institutionHref(i.type, i.slug);
  const unclaimed = i.verificationLabel === 'PROFILE_UNCLAIMED';
  const where = place
    ? [place.locality?.name, place.city.name].filter(Boolean).join(', ') +
      (place.postalCode ? ` ${place.postalCode}` : '')
    : null;
  const Icon = i.type === 'HOSPITAL' ? Hospital : Building2;

  return (
    <Card
      className={cn(
        'group relative flex min-w-0 flex-col gap-5 p-5 transition-all hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5',
        row && 'sm:flex-row sm:items-stretch sm:p-6',
      )}
    >
      <div className={cn('flex min-w-0 flex-1 items-start gap-4', row && 'sm:gap-5')}>
        <div
          aria-hidden="true"
          className={cn(
            'flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-soft to-primary/15 text-primary',
            row && 'sm:h-20 sm:w-20',
          )}
        >
          <Icon className={cn('h-7 w-7', row && 'sm:h-9 sm:w-9')} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {isSample && <SampleTag />}
            <span className="font-semibold uppercase tracking-wide text-primary">
              {institutionTypeText(i.type)}
            </span>
            {unclaimed ? (
              <span className="text-muted-foreground">· Not yet claimed</span>
            ) : (
              <VerificationBadge label={i.verificationLabel as VerificationLabel} />
            )}
          </div>
          <h3 className="mt-1.5 break-words text-lg font-bold leading-snug sm:text-xl">
            <Link href={href} className="hover:text-primary">
              {name}
            </Link>
          </h3>
          <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
            {place && (
              <li className="flex min-w-0 items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="min-w-0">
                  {place.line1 && (
                    <span className="line-clamp-1 break-all sm:break-normal">
                      {splitSampleName(place.line1).name}
                    </span>
                  )}
                  <span className="font-medium text-secondary">{where}</span>
                  {i.branches.length > 1 && (
                    <span className="text-xs"> · {i.branches.length} locations</span>
                  )}
                </span>
              </li>
            )}
            {hours.length > 0 && (
              <li className="flex items-start gap-2">
                <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                <span className="line-clamp-1">{hours.slice(0, 2).join(' · ')}</span>
              </li>
            )}
            {(phone || website) && (
              <li className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {phone && (
                  <a
                    href={`tel:${phone.replace(/\s+/g, '')}`}
                    className="flex items-center gap-2 hover:text-primary"
                  >
                    <Phone className="h-4 w-4 shrink-0" />
                    {displayPhone(phone)}
                  </a>
                )}
                {website && (
                  <a
                    href={website}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                    className="flex min-w-0 items-center gap-2 hover:text-primary"
                  >
                    <Globe className="h-4 w-4 shrink-0" />
                    <span className="truncate">{displayWebsite(website)}</span>
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </a>
                )}
              </li>
            )}
            {i._count.affiliations > 0 && (
              <li className="flex items-center gap-2">
                <Stethoscope className="h-4 w-4 shrink-0" />
                {i._count.affiliations} affiliated professional
                {i._count.affiliations === 1 ? '' : 's'}
              </li>
            )}
          </ul>
          {i.departments.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {i.departments.slice(0, 4).map((d) => (
                <Chip key={d.id}>{d.department.name}</Chip>
              ))}
              {i.departments.length > 4 && <Chip>+{i.departments.length - 4} more</Chip>}
            </div>
          )}
        </div>
      </div>

      <div
        className={cn(
          'mt-auto flex flex-wrap gap-2',
          row &&
            'sm:mt-0 sm:w-48 sm:shrink-0 sm:flex-col sm:flex-nowrap sm:justify-center sm:border-l sm:border-border sm:pl-6',
        )}
      >
        <Button className="flex-1 sm:flex-none" asChild>
          <Link href={href}>View profile</Link>
        </Button>
        {row && place && (
          <Button variant="outline" className="flex-1 sm:flex-none" asChild>
            <a
              href={directionsHref([name, place.line1, place.city.name, place.postalCode])}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation className="h-4 w-4" /> Directions
            </a>
          </Button>
        )}
        {row && unclaimed && (
          <Link
            href={`/claim-profile/clinic/${i.slug}/`}
            className="basis-full text-center text-xs font-medium text-muted-foreground hover:text-primary hover:underline sm:basis-auto"
          >
            Is this yours? Claim it
          </Link>
        )}
      </div>
    </Card>
  );
}
