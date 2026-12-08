import { Card, Chip, VerificationBadge } from '@doctordm/ui';
import type { VerificationLabel } from '@doctordm/shared';
import { Building2, MapPin, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import type { InstitutionCardData } from '@/lib/directory';
import { institutionHref, institutionTypeText, splitSampleName } from '@/lib/format';
import { SampleTag } from './sample-tag';

export function InstitutionCard({ i }: { i: InstitutionCardData }) {
  const { name, isSample } = splitSampleName(i.name);
  const main = i.branches[0];
  const place = main?.address;
  return (
    <Card className="relative flex flex-col p-5 transition-shadow hover:shadow-md">
      <div className="flex items-start gap-4">
        <div
          aria-hidden="true"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground"
        >
          <Building2 className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {isSample && <SampleTag />}
            <span className="text-xs font-semibold uppercase tracking-wide text-primary">
              {institutionTypeText(i.type)}
            </span>
          </div>
          <h3 className="mt-1 text-lg font-semibold leading-snug">
            <Link
              href={institutionHref(i.type, i.slug)}
              className="after:absolute after:inset-0 hover:text-primary"
            >
              {name}
            </Link>
          </h3>
        </div>
      </div>
      <div className="mt-3 space-y-1.5 text-sm text-muted-foreground">
        {place && (
          <p className="flex items-center gap-2">
            <MapPin className="h-4 w-4 shrink-0" />
            {[place.locality?.name, place.city.name].filter(Boolean).join(', ')}
            {i.branches.length > 1 && (
              <span className="text-xs">· {i.branches.length} locations</span>
            )}
          </p>
        )}
        {i._count.affiliations > 0 && (
          <p className="flex items-center gap-2">
            <Stethoscope className="h-4 w-4 shrink-0" />
            {i._count.affiliations} affiliated professional{i._count.affiliations === 1 ? '' : 's'}
          </p>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <VerificationBadge label={i.verificationLabel as VerificationLabel} />
        {i.departments.slice(0, 3).map((d) => (
          <Chip key={d.id}>{d.department.name}</Chip>
        ))}
        {i.departments.length > 3 && <Chip>+{i.departments.length - 3}</Chip>}
      </div>
    </Card>
  );
}
