import { Card, Chip, VerificationBadge } from '@doctordm/ui';
import type { VerificationLabel } from '@doctordm/shared';
import { Building2, MapPin } from 'lucide-react';
import Link from 'next/link';
import type { ProfessionalCardData } from '@/lib/directory';
import { initials, professionalHref, splitSampleName } from '@/lib/format';
import { SampleTag } from './sample-tag';

export function ProfessionalCard({ p }: { p: ProfessionalCardData }) {
  const { name, isSample } = splitSampleName(p.fullName);
  const primary = p.specialties[0]?.specialty.name;
  const quals = p.qualifications.map((q) => q.qualification.abbreviation).join(', ');
  const aff = p.affiliations[0];
  const place = aff?.branch?.address;
  return (
    <Card className="group relative flex flex-col p-5 transition-shadow hover:shadow-md">
      <div className="flex items-start gap-4">
        <div
          aria-hidden="true"
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-soft font-heading text-lg font-bold text-primary"
        >
          {initials(p.fullName)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {isSample && <SampleTag />}
            <VerificationBadge label={p.verificationLabel as VerificationLabel} />
          </div>
          <h3 className="mt-1.5 truncate text-lg font-semibold">
            <Link
              href={professionalHref(p.slug)}
              className="after:absolute after:inset-0 hover:text-primary"
            >
              {name}
            </Link>
          </h3>
          <p className="text-sm text-muted-foreground">
            {p.professionalTitle ?? p.category.name}
            {quals && <span> · {quals}</span>}
          </p>
        </div>
      </div>
      <div className="mt-4 space-y-1.5 text-sm text-muted-foreground">
        {aff && (
          <p className="flex items-center gap-2">
            <Building2 className="h-4 w-4 shrink-0" />
            <span className="truncate">{splitSampleName(aff.institution.name).name}</span>
          </p>
        )}
        {place && (
          <p className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0" />
            <span>{[place.locality?.name, place.city.name].filter(Boolean).join(', ')}</span>
          </p>
        )}
      </div>
      {primary && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {p.specialties.map((s) => (
            <Chip key={s.specialtyId}>{s.specialty.name}</Chip>
          ))}
        </div>
      )}
    </Card>
  );
}
