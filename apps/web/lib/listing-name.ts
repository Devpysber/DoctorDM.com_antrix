import 'server-only';
import { db } from './db';
import { PUBLIC } from './directory';
import { splitSampleName } from './format';

/** Name of a public listing, or null when there is none with that slug. */
export async function getInstitutionName(slug: string): Promise<string | null> {
  const i = await db.institution.findFirst({ where: { slug, ...PUBLIC }, select: { name: true } });
  return i ? splitSampleName(i.name).name : null;
}

export async function getProfessionalName(slug: string): Promise<string | null> {
  const p = await db.professional.findFirst({
    where: { slug, ...PUBLIC },
    select: { fullName: true },
  });
  return p ? splitSampleName(p.fullName).name : null;
}
