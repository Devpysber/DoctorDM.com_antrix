/**
 * Wording that may not appear in text owners publish on their own profile without review. Based on
 * the NMC ethical advertising guidelines (October 2026) and the 2002 conduct regulations, the
 * Drugs and Magic Remedies Act 1954, the PC-PNDT Act 1994 and the ASCI code. A plain-word screen
 * for the obvious cases, not a legal judgement: staff can still act on anything it misses.
 */
const RULES: { reason: string; pattern: RegExp }[] = [
  {
    reason: 'claims to be better than others',
    pattern:
      /(?<!\b(?:our|my|your|their|his|her|its|at|do|try|the very) )\bbest\b(?! (?:practices?|interests?|possible|wishes|suited|time)\b)|\b(?:no\.? ?1|number one|top[- ]rated|world[- ]class|most trusted|unmatched)\b|#1\b|\b(?:top|leading|finest) (?:\w+ )?(?:doctor|surgeon|specialist|dentist|physician|clinic|hospital|centre|center|expert)s?\b/i,
  },
  {
    reason: 'promises a result or a cure',
    pattern:
      /(?<!\b(?:no|not|cannot|never|without)(?: be)? )\bguarantee(?:d|s)?\b|\b(?:permanent|complete|sure|total|100 ?%) (?:cure|relief|results?|success|recovery)\b|\b100 ?% (?:safe|painless|effective)\b|\bmiracle\b|\bcures? (?:for )?(?:cancer|diabetes|asthma|epilepsy|infertility|impotence|paralysis|aids|hiv)\b/i,
  },
  {
    reason: 'offers a discount or free treatment',
    pattern:
      /\b\d{1,3} ?% (?:off|discount)\b|\b(?:special|limited[- ]time) (?:offer|discount)s?\b|\bfree (?:consultation|surgery|treatment|check-?up)s?\b/i,
  },
  {
    reason: 'mentions choosing or finding out the sex of a baby, which is illegal in India',
    pattern:
      /\b(?:sex|gender) (?:determination|selection|prediction|testing|test)\b|\bgender reveal\b/i,
  },
];

export type ProhibitedClaim = { phrase: string; reason: string };

/** The first match of each rule, so the owner can see exactly what to change. */
export function findProhibitedClaims(text: string | null | undefined): ProhibitedClaim[] {
  if (!text) return [];
  return RULES.flatMap(({ reason, pattern }) => {
    const m = pattern.exec(text);
    return m ? [{ phrase: m[0].trim(), reason }] : [];
  });
}

export function prohibitedClaimMessage(text: string | null | undefined): string | null {
  const found = findProhibitedClaims(text);
  if (!found.length) return null;
  const list = found.map((f) => `"${f.phrase}" (${f.reason})`).join(', ');
  return `Please remove or reword ${list}. Medical advertising rules allow facts only.`;
}
