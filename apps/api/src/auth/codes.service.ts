import { BadRequestException, Injectable } from '@nestjs/common';
import type { CodePurpose, Prisma } from '@doctordm/database';
import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const hash = (id: string, code: string) =>
  createHash('sha256').update(`${id}:${code}`).digest('hex');

/** Six-digit one-time codes. Only a salted hash is stored; codes expire and allow 5 attempts. */
@Injectable()
export class CodesService {
  constructor(private readonly prisma: PrismaService) {}

  async issue(params: {
    userId: string;
    purpose: CodePurpose;
    target: string;
    subjectId?: string;
  }) {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const db = this.prisma.db;
    // Any earlier unused code for the same purpose stops working.
    await db.verificationCode.updateMany({
      where: {
        userId: params.userId,
        purpose: params.purpose,
        subjectId: params.subjectId ?? null,
        consumedAt: null,
      },
      data: { consumedAt: new Date() },
    });
    const row = await db.verificationCode.create({
      data: {
        ...params,
        subjectId: params.subjectId ?? null,
        codeHash: 'pending',
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    });
    await db.verificationCode.update({
      where: { id: row.id },
      data: { codeHash: hash(row.id, code) },
    });
    return code;
  }

  /** Throws 400 unless the code is valid; marks it used on success. */
  async consume(
    params: { userId: string; purpose: CodePurpose; subjectId?: string; code: string },
    tx?: Prisma.TransactionClient,
  ) {
    const db = tx ?? this.prisma.db;
    const row = await db.verificationCode.findFirst({
      where: {
        userId: params.userId,
        purpose: params.purpose,
        subjectId: params.subjectId ?? null,
        consumedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!row || row.expiresAt < new Date() || row.attempts >= MAX_ATTEMPTS) {
      throw new BadRequestException('This code has expired. Request a new one.');
    }
    const ok = timingSafeEqual(Buffer.from(row.codeHash), Buffer.from(hash(row.id, params.code)));
    if (!ok) {
      await db.verificationCode.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('That code is not correct.');
    }
    await db.verificationCode.update({ where: { id: row.id }, data: { consumedAt: new Date() } });
    return row;
  }
}
