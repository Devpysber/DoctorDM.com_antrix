import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { createPrismaClient, type PrismaClient } from '@doctordm/database';

/**
 * Prisma client for the API. Created on first use so endpoints that do not touch the
 * database (health, docs) work without one.
 */
@Injectable()
export class PrismaService implements OnModuleDestroy {
  private client?: PrismaClient;

  get db(): PrismaClient {
    this.client ??= createPrismaClient();
    return this.client;
  }

  async onModuleDestroy() {
    await this.client?.$disconnect();
  }
}
