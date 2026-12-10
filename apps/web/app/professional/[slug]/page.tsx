import { Button, Card, Chip, VerificationBadge } from '@doctordm/ui';
import type { VerificationLabel } from '@doctordm/shared';
import {
  BadgeCheck,
  Building2,
  Clock,
  GraduationCap,
  IdCard,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { OnlineConsultCard } from '@/components/online-consult';
import { TrackEvent } from '@/components/analytics';
import { JsonLd } from '@/components/json-ld';
import { Breadcrumbs } from '@/components/page-header';
import { Disclaimer, ProfileSection, ReportIncorrect } from '@/components/profile-parts';
import { SampleTag } from '@/components/sample-tag';
import { acceptsEnquiries, getProfessional, leadCount } from '@/lib/directory';
import { CallbackButton } from '@/components/callback-button';
import { WhatsAppInlineButton, WhatsAppListingMarker } from '@/components/whatsapp-button';
import { getWhatsAppEnabled } from '@/lib/sales-settings';
import { LeadsWaiting } from '@/components/claim-hook';
import { EnquiryForm } from '@/components/enquiry-form';
import { professionalJsonLd } from '@/lib/jsonld';
import {
  directionsHref,
  formatDate,
  formatHours,
  initials,
  institutionHref,
  scopeText,
  splitSampleName,
  yearsSinceFirstQualification,
} from '@/lib/format';
import { openGraph } from '@/lib/site';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProfessional((await params).slug);
  if (!p) return { title: 'Profile not found' };
  const { name, isSample } = splitSampleName(p.fullName);
  const role = p.professionalTitle ?? p.category.name;
  const specialties = p.specialties.map((s) => s.specialty.name).join(', ');
  const city = p.affiliations[0]?.branch?.address?.city.name;
  const description = [
    `${name}${specialties ? `, ${specialties}` : ''}${city ? ` in ${city}` : ''}.`,
    'Qualifications, registration, practice locations and verification status on DoctorDM.',
  ].join(' ');
  const path = `/professional/${p.slug}/`;
  return {
    title: `${name}, ${role}${city ? ` in ${city}` : ''}`,
    description,
    alternates: { canonical: path },
    openGraph: openGraph({
      path,
      title: `${name}, ${role}`,
      description,
      image: `/og/professional/${p.slug}.png`,
      imageAlt: name,
      type: 'profile',
    }),
    ...(isSample ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ProfessionalPage({ params }: Props) {
  const p = await getProfessional((await params).slug);
  if (!p) notFound();
  const { name, isSample } = splitSampleName(p.fullName);
  const [enquiries, leads, whatsapp] = await Promise.all([
    acceptsEnquiries({ professionalId: p.id }),
    p.isClaimed ? 0 : leadCount({ professionalId: p.id }),
    getWhatsAppEnabled(),
  ]);
  const checks = p.registrations.flatMap((r) =>
    r.verificationRecords
      .filter((v) => v.result === 'CONFIRMED')
      .map((v) => ({ ...v, authority: r.authority.name })),
  );
  const latest = checks[0];
  const checkedItems = latest ? scopeText(latest.scope) : [];
  const confirmedAffiliations = p.affiliations;
  const practice = confirmedAffiliations[0];
  const practiceAddr = practice?.branch?.address;
  const practiceHours = practice ? formatHours(practice.consultationHours) : [];
  const practicePhone = practice?.branch?.phone;
  const directions = practiceAddr
    ? directionsHref([
        practiceAddr.line1,
        practiceAddr.locality?.name,
        practiceAddr.city.name,
        practiceAddr.postalCode,
      ])
    : null;
  const since = yearsSinceFirstQualification(p.qualifications);

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-8 sm:px-6 lg:pb-8">
      <JsonLd data={professionalJsonLd(p)} />
      <TrackEvent event="professional_profile_viewed" params={{ category: p.category.name }} />
      <Breadcrumbs items={[{ href: '/find-a-doctor/', label: 'Find a Doctor' }, { label: name }]} />

      {/* Header */}
      <Card className="mt-6 overflow-hidden">
        <div
          className="h-24 bg-gradient-to-r from-primary via-[oklch(0.45_0.16_262)] to-secondary"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-5 px-6 pb-6 sm:flex-row sm:items-start">
          <div
            aria-hidden="true"
            className="relative -mt-10 flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-card bg-primary-soft font-heading text-3xl font-bold text-primary"
          >
            {initials(p.fullName)}
          </div>
          <div className="flex-1 sm:pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {isSample && <SampleTag />}
              <VerificationBadge
                label={p.verificationLabel as VerificationLabel}
                checked={checkedItems}
              />
            </div>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">{name}</h1>
            <p className="mt-1 text-muted-foreground">
              {p.professionalTitle} · {p.category.name}
            </p>
            <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-secondary">
              {p.qualifications.length > 0 && (
                <li className="flex items-center gap-1.5">
                  <GraduationCap className="h-4 w-4 text-primary" />
                  {p.qualifications.map((q) => q.qualification.abbreviation).join(', ')}
                </li>
              )}
              {since && (
                <li className="flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-primary" />
                  {since.years} years since {since.abbreviation}
                </li>
              )}
              {practiceAddr && (
                <li className="flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-primary" />
                  {[practiceAddr.locality?.name, practiceAddr.city.name].filter(Boolean).join(', ')}
                </li>
              )}
            </ul>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {p.specialties.map((s) => (
                <Link key={s.specialtyId} href={`/specialties/${s.specialty.slug}/`}>
                  <Chip className="hover:border-primary/40 hover:text-primary">
                    {s.specialty.name}
                  </Chip>
                </Link>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:mt-6">
            <CallbackButton
              subjectType="professional"
              slug={p.slug}
              name={name}
              className="hidden sm:inline-flex"
            />
            <WhatsAppListingMarker kind="professional" slug={p.slug} name={name} />
            {whatsapp && <WhatsAppInlineButton className="hidden sm:inline-flex" />}
            {!p.isClaimed && (
              <Button variant="outline" asChild>
                <Link href={`/claim-profile/?profile=${p.slug}`}>
                  Is this you? Claim this profile
                </Link>
              </Button>
            )}
            {!p.isClaimed && <LeadsWaiting count={leads} className="max-w-xs" />}
          </div>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {p.about && (
            <ProfileSection title="About">
              <p className="text-sm leading-relaxed text-muted-foreground">{p.about}</p>
            </ProfileSection>
          )}

          <ProfileSection
            title="Qualifications"
            icon={<GraduationCap className="h-5 w-5 text-primary" />}
          >
            {p.qualifications.length === 0 ? (
              <p className="text-sm text-muted-foreground">No qualifications listed yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {p.qualifications.map((q) => (
                  <li
                    key={q.id}
                    className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="font-medium text-secondary">{q.qualification.abbreviation}</p>
                      <p className="text-sm text-muted-foreground">{q.qualification.name}</p>
                    </div>
                    <div className="text-right text-sm text-muted-foreground">
                      {q.completionYear && <p>{q.completionYear}</p>}
                      <p className="text-xs">
                        {q.verificationStatus === 'VERIFIED' ? 'Verified' : 'Not yet verified'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ProfileSection>

          <ProfileSection title="Registration" icon={<IdCard className="h-5 w-5 text-primary" />}>
            {p.registrations.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No registration details have been submitted.
              </p>
            ) : (
              <ul className="space-y-4">
                {p.registrations.map((r) => {
                  const v = r.verificationRecords.find((x) => x.result === 'CONFIRMED');
                  return (
                    <li key={r.id} className="rounded-md bg-muted p-4">
                      <dl className="grid gap-3 text-sm sm:grid-cols-3">
                        <div>
                          <dt className="text-xs text-muted-foreground">Registering council</dt>
                          <dd className="font-medium text-secondary">{r.authority.name}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Registration number</dt>
                          <dd className="font-mono font-medium text-secondary">
                            {r.registrationNumber}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted-foreground">Year</dt>
                          <dd className="font-medium text-secondary">
                            {r.registrationYear ?? '—'}
                          </dd>
                        </div>
                      </dl>
                      <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                        {v ? (
                          <>
                            <BadgeCheck className="h-4 w-4 text-success" /> Checked against{' '}
                            {v.source.name} on {formatDate(v.checkedAt)}
                          </>
                        ) : (
                          'Not yet checked against the official register.'
                        )}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </ProfileSection>

          <ProfileSection
            title="Practice locations"
            icon={<Building2 className="h-5 w-5 text-primary" />}
          >
            {confirmedAffiliations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No practice locations listed yet.</p>
            ) : (
              <ul className="space-y-4">
                {confirmedAffiliations.map((a) => {
                  const addr = a.branch?.address;
                  const hours = formatHours(a.consultationHours);
                  return (
                    <li key={a.id} className="rounded-md border border-border p-4">
                      <Link
                        href={institutionHref(a.institution.type, a.institution.slug)}
                        className="font-semibold text-secondary hover:text-primary"
                      >
                        {splitSampleName(a.institution.name).name}
                      </Link>
                      <p className="text-sm text-muted-foreground">
                        {[a.role, a.department?.name, a.branch?.name].filter(Boolean).join(' · ')}
                      </p>
                      {addr && (
                        <p className="mt-2 flex items-start gap-2 text-sm text-muted-foreground">
                          <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                          {splitSampleName(addr.line1).name},{' '}
                          {[addr.locality?.name, addr.city.name, addr.state.name]
                            .filter(Boolean)
                            .join(', ')}{' '}
                          {addr.postalCode}
                        </p>
                      )}
                      {hours.length > 0 && (
                        <p className="mt-1 flex items-start gap-2 text-sm text-muted-foreground">
                          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                          {hours.join(' · ')}
                        </p>
                      )}
                      {a.status !== 'CONFIRMED' && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Not yet confirmed by the institution.
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </ProfileSection>
        </div>

        <aside className="space-y-6">
          <OnlineConsultCard
            modes={p.onlineConsultModes}
            bookingUrl={p.onlineConsultUrl}
            verificationLabel={p.verificationLabel}
          />
          {practice && (
            <Card className="overflow-hidden">
              <div className="bg-primary-soft px-6 py-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Practises at
                </p>
                <Link
                  href={institutionHref(practice.institution.type, practice.institution.slug)}
                  className="mt-1 block text-lg font-bold leading-snug text-secondary hover:text-primary"
                >
                  {splitSampleName(practice.institution.name).name}
                </Link>
              </div>
              <div className="space-y-3 px-6 py-5 text-sm text-muted-foreground">
                {practiceAddr && (
                  <p className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>
                      {splitSampleName(practiceAddr.line1).name},{' '}
                      {[practiceAddr.locality?.name, practiceAddr.city.name]
                        .filter(Boolean)
                        .join(', ')}{' '}
                      {practiceAddr.postalCode}
                    </span>
                  </p>
                )}
                {practiceHours.length > 0 && (
                  <div className="flex items-start gap-2.5">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <ul>
                      {practiceHours.map((h) => (
                        <li key={h}>{h}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="grid gap-2 pt-1">
                  {directions && (
                    <Button variant="outline" asChild>
                      <a href={directions} target="_blank" rel="noopener noreferrer">
                        <Navigation className="h-4 w-4" /> Get directions
                      </a>
                    </Button>
                  )}
                  {practicePhone && (
                    <Button variant="outline" asChild>
                      <a href={`tel:${practicePhone.replace(/\s+/g, '')}`}>
                        <Phone className="h-4 w-4" /> {practicePhone}
                      </a>
                    </Button>
                  )}
                </div>
                {confirmedAffiliations.length > 1 && (
                  <p className="text-xs">
                    Also practises at {confirmedAffiliations.length - 1} other location
                    {confirmedAffiliations.length > 2 ? 's' : ''}. See practice locations.
                  </p>
                )}
              </div>
            </Card>
          )}

          <Card className="p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <ShieldCheck className="h-5 w-5 text-primary" /> Verification
            </h2>
            <div className="mt-3">
              <VerificationBadge
                label={p.verificationLabel as VerificationLabel}
                checked={checkedItems}
              />
            </div>
            {latest ? (
              <div className="mt-4 text-sm">
                <p className="font-medium text-secondary">What was checked</p>
                <ul className="mt-2 space-y-1.5">
                  {checkedItems.map((c) => (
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

          {!p.isClaimed && (
            <Card className="bg-primary-soft p-6">
              <h2 className="flex items-center gap-2 text-base font-semibold">
                <Stethoscope className="h-5 w-5 text-primary" /> Are you {name}?
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Claim this profile to keep your details accurate. Claims are reviewed against
                official registers.
              </p>
              <Button variant="accent" className="mt-4 w-full" asChild>
                <Link href={`/claim-profile/?profile=${p.slug}`}>Claim this profile</Link>
              </Button>
            </Card>
          )}

          {enquiries && <EnquiryForm subjectType="professional" slug={p.slug} name={name} />}
          <ReportIncorrect subject="this professional" />
          <p className="px-1 text-xs text-muted-foreground">
            Last updated {formatDate(p.updatedAt)}
          </p>
        </aside>
      </div>

      {/* Mobile action bar: the main action first, then call and directions */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 p-3 shadow-[0_-8px_24px_-12px_rgb(0_0_0/0.15)] backdrop-blur sm:hidden">
        <div className="mx-auto flex max-w-xl gap-2">
          <CallbackButton
            subjectType="professional"
            slug={p.slug}
            name={name}
            className="h-12 flex-1"
          />
          {practicePhone && (
            <Button variant="outline" className="h-12 w-12 px-0" asChild>
              <a href={`tel:${practicePhone.replace(/\s+/g, '')}`} aria-label="Call">
                <Phone className="h-5 w-5" />
              </a>
            </Button>
          )}
          {directions && (
            <Button variant="outline" className="h-12 w-12 px-0" asChild>
              <a
                href={directions}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Directions"
              >
                <Navigation className="h-5 w-5" />
              </a>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
