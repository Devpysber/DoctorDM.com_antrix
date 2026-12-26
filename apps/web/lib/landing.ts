import 'server-only';
import type { Metadata } from 'next';
import type { Faq } from '@/components/landing-faq';
import {
  areaLinks,
  type CityPlaces,
  MIN_LISTINGS_FOR_CARE_PAGE,
  type PlaceEntry,
  type Topic,
} from './place-index';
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

const list = new Intl.ListFormat('en-IN', { type: 'conjunction' });
const top = (values: string[], n: number) =>
  [...values.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<string, number>()).entries()]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, n);

/**
 * Copy for "Dental clinics in Andheri West, Mumbai" and the other area and care pages. Counts,
 * areas and PIN codes come from the listings on the page, so no two pages read the same.
 */
export function placeCopy(o: {
  city: CityPlaces;
  area?: { slug: string; name: string; children: string[] };
  topic?: Topic;
  entries: PlaceEntry[];
}): { title: string; where: string; intro: string; faqs: Faq[] } {
  const { city, area, topic, entries } = o;
  const one = topic?.one ?? 'clinic or hospital';
  const many = topic?.many ?? 'clinics and hospitals';
  const place = area ? `${area.name}, ${city.name}` : city.name;
  const title = `${topic?.title ?? 'Clinics and hospitals'} in ${place}`;
  const total = entries.length;
  const pins = top(entries.map((e) => e.postalCode ?? '').filter(Boolean), 4);
  const pinText = list.format(pins.map(([p]) => p));
  const areas = area ? [] : areaLinks(city, topic?.slug).slice(0, 3);
  const areaText = list.format(areas.map((a) => `${a.label} (${a.count})`));
  const websites = entries.filter((e) => e.website).length;
  const claimed = entries.filter((e) => e.claimed).length;

  const intro = [
    `${plural(total, one, many)} listed in ${place}${area ? '' : `, ${city.state}`}.`,
    areas.length > 1
      ? `Areas with the most: ${areaText}.`
      : pins.length > 1
        ? `Most are in PIN codes ${pinText}.`
        : pins.length === 1
          ? `PIN code ${pinText}.`
          : '',
    websites > 0 ? `${websites} ${websites === 1 ? 'has a website' : 'have websites'} listed.` : '',
    'See addresses and what has been verified.',
  ]
    .filter(Boolean)
    .join(' ');
  if (total < MIN_LISTINGS_FOR_CARE_PAGE) return { title, where: place, intro, faqs: [] };

  const faqs: Faq[] = [
    {
      question: `How many ${many} are there in ${place}?`,
      answer: `DoctorDM lists ${plural(total, one, many)} in ${place} as of ${today()}. There may be others that are not listed yet.`,
    },
  ];
  if (areas.length > 1)
    faqs.push({
      question: `Which areas of ${city.name} have the most ${many}?`,
      answer: `Among the listings on DoctorDM: ${areaText}.`,
    });
  else if (pins.length > 1)
    faqs.push({
      question: `Which PIN codes are these ${many} in?`,
      answer: `The most common PIN codes in this list are ${list.format(pins.map(([p, n]) => `${p} (${n})`))}.`,
    });
  if (topic?.check)
    faqs.push({
      question: `What should I check before visiting ${/^[aeiou]/i.test(one) || one.startsWith('IVF') || one.startsWith('ENT') ? 'an' : 'a'} ${one}?`,
      answer: topic.check,
    });
  faqs.push(
    {
      question: `Are these ${many} verified by DoctorDM?`,
      answer:
        `${claimed === 0 ? 'None of them has been claimed by its owner yet.' : `${claimed} of ${total} ${claimed === 1 ? 'has' : 'have'} been claimed by the owner.`} Each profile says exactly what has been checked and what has not. ${topic?.check ? 'Listings are grouped here by their type, name and departments, which is not a check of their services.' : ''}`.trim(),
    },
    { question: 'How are the results ordered?', answer: ORDERING_ANSWER },
  );
  return { title, where: place, intro, faqs };
}
