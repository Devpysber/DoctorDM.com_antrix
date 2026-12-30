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
import {
  publicRequestSchema,
  requestDecisionSchema,
  requestVisibilitySchema,
} from '@doctordm/validation';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { type AuthContext, type AuthedRequest, SESSION_COOKIE } from '../auth/auth.types';
import { AuthService } from '../auth/auth.service';
import {
  assertSameOrigin,
  clientInfo,
  CurrentAuth,
  RequirePermissions,
  SessionGuard,
} from '../auth/guards';
import { RequestsService } from './requests.service';

class PublicRequestDto extends createZodDto(publicRequestSchema) {}
class RequestDecisionDto extends createZodDto(requestDecisionSchema) {}
class RequestVisibilityDto extends createZodDto(requestVisibilitySchema) {}
class RequestQueueQuery extends createZodDto(
  z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional() }),
) {}

const uuid = (v: string) => {
  const r = z.uuid().safeParse(v);
  if (!r.success) throw new BadRequestException('Invalid id.');
  return r.data;
};

/** Public form on /report/. No login needed; strict rate limit and a honeypot field. */
@ApiTags('public')
@Controller('requests')
export class RequestsController {
  constructor(
    private readonly requests: RequestsService,
    private readonly auth: AuthService,
  ) {}

  @Post()
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async submit(@Body() body: PublicRequestDto, @Req() req: AuthedRequest) {
    assertSameOrigin(req);
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    const auth = await this.auth.resolve(token);
    // Linked to the account only when the answer goes to that account's own verified email.
    const own = auth?.emailVerified && auth.email === body.email ? auth : null;
    return this.requests.submit(body, own);
  }
}

/** Staff queue. `compliance.review`: Compliance Reviewer and Super Administrator. */
@ApiTags('admin')
@Controller('admin/requests')
@UseGuards(SessionGuard)
export class RequestsAdminController {
  constructor(private readonly requests: RequestsService) {}

  @Get()
  @RequirePermissions('compliance.review')
  list(@Query() q: RequestQueueQuery) {
    return this.requests.list(q.status);
  }

  @Post(':id/decision')
  @HttpCode(200)
  @RequirePermissions('compliance.review')
  decide(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: RequestDecisionDto,
    @Req() req: AuthedRequest,
  ) {
    return this.requests.decide(a, uuid(id), body, clientInfo(req));
  }

  @Post(':id/listing-visibility')
  @HttpCode(200)
  @RequirePermissions('compliance.review')
  setListingHidden(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: RequestVisibilityDto,
    @Req() req: AuthedRequest,
  ) {
    return this.requests.setListingHidden(a, uuid(id), body.hidden, clientInfo(req));
  }
}
