/* eslint-disable no-console -- CLI output is intended. */
/**
 * Create a staff account: `pnpm --filter @doctordm/api staff:create -- --email a@b.test --role VERIFICATION_EXECUTIVE`
 * The password comes from STAFF_PASSWORD, or a random one is generated and printed once.
 * Development only until production access controls (MFA for staff, PRD 10.4) are in place.
 */
import 'reflect-metadata';
import { createPrismaClient } from '@doctordm/database';
import { emailSchema } from '@doctordm/validation';
import * as argon2 from 'argon2';
import { config } from 'dotenv';
import { randomBytes } from 'node:crypto';
import path from 'node:path';

config({ path: path.resolve(__dirname, '../../../../.env'), quiet: true });

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Refusing to run with NODE_ENV=production.');
  const email = emailSchema.parse(arg('email'));
  const roleCode = arg('role') ?? 'VERIFICATION_EXECUTIVE';
  const password = process.env.STAFF_PASSWORD ?? randomBytes(12).toString('base64url');
  const db = createPrismaClient();
  try {
    const role = await db.role.findUnique({ where: { code: roleCode } });
    if (!role) throw new Error(`Unknown role ${roleCode}`);
    const user = await db.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        fullName: arg('name') ?? 'DoctorDM Staff',
        emailVerifiedAt: new Date(),
        passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
      },
    });
    await db.userRole.upsert({
      where: { userId_roleId: { userId: user.id, roleId: role.id } },
      update: {},
      create: { userId: user.id, roleId: role.id },
    });
    await db.auditLog.create({
      data: {
        action: 'user.role_granted_cli',
        entityType: 'user',
        entityId: user.id,
        after: { role: roleCode },
      },
    });
    console.log(`Staff account ready: ${email} (${roleCode})`);
    if (!process.env.STAFF_PASSWORD) console.log(`Generated password (shown once): ${password}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
