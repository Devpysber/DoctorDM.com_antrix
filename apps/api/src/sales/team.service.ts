import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { SalesMemberInput } from '@doctordm/validation';
import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import { AuditService } from '../audit/audit.service';
import type { AuthContext } from '../auth/auth.types';
import { PrismaService } from '../prisma/prisma.service';
import { ProspectsService } from './prospects.service';

export const SALES_ROLES = ['SALES_EXECUTIVE', 'SALES_MANAGER'] as const;
const DAY = 24 * 3_600_000;

/**
 * The sales team: logins, roles and city territories. Adding someone either grants the role to
 * their existing DoctorDM login or creates a login with a one-time password shown to the
 * manager once (they change it from their account page). Every change is audited.
 */
@Injectable()
export class TeamService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly prospects: ProspectsService,
  ) {}

  async list() {
    const db = this.prisma.db;
    const users = await db.user.findMany({
      where: { deletedAt: null, roles: { some: { role: { code: { in: [...SALES_ROLES] } } } } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        email: true,
        fullName: true,
        lastLoginAt: true,
        status: true,
        roles: { select: { role: { select: { code: true, name: true } } } },
        salesTerritories: { select: { city: { select: { id: true, name: true } } } },
      },
    });
    const ids = users.map((u) => u.id);
    const since7 = new Date(Date.now() - 7 * DAY);
    const since30 = new Date(Date.now() - 30 * DAY);
    const [calls, connected, owned, due, converted] = await Promise.all([
      db.salesActivity.groupBy({
        by: ['userId'],
        where: { userId: { in: ids }, type: 'CALL', createdAt: { gte: since7 } },
        _count: { _all: true },
      }),
      db.salesActivity.groupBy({
        by: ['userId'],
        where: {
          userId: { in: ids },
          type: 'CALL',
          createdAt: { gte: since7 },
          outcome: { in: ['CONNECTED', 'INTERESTED', 'NOT_INTERESTED', 'CALL_BACK_LATER'] },
        },
        _count: { _all: true },
      }),
      db.salesProspect.groupBy({
        by: ['ownerId'],
        where: { ownerId: { in: ids }, stage: { notIn: ['CONVERTED', 'DO_NOT_CONTACT', 'LOST'] } },
        _count: { _all: true },
      }),
      db.salesProspect.groupBy({
        by: ['ownerId'],
        where: {
          ownerId: { in: ids },
          stage: { notIn: ['CONVERTED', 'DO_NOT_CONTACT'] },
          nextFollowUpAt: { lte: new Date() },
        },
        _count: { _all: true },
      }),
      db.salesProspect.groupBy({
        by: ['ownerId'],
        where: { ownerId: { in: ids }, stage: 'CONVERTED', convertedAt: { gte: since30 } },
        _count: { _all: true },
      }),
    ]);
    const by = (
      rows: { userId?: string | null; ownerId?: string | null; _count: { _all: number } }[],
    ) => new Map(rows.map((r) => [r.userId ?? r.ownerId, r._count._all]));
    const [c, cn, o, d, cv] = [by(calls), by(connected), by(owned), by(due), by(converted)];
    return users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.fullName ?? u.email,
      status: u.status,
      lastLoginAt: u.lastLoginAt,
      roles: u.roles
        .filter((r) => (SALES_ROLES as readonly string[]).includes(r.role.code))
        .map((r) => ({ code: r.role.code, name: r.role.name })),
      cities: u.salesTerritories.map((t) => t.city),
      calls7: c.get(u.id) ?? 0,
      connected7: cn.get(u.id) ?? 0,
      openProspects: o.get(u.id) ?? 0,
      overdueFollowUps: d.get(u.id) ?? 0,
      conversions30: cv.get(u.id) ?? 0,
    }));
  }

  async add(auth: AuthContext, input: SalesMemberInput) {
    const db = this.prisma.db;
    const role = await db.role.findUnique({ where: { code: input.role } });
    if (!role) throw new BadRequestException('Sales roles are missing: run the latest migration.');
    const existing = await db.user.findUnique({ where: { email: input.email } });
    if (existing?.id === auth.userId)
      throw new ForbiddenException('You cannot change your own roles.');
    if (existing?.deletedAt) throw new BadRequestException('That account has been deleted.');
    const password = existing ? null : randomBytes(9).toString('base64url');
    const user = await db.$transaction(async (tx) => {
      const user =
        existing ??
        (await tx.user.create({
          data: {
            email: input.email,
            fullName: input.fullName,
            // Created by a manager who knows the person; they sign in with the one-time password.
            emailVerifiedAt: new Date(),
            passwordHash: await argon2.hash(password!, { type: argon2.argon2id }),
          },
        }));
      await tx.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        update: {},
        create: { userId: user.id, roleId: role.id, grantedById: auth.userId },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: existing ? 'user.role_granted' : 'user.created_with_role',
          entityType: 'user',
          entityId: user.id,
          after: { role: input.role },
        },
        tx,
      );
      return user;
    });
    return { id: user.id, email: user.email, created: !existing, oneTimePassword: password };
  }

  async remove(auth: AuthContext, userId: string) {
    if (userId === auth.userId) throw new ForbiddenException('You cannot change your own roles.');
    const db = this.prisma.db;
    const roles = await db.role.findMany({ where: { code: { in: [...SALES_ROLES] } } });
    await db.$transaction(async (tx) => {
      const { count } = await tx.userRole.deleteMany({
        where: { userId, roleId: { in: roles.map((r) => r.id) } },
      });
      if (count === 0) throw new NotFoundException('Not on the sales team.');
      await tx.salesTerritory.deleteMany({ where: { userId } });
      // Their open prospects go back to the pool; converted ones keep the credit.
      await tx.salesProspect.updateMany({
        where: { ownerId: userId, stage: { not: 'CONVERTED' } },
        data: { ownerId: null },
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'user.sales_roles_revoked',
          entityType: 'user',
          entityId: userId,
        },
        tx,
      );
    });
    return { removed: true };
  }

  async setTerritories(auth: AuthContext, userId: string, cityIds: string[]) {
    const db = this.prisma.db;
    const member = await db.user.findFirst({
      where: {
        id: userId,
        deletedAt: null,
        roles: { some: { role: { code: { in: [...SALES_ROLES] } } } },
      },
      select: { id: true, salesTerritories: { select: { cityId: true } } },
    });
    if (!member) throw new NotFoundException('Not on the sales team.');
    const unique = [...new Set(cityIds)];
    const found = await db.city.count({ where: { id: { in: unique } } });
    if (found !== unique.length) throw new BadRequestException('Unknown city.');
    await db.$transaction(async (tx) => {
      await tx.salesTerritory.deleteMany({ where: { userId, cityId: { notIn: unique } } });
      await tx.salesTerritory.createMany({
        data: unique.map((cityId) => ({ userId, cityId })),
        skipDuplicates: true,
      });
      await this.audit.log(
        {
          actorId: auth.userId,
          action: 'sales.territories_set',
          entityType: 'user',
          entityId: userId,
          before: { cityIds: member.salesTerritories.map((t) => t.cityId) },
          after: { cityIds: unique },
        },
        tx,
      );
    });
    return this.list();
  }

  /** Cities that have prospects, busiest first, with who covers them. */
  async cities() {
    const db = this.prisma.db;
    // First visit after deploy, before the automations have run: create the prospects now.
    if ((await db.salesProspect.count()) === 0) await this.prospects.sync();
    const groups = await db.salesProspect.groupBy({
      by: ['cityId'],
      where: { cityId: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { cityId: 'desc' } },
      take: 500,
    });
    const cities = await db.city.findMany({
      where: { id: { in: groups.map((g) => g.cityId!) } },
      select: {
        id: true,
        name: true,
        state: { select: { name: true } },
        salesTerritories: { select: { user: { select: { fullName: true, email: true } } } },
      },
    });
    const byId = new Map(cities.map((c) => [c.id, c]));
    return groups.map((g) => {
      const c = byId.get(g.cityId!)!;
      return {
        id: c.id,
        name: c.name,
        state: c.state.name,
        prospects: g._count._all,
        coveredBy: c.salesTerritories.map((t) => t.user.fullName ?? t.user.email),
      };
    });
  }
}
