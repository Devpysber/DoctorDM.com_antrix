import { Card, Chip, VerificationBadge } from '@doctordm/ui';
import type { VerificationLabel } from '@doctordm/shared';
import {
  BadgeCheck,
  Building2,
  Clock,
  MapPin,
  Phone,
  ShieldCheck,
  Stethoscope,
  Wrench,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TrackEvent } from '@/components/analytics';
import { JsonLd } from '@/components/json-ld';
import { Breadcrumbs } from '@/components/page-header';
import { LandingLinks } from '@/components/landing-links';
import { Disclaimer, ProfileSection, ReportIncorrect } from '@/components/profile-parts';
import { ProfessionalCard } from '@/components/professional-card';
import { DirectionsButton, ShowPhone } from '@/components/contact-actions';
import { SampleTag } from '@/components/sample-tag';
import { acceptsEnquiries, getInstitution, leadCount, type InstitutionKind } from '@/lib/directory';
import { CallbackButton } from '@/components/callback-button';
import { WhatsAppInlineButton, WhatsAppListingMarker } from '@/components/whatsapp-button';
import { getWhatsAppEnabled } from '@/lib/sales-settings';
import { LeadsWaiting } from '@/components/claim-hook';
import { EnquiryForm } from '@/components/enquiry-form';
import { institutionJsonLd } from '@/lib/jsonld';
import {
  directionsHref,
  formatDate,
  formatHours,
  institutionTypeText,
  publicAddressLine,
  scopeText,
  splitSampleName,
} from '@/lib/format';
import {
  canonicalPath,
  MIN_LISTINGS_FOR_CARE_PAGE,
  placePath,
  topicLinks,
} from '@/lib/place-index';
import { getCityPlaces } from '@/lib/places';
import { openGraph } from '@/lib/site';

export async function institutionMetadata(slug: string, kind: InstitutionKind): Promise<Metadata> {
  const i = await getInstitution(slug, kind);
  if (!i) return { title: 'Not found' };
  const { name, isSample } = splitSampleName(i.name);
  const a = i.branches[0]?.address;
  const city = a?.city.name;
  const place = a ? [a.locality?.name, a.city.name].filter(Boolean).join(', ') : null;
  const departments = [
    ...new Set(
      [...i.departments, ...i.branches.flatMap((b) => b.departments)].map((d) => d.department.name),
    ),
  ];
  const description = [
    `${name} is a ${institutionTypeText(i.type).toLowerCase()}${place ? ` in ${place}` : ''}.`,
    departments.length ? `Departments: ${departments.slice(0, 5).join(', ')}.` : '',
    'Address, timings, facilities and affiliated professionals on DoctorDM.',
  ]
    .filter(Boolean)
    .join(' ');
  const path = `/${kind}/${i.slug}/`;
  return {
    title: city ? `${name}, ${city}` : name,
    description,
    alternates: { canonical: path },
    openGraph: openGraph({
      path,
      title: city ? `${name}, ${city}` : name,
      description,
      image: `/og/${kind}/${i.slug}.png`,
      imageAlt: name,
    }),
    ...(isSample ? { robots: { index: false, follow: true } } : {}),
  };
}

export async function InstitutionProfile({ slug, kind }: { slug: string; kind: InstitutionKind }) {
  const i = await getInstitution(slug, kind);
  if (!i) notFound();
  const { name, isSample } = splitSampleName(i.name);
  const [enquiries, leads, whatsapp] = await Promise.all([
    acceptsEnquiries({ institutionId: i.id }),
    i.isClaimed ? 0 : leadCount({ institutionId: i.id }),
    getWhatsAppEnabled(),
  ]);
  const checks = i.branches.flatMap((b) =>
    b.verificationRecords.filter((v) => v.result === 'CONFIRMED'),
  );
  const latest = checks[0];
  const checked = latest ? scopeText(latest.scope) : [];
  const listPath =
    kind === 'hospital'
      ? { href: '/hospitals/', label: 'Hospitals' }
      : { href: '/clinics/', label: 'Clinics' };
  const departments = [
    ...new Map(
      [...i.departments, ...i.branches.flatMap((b) => b.departments)].map((d) => [
        d.department.slug,
        d.department,
      ]),
    ).values(),
  ];
  const facilities = [
    ...new Map(
      [...i.facilities, ...i.branches.flatMap((b) => b.facilities)].map((f) => [
        f.facility.code,
        f.facility,
      ]),
    ).values(),
  ];

  const main = i.branches.find((b) => b.isMain) ?? i.branches[0];
  const mainAddr = main?.address;
  const directions = mainAddr
    ? directionsHref([name, mainAddr.line1, mainAddr.locality?.name, mainAddr.city.name])
    : null;
  const hasPhone = i.branches.some((b) => b.phone);

  // Where this listing sits in the directory: its city, area and kinds of care.
  const places = mainAddr ? await getCityPlaces(mainAddr.city.slug) : undefined;
  const entry = places?.entries.find((e) => e.id === i.id);
  const area = entry?.areaSlug ? places?.areas.get(entry.areaSlug) : undefined;
  const areaPage =
    places && area && area.count >= MIN_LISTINGS_FOR_CARE_PAGE
      ? {
          slug: area.slug,
          label: area.name,
          href: canonicalPath(places, area.slug),
          count: area.count,
        }
      : null;
  const topics = [...(entry?.care ?? []), kind === 'hospital' ? 'hospitals' : 'clinics'];
  const related = places
    ? [
        ...(areaPage
          ? topicLinks(places, areaPage.slug)
              .filter((l) => topics.includes(l.slug) && l.href !== areaPage.href)
              .map((l) => ({ ...l, label: `${l.label} in ${areaPage.label}` }))
          : []),
        ...topicLinks(places)
          .filter((l) => topics.includes(l.slug))
          .map((l) => ({ ...l, label: `${l.label} in ${places.name}` })),
      ]
    : [];

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-8 sm:px-6 lg:pb-8">
      <JsonLd data={institutionJsonLd(i)} />
      <TrackEvent event="institution_profile_viewed" params={{ type: i.type }} />
      <Breadcrumbs
        items={
          places
            ? [
                { href: placePath(places.slug), label: places.name },
                ...(areaPage ? [{ href: areaPage.href, label: areaPage.label }] : []),
                { label: name },
              ]
            : [listPath, { label: name }]
        }
      />
      <Card className="mt-6 overflow-hidden">
        <div
          className="relative h-28 bg-gradient-to-r from-secondary to-primary"
          aria-hidden="true"
        >
          <Building2 className="absolute bottom-3 right-6 h-20 w-20 text-white/10" />
        </div>
        <div className="flex flex-col gap-4 px-6 pb-6 sm:flex-row sm:items-start">
          <div
            aria-hidden="true"
            className="relative -mt-10 flex h-20 w-20 shrink-0 items-center justify-center rounded-xl border-4 border-card bg-secondary text-secondary-foreground"
          >
            <Building2 className="h-9 w-9" />
          </div>
          <div className="flex-1 sm:pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {isSample && <SampleTag />}
              <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                {institutionTypeText(i.type)}
              </span>
              <VerificationBadge
                label={i.verificationLabel as VerificationLabel}
                checked={checked}
              />
            </div>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{name}</h1>
            <p className="mt-1 flex items-center gap-1.5 text-muted-foreground">
              <MapPin className="h-4 w-4" />
              {i.branches.length} location{i.branches.length === 1 ? '' : 's'} ·{' '}
              {[...new Set(i.branches.map((b) => b.address?.city.name).filter(Boolean))].join(', ')}
            </p>
          </div>
          <div className="hidden flex-wrap gap-2 sm:mt-6 sm:flex">
            <CallbackButton subjectType="institution" slug={i.slug} name={name} />
            <WhatsAppListingMarker kind="institution" slug={i.slug} name={name} />
            {whatsapp && <WhatsAppInlineButton />}
            {hasPhone && <ShowPhone kind="institution" slug={i.slug} label="Call" />}
            {directions && <DirectionsButton href={directions} />}
          </div>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {i.about && (
            <ProfileSection title="About">
              <p className="text-sm leading-relaxed text-muted-foreground">{i.about}</p>
            </ProfileSection>
          )}

          <ProfileSection title="Locations" icon={<MapPin className="h-5 w-5 text-primary" />}>
            <ul className="grid gap-4 sm:grid-cols-2">
              {i.branches.map((b) => {
                const a = b.address;
                const hours = formatHours(b.operatingHours);
                return (
                  <li key={b.id} className="rounded-md border border-border p-4">
                    <p className="flex items-center gap-2 font-semibold text-secondary">
                      {b.name}
                      {b.isMain && <Chip className="py-0">Main</Chip>}
                    </p>
                    {a && (
                      <p className="mt-2 text-sm text-muted-foreground">
                        {publicAddressLine(a.line1)},{' '}
                        {[a.locality?.name, a.city.name, a.state.name].filter(Boolean).join(', ')}{' '}
                        {a.postalCode}
                      </p>
                    )}
                    {b.phone && (
                      <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
                        <Phone className="h-4 w-4" /> Phone number shown after you log in
                      </p>
                    )}
                    {hours.length > 0 && (
                      <p className="mt-1 flex items-start gap-2 text-sm text-muted-foreground">
                        <Clock className="mt-0.5 h-4 w-4 shrink-0" /> {hours.join(' · ')}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </ProfileSection>

          <div className="grid gap-6 sm:grid-cols-2">
            <ProfileSection
              title="Departments"
              icon={<Stethoscope className="h-5 w-5 text-primary" />}
            >
              <div className="flex flex-wrap gap-1.5">
                {departments.length ? (
                  departments.map((d) => <Chip key={d.slug}>{d.name}</Chip>)
                ) : (
                  <p className="text-sm text-muted-foreground">None listed.</p>
                )}
              </div>
            </ProfileSection>
            <ProfileSection title="Facilities" icon={<Wrench className="h-5 w-5 text-primary" />}>
              <div className="flex flex-wrap gap-1.5">
                {facilities.length ? (
                  facilities.map((f) => <Chip key={f.code}>{f.name}</Chip>)
                ) : (
                  <p className="text-sm text-muted-foreground">None listed.</p>
                )}
              </div>
            </ProfileSection>
          </div>

          <ProfileSection title="Affiliated professionals">
            {i.affiliations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No confirmed affiliations yet.</p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {i.affiliations.map((a) => (
                  <ProfessionalCard key={a.id} p={a.professional} />
                ))}
              </div>
            )}
            <p className="mt-4 text-xs text-muted-foreground">
              Only affiliations confirmed by both sides are shown.
            </p>
          </ProfileSection>
        </div>

        <aside className="space-y-6">
          <Card className="p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <ShieldCheck className="h-5 w-5 text-primary" /> Verification
            </h2>
            <div className="mt-3">
              <VerificationBadge
                label={i.verificationLabel as VerificationLabel}
                checked={checked}
              />
            </div>
            {latest ? (
              <div className="mt-4 text-sm">
                <p className="font-medium text-secondary">What was checked</p>
                <ul className="mt-2 space-y-1.5">
                  {checked.map((c) => (
                    <li key={c} className="flex items-center gap-2 text-muted-foreground">
                      <BadgeCheck className="h-4 w-4 text-success" />{' '}
                      {c.charAt(0).toUpperCase() + c.slice(1)}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs text-muted-foreground">
                  Source: {latest.source.name}
                  <br />
                  Last verified: {formatDate(latest.checkedAt)}
                </p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">
                This information has not yet been checked by DoctorDM.
              </p>
            )}
            <div className="mt-4 border-t border-border pt-4">
              <Disclaimer />
            </div>
          </Card>
          {!i.isClaimed && (
            <Card className="bg-primary-soft p-6">
              <h2 className="text-base font-semibold">
                Manage this {kind === 'hospital' ? 'hospital' : 'listing'}?
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Authorised representatives can claim this listing to keep every location up to date.
              </p>
              <LeadsWaiting count={leads} className="mt-3" />
              <Link
                href={`/claim-profile/?institution=${i.slug}`}
                className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
              >
                Claim this listing →
              </Link>
            </Card>
          )}
          {enquiries && <EnquiryForm subjectType="institution" slug={i.slug} name={name} />}
          <ReportIncorrect subject="this institution" />
          <p className="px-1 text-xs text-muted-foreground">
            Last updated {formatDate(i.updatedAt)}
          </p>
        </aside>
      </div>

      {related.length > 0 && (
        <div className="mt-10">
          <LandingLinks title="More places to look" links={related} max={8} />
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 p-3 shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.15)] backdrop-blur sm:hidden">
        <div className="mx-auto flex max-w-xl gap-2">
          <CallbackButton
            subjectType="institution"
            slug={i.slug}
            name={name}
            className="h-12 flex-1"
          />
          {hasPhone && (
            <ShowPhone kind="institution" slug={i.slug} iconOnly className="h-12 w-12 px-0" />
          )}
          {directions && <DirectionsButton href={directions} iconOnly className="h-12 w-12 px-0" />}
        </div>
      </div>
    </div>
  );
}
