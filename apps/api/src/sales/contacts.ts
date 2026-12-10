import type { LeadSource, Prisma } from '@doctordm/database';
import { randomInt } from 'node:crypto';

/**
 * The patient's contact record: one per mobile number, grouping every callback and WhatsApp
 * enquiry they make. Not a login and never clinical (CLAUDE.md rule 6). Call inside the
 * transaction that creates the lead.
 */
export async function upsertPatientContact(
  tx: Prisma.TransactionClient,
  c: { phone: string; name: string; email?: string; source: LeadSource },
) {
  const now = new Date();
  return tx.patientContact.upsert({
    where: { phone: c.phone },
    create: {
      phone: c.phone,
      name: c.name,
      email: c.email ?? null,
      firstSource: c.source,
      leadCount: 1,
      lastLeadAt: now,
    },
    update: {
      name: c.name,
      ...(c.email ? { email: c.email } : {}),
      leadCount: { increment: 1 },
      lastLeadAt: now,
    },
    select: { id: true },
  });
}

// No 0/O/1/I so a code read out over the phone is unambiguous.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** Reference quoted in the WhatsApp message, e.g. DDM-7K3QX9. */
export function newRefCode(): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `DDM-${s}`;
}
