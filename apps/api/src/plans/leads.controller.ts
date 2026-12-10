import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { leadOtpSchema, leadSchema } from '@doctordm/validation';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import type { AuthContext, AuthedRequest } from '../auth/auth.types';
import {
  assertSameOrigin,
  clientInfo,
  CurrentAuth,
  RequirePermissions,
  SessionGuard,
} from '../auth/guards';
import { LeadsService } from './leads.service';

class LeadOtpDto extends createZodDto(leadOtpSchema) {}
class LeadDto extends createZodDto(leadSchema) {}
class LeadQueueQuery extends createZodDto(
  z.object({ status: z.enum(['unclaimed', 'claimed', 'general', 'spam', 'all']).optional() }),
) {}

const uuid = (v: string) => {
  const r = z.uuid().safeParse(v);
  if (!r.success) throw new BadRequestException('Invalid id.');
  return r.data;
};

/** "Book / Get callback" on every public profile. No login; the phone is verified by SMS code. */
@ApiTags('public')
@Controller('leads')
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Post('otp')
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  otp(@Body() body: LeadOtpDto, @Req() req: AuthedRequest) {
    assertSameOrigin(req);
    return this.leads.sendCode(body.phone);
  }

  @Post()
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  submit(@Body() body: LeadDto, @Req() req: AuthedRequest) {
    assertSameOrigin(req);
    return this.leads.submit(body);
  }
}

/** Callback leads for an approved account: `/me/professionals/:id/leads`, `/me/institutions/:id/leads`. */
@ApiTags('dashboard')
@Controller('me/:kind/:id/leads')
@UseGuards(SessionGuard)
export class LeadsDashboardController {
  constructor(private readonly leads: LeadsService) {}

  @Get()
  list(@CurrentAuth() a: AuthContext, @Param('kind') k: string, @Param('id') id: string) {
    const kind =
      k === 'professionals' ? 'professional' : k === 'institutions' ? 'institution' : null;
    if (!kind) throw new BadRequestException('Unknown account type.');
    return this.leads.forAccount(a, { kind, id: uuid(id) });
  }
}

/** Staff view of every callback lead. Same permission as enquiry screening. */
@ApiTags('admin')
@Controller('admin/leads')
@UseGuards(SessionGuard)
export class LeadsAdminController {
  constructor(private readonly leads: LeadsService) {}

  @Get()
  @RequirePermissions('enquiries.review')
  list(@Query() q: LeadQueueQuery) {
    return this.leads.listForStaff(q.status);
  }

  @Post(':id/spam')
  @HttpCode(200)
  @RequirePermissions('enquiries.review')
  spam(@CurrentAuth() a: AuthContext, @Param('id') id: string, @Req() req: AuthedRequest) {
    return this.leads.markSpam(a, uuid(id), clientInfo(req));
  }
}
