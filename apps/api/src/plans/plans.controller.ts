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
  enquiryDecisionSchema,
  enquirySchema,
  upgradeDecisionSchema,
  upgradeRequestSchema,
} from '@doctordm/validation';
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
import { PlansService, type SubjectKind } from './plans.service';

class UpgradeRequestDto extends createZodDto(upgradeRequestSchema) {}
class UpgradeDecisionDto extends createZodDto(upgradeDecisionSchema) {}
class EnquiryDto extends createZodDto(enquirySchema) {}
class EnquiryDecisionDto extends createZodDto(enquiryDecisionSchema) {}
class CancelDto extends createZodDto(z.object({ note: z.string().trim().max(500).optional() })) {}
class EnquiryQueueQuery extends createZodDto(
  z.object({ status: z.enum(['PENDING_REVIEW', 'DELIVERED', 'DECLINED']).optional() }),
) {}
class UpgradeQueueQuery extends createZodDto(
  z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN']).optional() }),
) {}

const uuid = (v: string) => {
  const r = z.uuid().safeParse(v);
  if (!r.success) throw new BadRequestException('Invalid id.');
  return r.data;
};
const kind = (v: string): SubjectKind => {
  if (v === 'professionals') return 'professional';
  if (v === 'institutions') return 'institution';
  throw new BadRequestException('Unknown account type.');
};

/**
 * Plan state, upgrade requests and the enquiry inbox for both dashboards:
 * `/me/professionals/:id/...` and `/me/institutions/:id/...`. Access is checked in the service.
 */
@ApiTags('dashboard')
@Controller('me/:kind/:id')
@UseGuards(SessionGuard)
export class PlanDashboardController {
  constructor(private readonly plans: PlansService) {}

  @Get('plan')
  plan(@CurrentAuth() a: AuthContext, @Param('kind') k: string, @Param('id') id: string) {
    return this.plans.plan(a, { kind: kind(k), id: uuid(id) });
  }

  @Post('upgrade-requests')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  requestUpgrade(
    @CurrentAuth() a: AuthContext,
    @Param('kind') k: string,
    @Param('id') id: string,
    @Body() body: UpgradeRequestDto,
    @Req() req: AuthedRequest,
  ) {
    return this.plans.requestUpgrade(a, { kind: kind(k), id: uuid(id) }, body, clientInfo(req));
  }

  @Get('enquiries')
  enquiries(@CurrentAuth() a: AuthContext, @Param('kind') k: string, @Param('id') id: string) {
    return this.plans.enquiries(a, { kind: kind(k), id: uuid(id) });
  }
}

/** Public enquiry form on Pro profiles. No login; strict rate limit and a honeypot field. */
@ApiTags('public')
@Controller('enquiries')
export class EnquiriesController {
  constructor(private readonly plans: PlansService) {}

  @Post()
  @HttpCode(202)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  submit(@Body() body: EnquiryDto, @Req() req: AuthedRequest) {
    assertSameOrigin(req);
    return this.plans.submitEnquiry(body);
  }
}

/** Staff screening of enquiries. Permission checked by SessionGuard. */
@ApiTags('admin')
@Controller('admin/enquiries')
@UseGuards(SessionGuard)
export class EnquiriesAdminController {
  constructor(private readonly plans: PlansService) {}

  @Get()
  @RequirePermissions('enquiries.review')
  list(@Query() q: EnquiryQueueQuery) {
    return this.plans.listEnquiriesForReview(q.status);
  }

  @Post(':id/decision')
  @HttpCode(200)
  @RequirePermissions('enquiries.review')
  decide(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: EnquiryDecisionDto,
    @Req() req: AuthedRequest,
  ) {
    return this.plans.decideEnquiry(a, uuid(id), body, clientInfo(req));
  }
}

/** Staff handling of upgrade requests and subscriptions (manual until payments exist). */
@ApiTags('admin')
@Controller('admin')
@UseGuards(SessionGuard)
export class SubscriptionsAdminController {
  constructor(private readonly plans: PlansService) {}

  @Get('upgrade-requests')
  @RequirePermissions('subscriptions.manage')
  list(@Query() q: UpgradeQueueQuery) {
    return this.plans.listUpgradeRequests(q.status);
  }

  @Post('upgrade-requests/:id/decision')
  @HttpCode(200)
  @RequirePermissions('subscriptions.manage')
  decide(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: UpgradeDecisionDto,
    @Req() req: AuthedRequest,
  ) {
    return this.plans.decideUpgrade(a, uuid(id), body, clientInfo(req));
  }

  @Post('subscriptions/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('subscriptions.manage')
  cancel(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: CancelDto,
    @Req() req: AuthedRequest,
  ) {
    return this.plans.cancelSubscription(a, uuid(id), body.note, clientInfo(req));
  }
}
