import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  prospectAssignSchema,
  prospectQuerySchema,
  salesActivitySchema,
  salesMemberSchema,
  salesSettingsSchema,
  salesTerritorySchema,
  trackSchema,
  whatsappLeadSchema,
  emailOptOutSchema,
} from '@doctordm/validation';
import type { Request } from 'express';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import type { AuthContext, AuthedRequest } from '../auth/auth.types';
import { assertSameOrigin, CurrentAuth, RequirePermissions, SessionGuard } from '../auth/guards';
import { loadEnv } from '../common/config/env';
import { PrismaService } from '../prisma/prisma.service';
import { AutomationsService } from './automations.service';
import { DashboardService } from './dashboard.service';
import { ProspectsService } from './prospects.service';
import { SalesSettingsService } from './sales-settings.service';
import { TeamService } from './team.service';
import { TrafficService } from './traffic.service';
import { WhatsAppService } from './whatsapp.service';
import { validWebhookSignature } from './whatsapp.provider';

class WhatsAppLeadDto extends createZodDto(whatsappLeadSchema) {}
class TrackDto extends createZodDto(trackSchema) {}
class ProspectQueryDto extends createZodDto(prospectQuerySchema) {}
class ActivityDto extends createZodDto(salesActivitySchema) {}
class AssignDto extends createZodDto(prospectAssignSchema) {}
class MemberDto extends createZodDto(salesMemberSchema) {}
class TerritoryDto extends createZodDto(salesTerritorySchema) {}
class SettingsDto extends createZodDto(salesSettingsSchema) {}
class UnsubscribeDto extends createZodDto(z.object({ token: z.string().min(10).max(200) })) {}
class EmailOptOutDto extends createZodDto(emailOptOutSchema) {}
class DaysQuery extends createZodDto(
  z.object({
    days: z.coerce
      .number()
      .int()
      .refine((d) => [7, 30, 90].includes(d))
      .default(30),
  }),
) {}
class AiQuery extends createZodDto(z.object({ ai: z.enum(['0', '1']).default('1') })) {}

const uuid = (v: string) => {
  const r = z.uuid().safeParse(v);
  if (!r.success) throw new BadRequestException('Invalid id.');
  return r.data;
};

/** Public: the WhatsApp button, the traffic beacon and email opt-out. No login. */
@ApiTags('public')
@Controller()
export class SalesPublicController {
  constructor(
    private readonly whatsapp: WhatsAppService,
    private readonly traffic: TrafficService,
    private readonly settings: SalesSettingsService,
    private readonly prisma: PrismaService,
  ) {}

  @Post('whatsapp/leads')
  @HttpCode(202)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  whatsappLead(@Body() body: WhatsAppLeadDto, @Req() req: AuthedRequest) {
    assertSameOrigin(req);
    return this.whatsapp.submit(body);
  }

  /** Cookieless page-view beacon (navigator.sendBeacon). */
  @Post('track')
  @HttpCode(204)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async track(@Body() body: TrackDto, @Req() req: AuthedRequest) {
    assertSameOrigin(req);
    await this.traffic.record(body, req.headers['user-agent']);
  }

  @Post('sales/unsubscribe')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async unsubscribe(@Body() body: UnsubscribeDto, @Req() req: AuthedRequest) {
    assertSameOrigin(req);
    const id = await this.settings.verify('unsubscribe', body.token);
    if (!id) throw new BadRequestException('This link is not valid.');
    const db = this.prisma.db;
    const p = await db.salesProspect.findUnique({ where: { id }, select: { emailOptOutAt: true } });
    if (!p) throw new NotFoundException('This link is not valid.');
    if (!p.emailOptOutAt)
      await db.$transaction(async (tx) => {
        await tx.salesProspect.update({ where: { id }, data: { emailOptOutAt: new Date() } });
        await tx.salesSequenceEnrollment.updateMany({
          where: { prospectId: id, status: 'ACTIVE' },
          data: { status: 'STOPPED', stopReason: 'unsubscribed' },
        });
        await tx.salesActivity.create({
          data: { prospectId: id, type: 'SYSTEM', note: 'Unsubscribed from DoctorDM emails' },
        });
      });
    return { unsubscribed: true };
  }

  /**
   * "Stop emailing me" for anyone, without a link token: outreach emails sent outside DoctorDM's
   * own automations link to /unsubscribe/. Always answers the same way, so it reveals nothing
   * about which addresses DoctorDM has.
   */
  @Post('email-opt-outs')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async optOut(@Body() body: EmailOptOutDto, @Req() req: AuthedRequest) {
    assertSameOrigin(req);
    if (body.website) return { unsubscribed: true };
    const email = body.email;
    await this.prisma.db.$transaction(async (tx) => {
      await tx.emailOptOut.upsert({
        where: { emailNormalized: email },
        update: {},
        create: { emailNormalized: email, source: 'unsubscribe_page' },
      });
      // Stop any automated sequence already going to this address.
      await tx.salesSequenceEnrollment.updateMany({
        where: { toEmail: { equals: email, mode: 'insensitive' }, status: 'ACTIVE' },
        data: { status: 'STOPPED', stopReason: 'unsubscribed' },
      });
    });
    return { unsubscribed: true };
  }

  /** Meta webhook verification (official WhatsApp API). 404 until it is configured. */
  @Get('whatsapp/webhook')
  verify(
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') token?: string,
    @Query('hub.challenge') challenge?: string,
  ) {
    return this.whatsapp.verifyWebhook(mode, token, challenge);
  }

  @Post('whatsapp/webhook')
  @HttpCode(200)
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  webhook(
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-hub-signature-256') signature?: string,
  ) {
    const secret = loadEnv().WHATSAPP_APP_SECRET;
    if (!secret) throw new NotFoundException();
    if (!req.rawBody || !validWebhookSignature(req.rawBody, signature, secret))
      throw new UnauthorizedException('Bad signature.');
    return this.whatsapp.receive(req.body as Parameters<WhatsAppService['receive']>[0]);
  }
}

/** The CRM for salespeople (sales.work); managers (sales.manage) see every city. */
@ApiTags('sales')
@Controller('sales')
@UseGuards(SessionGuard)
@RequirePermissions('sales.work')
export class SalesController {
  constructor(
    private readonly prospects: ProspectsService,
    private readonly team: TeamService,
  ) {}

  @Get('me')
  me(@CurrentAuth() a: AuthContext) {
    return this.prospects.myStats(a);
  }

  @Get('next-calls')
  next(@CurrentAuth() a: AuthContext, @Query() q: AiQuery) {
    return this.prospects.nextCalls(a, 5, { useAi: q.ai === '1' });
  }

  @Get('prospects')
  list(@CurrentAuth() a: AuthContext, @Query() q: ProspectQueryDto) {
    return this.prospects.list(a, q);
  }

  @Get('prospects/:id')
  detail(@CurrentAuth() a: AuthContext, @Param('id') id: string) {
    return this.prospects.detail(a, uuid(id));
  }

  @Post('prospects/:id/activities')
  @HttpCode(200)
  log(@CurrentAuth() a: AuthContext, @Param('id') id: string, @Body() body: ActivityDto) {
    return this.prospects.logActivity(a, uuid(id), body);
  }

  @Get('prospects/:id/pitch')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  pitch(@CurrentAuth() a: AuthContext, @Param('id') id: string, @Query() q: AiQuery) {
    return this.prospects.pitch(a, uuid(id), { useAi: q.ai === '1' });
  }

  @Get('cities')
  cities() {
    return this.team.cities();
  }
}

/** Sales management: dashboard, assignments, team, territories and settings. */
@ApiTags('sales')
@Controller('sales')
@UseGuards(SessionGuard)
@RequirePermissions('sales.manage')
export class SalesManageController {
  constructor(
    private readonly prospects: ProspectsService,
    private readonly team: TeamService,
    private readonly dashboard: DashboardService,
    private readonly settings: SalesSettingsService,
    private readonly automations: AutomationsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('dashboard')
  overview(@Query() q: DaysQuery) {
    return this.dashboard.overview(q.days);
  }

  @Post('prospects/:id/assign')
  @HttpCode(200)
  assign(@CurrentAuth() a: AuthContext, @Param('id') id: string, @Body() body: AssignDto) {
    return this.prospects.assign(a, uuid(id), body.ownerId);
  }

  @Get('team')
  listTeam() {
    return this.team.list();
  }

  @Post('team')
  @HttpCode(201)
  @RequirePermissions('sales.manage', 'users.manage_roles')
  add(@CurrentAuth() a: AuthContext, @Body() body: MemberDto) {
    return this.team.add(a, body);
  }

  @Delete('team/:userId')
  @RequirePermissions('sales.manage', 'users.manage_roles')
  remove(@CurrentAuth() a: AuthContext, @Param('userId') userId: string) {
    return this.team.remove(a, uuid(userId));
  }

  @Put('team/:userId/cities')
  cities(
    @CurrentAuth() a: AuthContext,
    @Param('userId') userId: string,
    @Body() body: TerritoryDto,
  ) {
    return this.team.setTerritories(a, uuid(userId), body.cityIds);
  }

  @Get('settings')
  getSettings() {
    return this.settings.status();
  }

  /** Addresses that asked not to be emailed: remove them from any outreach list before sending. */
  @Get('opt-outs')
  async optOuts() {
    const items = await this.prisma.db.emailOptOut.findMany({
      orderBy: { createdAt: 'desc' },
      select: { emailNormalized: true, source: true, createdAt: true },
    });
    return { items };
  }

  @Put('settings')
  putSettings(@CurrentAuth() a: AuthContext, @Body() body: SettingsDto) {
    return this.settings.update(a, body);
  }

  @Post('automations/run')
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  run() {
    return this.automations.runOnce(new Date(), { force: true });
  }
}
