import type { CallOutcome, SalesStage } from '@doctordm/database';

/**
 * "Who to call next" score for a sales prospect (0-100), with the reasons behind it.
 *
 * Deterministic and explainable on purpose: every point comes from a fact a salesperson can see
 * on the prospect page (patient demand DoctorDM already sends the listing, traffic, whether the
 * listing can be reached, and where the conversation stands). The optional AI step
 * (ai.service.ts) only re-orders and explains the top candidates this produces.
 *
 * The score is internal to the sales team. It never affects public search ordering, labels or
 * profiles (CLAUDE.md rule 4).
 */
export type ProspectFeatures = {
  kind: 'institution' | 'professional';
  institutionType: string | null;
  isClaimed: boolean;
  hasPro: boolean;
  hasPhone: boolean;
  hasEmail: boolean;
  hasWebsite: boolean;
  /** Patient leads (callback + WhatsApp) on this listing, not spam. */
  leads30: number;
  leadsAll: number;
  /** First-party profile views and WhatsApp button opens in the last 30 days. */
  views30: number;
  waOpens30: number;
  stage: SalesStage;
  lastOutcome: CallOutcome | null;
  contactAttempts: number;
  daysSinceContact: number | null;
  /** Hours until the follow-up is due; negative when overdue; null when none is set. */
  followUpInHours: number | null;
};

export type ScoreResult = {
  score: number;
  /** Plain-language reasons, most important first (at most 4). */
  reasons: string[];
  /** False when there is nothing to call about: closed, opted out, or no phone number. */
  callable: boolean;
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function scoreProspect(f: ProspectFeatures): ScoreResult {
  const parts: { points: number; reason: string }[] = [];
  const add = (points: number, reason: string) => parts.push({ points, reason });

  if (f.stage === 'CONVERTED' || f.stage === 'DO_NOT_CONTACT' || f.hasPro) {
    return {
      score: 0,
      reasons: [
        f.stage === 'DO_NOT_CONTACT'
          ? 'Asked not to be contacted'
          : 'Already converted: nothing to sell right now',
      ],
      callable: false,
    };
  }

  // Patient demand is the strongest reason to call: DoctorDM has something concrete to show.
  if (f.leads30 > 0)
    add(
      Math.min(36, 14 + f.leads30 * 8),
      `${plural(f.leads30, 'patient enquiry', 'patient enquiries')} in the last 30 days`,
    );
  else if (f.leadsAll > 0)
    add(
      Math.min(12, 4 + f.leadsAll * 2),
      `${plural(f.leadsAll, 'patient enquiry', 'patient enquiries')} so far`,
    );
  if (f.views30 > 0)
    add(
      Math.min(18, Math.round(Math.log2(1 + f.views30) * 3)),
      `${plural(f.views30, 'profile view')} in the last 30 days`,
    );
  if (f.waOpens30 > 0)
    add(Math.min(8, f.waOpens30 * 2), `${plural(f.waOpens30, 'WhatsApp click')} on the profile`);

  // Where the conversation stands.
  if (f.followUpInHours !== null && f.followUpInHours <= 0)
    add(30, f.followUpInHours < -24 ? 'Follow-up overdue' : 'Follow-up due now');
  else if (f.followUpInHours !== null && f.followUpInHours <= 4) add(18, 'Follow-up due today');
  else if (f.followUpInHours !== null) add(-15, 'Follow-up booked for later');
  if (f.stage === 'INTERESTED') add(20, 'Said they are interested');
  if (f.lastOutcome === 'CALL_BACK_LATER' && f.followUpInHours === null)
    add(10, 'Asked to be called back');
  if (f.stage === 'NEW' && f.contactAttempts === 0) add(6, 'Never contacted');
  if (f.stage === 'LOST' || f.lastOutcome === 'NOT_INTERESTED')
    add(-30, 'Said not interested last time');
  if (f.lastOutcome === 'WRONG_NUMBER') add(-35, 'Last call: wrong number');
  if (f.contactAttempts >= 5 && f.stage !== 'INTERESTED')
    add(-15, `${f.contactAttempts} attempts so far`);
  if (f.daysSinceContact !== null && f.daysSinceContact < 2 && f.followUpInHours === null)
    add(-20, 'Contacted in the last 2 days');

  // What there is to sell.
  if (!f.isClaimed && f.leadsAll > 0) add(8, 'Unclaimed: patients are waiting for a reply');
  else if (!f.isClaimed) add(3, 'Unclaimed profile: invite to claim');
  else add(6, 'Claimed profile on the free plan: Pro upgrade');
  if (f.kind === 'institution' && f.institutionType === 'HOSPITAL') add(6, 'Hospital');
  if (f.hasWebsite) add(3, 'Has a website (established practice)');
  if (f.hasEmail) add(2, 'Email on file');

  if (!f.hasPhone) {
    return {
      score: 0,
      reasons: ['No phone number on the listing', ...top(parts)].slice(0, 4),
      callable: false,
    };
  }

  const base = 10;
  const score = Math.max(0, Math.min(100, base + parts.reduce((s, p) => s + p.points, 0)));
  return { score, reasons: top(parts), callable: true };
}

/** Biggest positive reasons first, then the biggest negative one, at most 4. */
function top(parts: { points: number; reason: string }[]): string[] {
  const pos = parts.filter((p) => p.points > 0).sort((a, b) => b.points - a.points);
  const neg = parts.filter((p) => p.points < 0).sort((a, b) => a.points - b.points);
  return [...pos.slice(0, 3), ...neg.slice(0, 1)].map((p) => p.reason);
}
