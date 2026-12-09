import type { Prisma } from './generated/prisma/client';

/**
 * Subscriptions that currently grant their plan's features: ACTIVE and inside their dates.
 * Shared by the API and the public site so both agree on who is on Pro.
 * Never used in search ordering (CLAUDE.md rule 4).
 */
export function liveSubscriptionWhere(
  feature?: string,
  now: Date = new Date(),
): Prisma.SubscriptionWhereInput {
  return {
    status: 'ACTIVE',
    startsAt: { lte: now },
    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    plan: feature ? { isActive: true, features: { has: feature } } : { isActive: true },
  };
}
