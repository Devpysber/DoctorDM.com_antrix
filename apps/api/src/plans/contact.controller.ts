import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { SessionGuard } from '../auth/guards';
import { PrismaService } from '../prisma/prisma.service';

const PUBLIC = { recordStatus: 'ACTIVE', visibility: 'PUBLIC', deletedAt: null } as const;

/**
 * Listing phone numbers are shown only to signed-in visitors, so they are never in public page
 * HTML or structured data. Anonymous visitors use "Book / Get callback" instead.
 */
@ApiTags('public')
@Controller('contact')
@UseGuards(SessionGuard)
export class ContactController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('institution/:slug')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async institution(@Param('slug') slug: string) {
    const i = await this.prisma.db.institution.findFirst({
      where: { slug, ...PUBLIC },
      select: {
        branches: {
          where: { deletedAt: null },
          orderBy: [{ isMain: 'desc' }, { name: 'asc' }],
          select: { id: true, name: true, phone: true },
        },
      },
    });
    if (!i) throw new NotFoundException('Listing not found.');
    return { phones: i.branches.filter((b) => b.phone) };
  }

  @Get('professional/:slug')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async professional(@Param('slug') slug: string) {
    const p = await this.prisma.db.professional.findFirst({
      where: { slug, ...PUBLIC },
      select: {
        affiliations: {
          where: { status: { in: ['CONFIRMED', 'PROPOSED_BY_PROFESSIONAL', 'FROM_SOURCE'] } },
          orderBy: { isPrimary: 'desc' },
          select: { branch: { select: { id: true, name: true, phone: true } } },
        },
      },
    });
    if (!p) throw new NotFoundException('Profile not found.');
    return {
      phones: p.affiliations.flatMap((a) => (a.branch?.phone ? [a.branch] : [])),
    };
  }
}
