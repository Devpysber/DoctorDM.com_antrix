import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  type ChangePasswordInput,
  type EmailChangeInput,
  LEGAL_NOTICE_VERSION,
  type LoginInput,
  type RegisterInput,
} from '@doctordm/validation';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import { loadEnv } from '../common/config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { ReferralsService } from '../referrals/referrals.service';
import type { AuthContext } from './auth.types';
import { CodesService } from './codes.service';

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');
/** argon2id with OWASP-recommended minimums. */
const HASH_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const;

type ClientInfo = { ip?: string; userAgent?: string };
/** The invite (code and share channel) the visitor arrived with, from the ddm_ref cookie. */
type Invite = { code?: string; channel?: string };

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly codes: CodesService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly referrals: ReferralsService,
  ) {}

  async register(input: RegisterInput, client: ClientInfo, invite: Invite = {}) {
    const db = this.prisma.db;
    if (await db.user.findUnique({ where: { email: input.email } })) {
      throw new ConflictException('An account with this email already exists. Log in instead.');
    }
    const passwordHash = await argon2.hash(input.password, HASH_OPTIONS);
    // DPDP Act 2023: keep proof of which notice the user agreed to, for which purpose, and when.
    const consent = { noticeVersion: LEGAL_NOTICE_VERSION, ip: client.ip };
    const user = await db.user.create({
      data: {
        email: input.email,
        fullName: input.fullName,
        passwordHash,
        consents: {
          create: [
            { purpose: 'terms_of_use', ...consent },
            { purpose: 'account_privacy_notice', ...consent },
            { purpose: 'age_18_or_over', ...consent },
          ],
        },
      },
    });
    await this.audit.log({
      actorId: user.id,
      action: 'user.registered',
      entityType: 'user',
      entityId: user.id,
      ...client,
    });
    // Refer-a-friend: credit the invite, if any. Never fails the sign-up.
    await this.referrals.attachOnSignup(user, invite.code, {
      ip: client.ip,
      channel: invite.channel,
    });
    await this.sendEmailCode(user.id, user.email);
    return this.createSession(user.id, client);
  }

  async login(input: LoginInput, client: ClientInfo) {
    const db = this.prisma.db;
    const user = await db.user.findUnique({ where: { email: input.email } });
    // Verify against a dummy hash for unknown emails so response time does not reveal accounts.
    this.dummyHash ??= argon2.hash('not-a-real-password', HASH_OPTIONS);
    const valid = await argon2.verify(
      user?.passwordHash.startsWith('$argon2') ? user.passwordHash : await this.dummyHash,
      input.password,
    );
    const ok = Boolean(user && valid && user.status === 'ACTIVE' && !user.deletedAt);
    await db.loginEvent.create({
      data: {
        userId: user?.id,
        email: input.email,
        success: ok,
        reason: ok ? null : 'invalid_credentials',
        ...client,
      },
    });
    if (!ok || !user) throw new UnauthorizedException('Email or password is incorrect.');
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return this.createSession(user.id, client);
  }

  /** Change the password; every other session of the user is signed out. */
  async changePassword(auth: { userId: string; sessionId: string }, input: ChangePasswordInput) {
    const db = this.prisma.db;
    const user = await db.user.findUniqueOrThrow({ where: { id: auth.userId } });
    if (!(await argon2.verify(user.passwordHash, input.currentPassword)))
      throw new BadRequestException('Your current password is not correct.');
    if (input.currentPassword === input.newPassword)
      throw new BadRequestException('Choose a password you have not used here.');
    await db.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: auth.userId },
        data: { passwordHash: await argon2.hash(input.newPassword, HASH_OPTIONS) },
      });
      await tx.session.updateMany({
        where: { userId: auth.userId, revokedAt: null, id: { not: auth.sessionId } },
        data: { revokedAt: new Date() },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'user.password_changed',
          entityType: 'user',
          entityId: auth.userId,
        },
        tx,
      );
    });
  }

  async logout(sessionId: string) {
    await this.prisma.db.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async sendEmailCode(userId: string, email: string) {
    const code = await this.codes.issue({ userId, purpose: 'EMAIL_VERIFICATION', target: email });
    await this.mail.send({
      to: email,
      subject: 'Your DoctorDM verification code',
      text: `Your DoctorDM verification code is ${code}. It expires in 10 minutes.\nIf you did not create an account, ignore this email.`,
    });
  }

  async verifyEmail(userId: string, code: string) {
    await this.codes.consume({ userId, purpose: 'EMAIL_VERIFICATION', code });
    await this.prisma.db.user.update({
      where: { id: userId },
      data: { emailVerifiedAt: new Date() },
    });
    await this.audit.log({
      actorId: userId,
      action: 'user.email_verified',
      entityType: 'user',
      entityId: userId,
    });
    // A patient invited by a friend counts once their email is verified.
    await this.referrals.onEmailVerified(userId);
  }

  /**
   * Step 1 of an email change: check the password, then send a code to the new address.
   * The login email only changes once that code comes back, so a typo cannot lock anyone out.
   */
  async requestEmailChange(userId: string, input: EmailChangeInput) {
    const db = this.prisma.db;
    const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await argon2.verify(user.passwordHash, input.password).catch(() => false))) {
      throw new UnauthorizedException('Your password is incorrect.');
    }
    if (input.newEmail === user.email) {
      throw new BadRequestException('This is already your email address.');
    }
    if (await db.user.findUnique({ where: { email: input.newEmail } })) {
      throw new ConflictException('Another account already uses this email address.');
    }
    const code = await this.codes.issue({
      userId,
      purpose: 'EMAIL_CHANGE',
      target: input.newEmail,
    });
    await this.mail.send({
      to: input.newEmail,
      subject: 'Confirm your new DoctorDM email address',
      text: `Your code to confirm this email address on DoctorDM is ${code}. It expires in 10 minutes.\nIf you did not ask to change your DoctorDM email, ignore this email.`,
    });
  }

  /**
   * Step 2: the code from the new inbox switches the login email (already verified, since the
   * code proves the inbox), signs out other sessions and tells the old address.
   */
  async confirmEmailChange(userId: string, sessionId: string, code: string, client: ClientInfo) {
    const db = this.prisma.db;
    // Outside the transaction, so a wrong code still counts towards the attempt limit.
    const row = await this.codes.consume({ userId, purpose: 'EMAIL_CHANGE', code });
    const { oldEmail, newEmail } = await db.$transaction(async (tx) => {
      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      if (await tx.user.findFirst({ where: { email: row.target, id: { not: userId } } })) {
        throw new ConflictException('Another account already uses this email address.');
      }
      await tx.user.update({
        where: { id: userId },
        data: { email: row.target, emailVerifiedAt: new Date() },
      });
      await tx.session.updateMany({
        where: { userId, id: { not: sessionId }, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.log(
        {
          actorId: userId,
          action: 'user.email_changed',
          entityType: 'user',
          entityId: userId,
          before: { email: user.email },
          after: { email: row.target },
          ...client,
        },
        tx,
      );
      return { oldEmail: user.email, newEmail: row.target };
    });
    await this.mail.send({
      to: oldEmail,
      subject: 'Your DoctorDM email address was changed',
      text: `The email address on your DoctorDM account was changed to ${newEmail}. You now log in with the new address.\nIf you did not make this change, reply to this email or write to info@doctordm.com straight away.`,
    });
    return { email: newEmail };
  }

  /** Returns the auth context for a session token, or null if it is missing, expired or revoked. */
  async resolve(token: string | undefined): Promise<AuthContext | null> {
    if (!token || token.length > 200) return null;
    const session = await this.prisma.db.session.findUnique({
      where: { tokenHash: sha256(token) },
      include: {
        user: {
          include: {
            roles: {
              include: { role: { include: { permissions: { include: { permission: true } } } } },
            },
          },
        },
      },
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
    const u = session.user;
    if (u.status !== 'ACTIVE' || u.deletedAt) return null;
    return {
      userId: u.id,
      email: u.email,
      fullName: u.fullName,
      emailVerified: Boolean(u.emailVerifiedAt),
      roles: u.roles.map((r) => r.role.code),
      permissions: new Set(
        u.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.code)),
      ),
      sessionId: session.id,
    };
  }

  private async createSession(userId: string, client: ClientInfo) {
    const token = randomBytes(32).toString('base64url');
    const ttlMs = loadEnv().SESSION_TTL_HOURS * 3_600_000;
    const expiresAt = new Date(Date.now() + ttlMs);
    await this.prisma.db.session.create({
      data: {
        userId,
        tokenHash: sha256(token),
        expiresAt,
        ip: client.ip,
        userAgent: client.userAgent,
      },
    });
    return { token, expiresAt };
  }
}
