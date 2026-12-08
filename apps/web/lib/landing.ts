import 'server-only';
import type { Metadata } from 'next';
import type { Faq } from '@/components/landing-faq';
import { type InstitutionKind, searchInstitutions, searchProfessionals } from './directory';
import { MIN_LISTINGS_FOR_INDEX } from './site';

/**
 * Copy for programmatic landing pages ("Cardiology in Mumbai", "Hospitals in Pune"). Every
 * sentence is built from live counts, so nothing is invented, and pages without enough
 * listings are marked noindex (PRD 4.7: no indexable pages with insufficient information).
 */

const today = () =>
  new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date());

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const ORDERING_ANSWER =
  'Alphabetically by name. DoctorDM never changes the order of results for payment or subscription, and does not publish ratings or reviews.';

export const VERIFICATION_ANSWER =
  '"Registration Verified" means DoctorDM confirmed the registration number, name and council against the official register. It is not an endorsement of clinical competence, outcomes or treatment quality.';

/** Metadata shared by landing pages: thin pages are kept out of the index but links are followed. */
export function landingRobots(total: number, page: number): Metadata['robots'] {
  if (total < MIN_LISTINGS_FOR_INDEX) return { index: false, follow: true };
  // Later result pages are crawlable but only page 1 is the canonical landing page.
  if (page > 1) return { index: false, follow: true };
  return undefined;
}

export async function professionalStats(filter: { city?: string; specialty?: string }) {
  const [all, verified] = await Promise.all([
    searchProfessionals({ ...filter, page: 1 }),
    searchProfessionals({ ...filter, verified: true, page: 1 }),
  ]);
  return { total: all.total, verified: verified.total };
}

export function specialtyInCityCopy(
  specialty: string,
  city: string,
  state: string,
  stats: { total: number; verified: number },
): { intro: string; faqs: Faq[] } {
  const lower = specialty.toLowerCase();
  const intro =
    stats.total > 0
      ? `${plural(stats.total, 'healthcare professional', 'healthcare professionals')} practising ${lower} in ${city}, ${state}. ${stats.verified} ${stats.verified === 1 ? 'has' : 'have'} a registration verified against the official council register. Compare qualifications, practice locations and verification status.`
      : `No ${lower} professionals in ${city} are listed yet.`;
  if (stats.total < MIN_LISTINGS_FOR_INDEX) return { intro, faqs: [] };
  return {
    intro,
    faqs: [
      {
        question: `How many ${lower} professionals are listed in ${city}?`,
        answer: `${plural(stats.total, 'professional is', 'professionals are')} listed for ${lower} in ${city} on DoctorDM as of ${today()}.`,
      },
      {
        question: `Are the ${lower} professionals in ${city} verified?`,
        answer: `${stats.verified} of ${stats.total} show "Registration Verified". ${VERIFICATION_ANSWER}`,
      },
      { question: 'How are the results ordered?', answer: ORDERING_ANSWER },
    ],
  };
}

const KIND = {
  hospital: { one: 'hospital', many: 'hospitals', title: 'Hospitals' },
  clinic: { one: 'clinic or centre', many: 'clinics and centres', title: 'Clinics' },
} as const;

export async function institutionStats(kind: InstitutionKind, city: string) {
  const r = await searchInstitutions({ kind, city, page: 1 });
  return { total: r.total };
}

export function institutionsInCityCopy(
  kind: InstitutionKind,
  city: string,
  state: string,
  stats: { total: number },
): { title: string; intro: string; faqs: Faq[] } {
  const k = KIND[kind];
  const title = `${k.title} in ${city}`;
  const intro =
    stats.total > 0
      ? `${plural(stats.total, k.one, k.many)} in ${city}, ${state}, with addresses, timings, departments, facilities and affiliated professionals.`
      : `No ${k.many} in ${city} are listed yet.`;
  if (stats.total < MIN_LISTINGS_FOR_INDEX) return { title, intro, faqs: [] };
  return {
    title,
    intro,
    faqs: [
      {
        question: `How many ${k.many} in ${city} are listed on DoctorDM?`,
        answer: `${plural(stats.total, `${k.one} is`, `${k.many} are`)} listed in ${city} as of ${today()}.`,
      },
      {
        question: `How do I find the right ${k.one} in ${city}?`,
        answer: `Filter by locality or department, then open a profile to see the address, timings, departments, facilities and the professionals who practise there.`,
      },
      { question: 'How are the results ordered?', answer: ORDERING_ANSWER },
    ],
  };
}
