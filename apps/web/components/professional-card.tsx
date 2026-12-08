import { Button, Card, Chip, VerificationBadge, cn } from '@doctordm/ui';
import type { VerificationLabel } from '@doctordm/shared';
import { Building2, GraduationCap, MapPin, Navigation, Phone } from 'lucide-react';
import Link from 'next/link';
import type { ProfessionalCardData } from '@/lib/directory';
import {
  directionsHref,
  initials,
  institutionHref,
  professionalHref,
  splitSampleName,
  yearsSinceFirstQualification,
} from '@/lib/format';
import { SampleTag } from './sample-tag';

/**
 * A professional search result. `row` is the full-width list layout used on search pages: who
 * (name, title, qualifications), where (clinic, locality) and what to do next (view, directions,
 * call). No ratings, reviews or fees, by design (PRD and medical council advertising rules).
 */
export function ProfessionalCard({
  p,
  layout = 'grid',
}: {
  p: ProfessionalCardData;
  layout?: 'grid' | 'row';
}) {
  const { name, isSample } = splitSampleName(p.fullName);
  const quals = p.qualifications.map((q) => q.qualification.abbreviation).join(', ');
  const since = yearsSinceFirstQualification(p.qualifications);
  const aff = p.affiliations[0];
  const place = aff?.branch?.address;
  const phone = aff?.branch?.phone;
  const row = layout === 'row';
  const href = professionalHref(p.slug);

  return (
    <Card
      className={cn(
        'group relative flex flex-col gap-5 p-5 transition-all hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5',
        row && 'sm:flex-row sm:items-stretch sm:p-6',
      )}
    >
      <div className={cn('flex min-w-0 flex-1 items-start gap-4', row && 'sm:gap-5')}>
        <div
          aria-hidden="true"
          className={cn(
            'flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-soft to-primary/15 font-heading text-xl font-bold text-primary',
            row && 'sm:h-24 sm:w-24 sm:text-3xl',
          )}
        >
          {initials(p.fullName)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {isSample && <SampleTag />}
            <VerificationBadge label={p.verificationLabel as VerificationLabel} />
          </div>
          <h3 className="mt-1.5 text-lg font-bold leading-snug sm:text-xl">
            <Link href={href} className="hover:text-primary">
              {name}
            </Link>
          </h3>
          <p className="text-sm font-medium text-primary">
            {p.specialties[0]?.specialty.name ?? p.professionalTitle ?? p.category.name}
          </p>
          <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
            {(quals || since) && (
              <li className="flex items-start gap-2">
                <GraduationCap className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {quals}
                  {since && (
                    <span>
                      {quals && ' · '}
                      {since.years} years since {since.abbreviation}
                    </span>
                  )}
                </span>
              </li>
            )}
            {aff && (
              <li className="flex items-start gap-2">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0" />
                <Link
                  href={institutionHref(aff.institution.type, aff.institution.slug)}
                  className="truncate hover:text-primary hover:underline"
                >
                  {splitSampleName(aff.institution.name).name}
                </Link>
                {p.affiliations.length > 1 && (
                  <span className="shrink-0 text-xs">+{p.affiliations.length - 1} more</span>
                )}
              </li>
            )}
            {place && (
              <li className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                {[place.locality?.name, place.city.name].filter(Boolean).join(', ')}
              </li>
            )}
          </ul>
          {p.specialties.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {p.specialties.map((s) => (
                <Chip key={s.specialtyId}>{s.specialty.name}</Chip>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        className={cn(
          'flex flex-wrap gap-2',
          row &&
            'sm:w-52 sm:flex-col sm:flex-nowrap sm:justify-center sm:border-l sm:border-border sm:pl-6',
        )}
      >
        <Button className="flex-1 sm:flex-none" asChild>
          <Link href={href}>View profile</Link>
        </Button>
        {place && (
          <Button variant="outline" className="flex-1 sm:flex-none" asChild>
            <a
              href={directionsHref([
                place.line1,
                place.locality?.name,
                place.city.name,
                place.postalCode,
              ])}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Navigation className="h-4 w-4" /> Directions
            </a>
          </Button>
        )}
        {phone && (
          <Button variant="ghost" className="flex-1 sm:flex-none" asChild>
            <a href={`tel:${phone.replace(/\s+/g, '')}`}>
              <Phone className="h-4 w-4" /> Call clinic
            </a>
          </Button>
        )}
      </div>
    </Card>
  );
}
