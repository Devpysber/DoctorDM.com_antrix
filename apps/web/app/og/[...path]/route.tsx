import { getInstitution, getProfessional, type InstitutionKind } from '@/lib/directory';
import { institutionTypeText, splitSampleName } from '@/lib/format';
import { shareImage } from '@/lib/og';

export const dynamic = 'force-dynamic';

/**
 * Open Graph share images:
 *   /og/site.png                 default card
 *   /og/professional/<slug>.png  professional profile
 *   /og/clinic/<slug>.png        clinic profile
 *   /og/hospital/<slug>.png      hospital profile
 * The ".png" ending keeps these URLs out of the trailing-slash redirect, so link previews on
 * WhatsApp, LinkedIn and X load in one request.
 */
const CACHE = { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' };

function withCache(res: Response) {
  Object.entries(CACHE).forEach(([k, v]) => res.headers.set(k, v));
  return res;
}

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path;
  if (path.length === 1 && path[0] === 'site.png')
    return withCache(
      shareImage({
        eyebrow: 'Healthcare directory for India',
        title: 'Find doctors, clinics and hospitals',
        subtitle: 'Qualifications, registrations and practice locations, with clear verification.',
      }),
    );
  const [kind, file] = path;
  const slug = path.length === 2 && file?.endsWith('.png') ? file.slice(0, -4) : null;
  if (!slug) return new Response('Not found', { status: 404 });

  if (kind === 'professional') {
    const p = await getProfessional(slug);
    if (!p) return new Response('Not found', { status: 404 });
    const { name, isSample } = splitSampleName(p.fullName);
    const city = p.affiliations[0]?.branch?.address?.city.name;
    return withCache(
      shareImage({
        eyebrow: p.professionalTitle ?? p.category.name,
        title: name,
        subtitle: [p.qualifications.map((q) => q.qualification.abbreviation).join(', '), city]
          .filter(Boolean)
          .join(' · '),
        chips: p.specialties.map((s) => s.specialty.name),
        badge:
          p.verificationLabel === 'REGISTRATION_VERIFIED' ? 'Registration verified' : undefined,
        sample: isSample,
      }),
    );
  }

  if (kind === 'clinic' || kind === 'hospital') {
    const i = await getInstitution(slug, kind as InstitutionKind);
    if (!i) return new Response('Not found', { status: 404 });
    const { name, isSample } = splitSampleName(i.name);
    const a = i.branches[0]?.address;
    const departments = [
      ...new Set(
        [...i.departments, ...i.branches.flatMap((b) => b.departments)].map(
          (d) => d.department.name,
        ),
      ),
    ];
    return withCache(
      shareImage({
        eyebrow: institutionTypeText(i.type),
        title: name,
        subtitle: a ? [a.locality?.name, a.city.name].filter(Boolean).join(', ') : undefined,
        chips: departments,
        badge:
          i.verificationLabel === 'REGISTRATION_VERIFIED' ? 'Registration verified' : undefined,
        sample: isSample,
      }),
    );
  }
  return new Response('Not found', { status: 404 });
}
