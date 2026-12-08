import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  consultationHoursSchema,
  onlineConsultationSchema,
  professionalDetailsSchema,
  profileChangeDecisionSchema,
  profileChangeRequestSchema,
} from '@doctordm/validation';
import { createZodDto, ZodValidationPipe } from 'nestjs-zod';
import type { ProfileChangeRequestInput } from '@doctordm/validation';
import { z } from 'zod';
import type { AuthContext, AuthedRequest } from '../auth/auth.types';
import { clientInfo, CurrentAuth, RequirePermissions, SessionGuard } from '../auth/guards';
import { ProfilesService } from './profiles.service';

class DetailsDto extends createZodDto(professionalDetailsSchema) {}
class HoursDto extends createZodDto(consultationHoursSchema) {}
class OnlineConsultationDto extends createZodDto(onlineConsultationSchema) {}
class ChangeDecisionDto extends createZodDto(profileChangeDecisionSchema) {}
class OptionsQuery extends createZodDto(z.object({ q: z.string().max(100).optional() })) {}
class ChangeQueueQuery extends createZodDto(
  z.object({ status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN']).optional() }),
) {}

const uuid = (v: string) => {
  const r = z.uuid().safeParse(v);
  if (!r.success) throw new BadRequestException('Invalid id.');
  return r.data;
};

/** Professional dashboard (PRD part 11). Access requires an active account row for the profile. */
@ApiTags('dashboard')
@Controller('me/professionals')
@UseGuards(SessionGuard)
export class ProfessionalDashboardController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get()
  mine(@CurrentAuth() a: AuthContext) {
    return this.profiles.listMine(a);
  }

  @Get(':id')
  overview(@CurrentAuth() a: AuthContext, @Param('id') id: string) {
    return this.profiles.overview(a, uuid(id));
  }

  @Get(':id/options')
  options(@CurrentAuth() a: AuthContext, @Param('id') id: string, @Query() q: OptionsQuery) {
    return this.profiles.options(a, uuid(id), q.q);
  }

  @Patch(':id/details')
  details(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: DetailsDto,
    @Req() req: AuthedRequest,
  ) {
    return this.profiles.updateDetails(a, uuid(id), body, clientInfo(req));
  }

  /** Says whether the professional consults online, with a link to their own booking page. */
  @Put(':id/online-consultation')
  onlineConsultation(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: OnlineConsultationDto,
    @Req() req: AuthedRequest,
  ) {
    return this.profiles.updateOnlineConsultation(a, uuid(id), body, clientInfo(req));
  }

  @Put(':id/affiliations/:affiliationId/hours')
  hours(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Param('affiliationId') affiliationId: string,
    @Body() body: HoursDto,
    @Req() req: AuthedRequest,
  ) {
    return this.profiles.updateConsultationHours(
      a,
      uuid(id),
      uuid(affiliationId),
      body,
      clientInfo(req),
    );
  }

  /** Answer a clinic that listed this doctor. */
  @Post(':id/affiliations/:affiliationId/:action')
  @HttpCode(200)
  decideAffiliation(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Param('affiliationId') affiliationId: string,
    @Param('action') action: string,
    @Req() req: AuthedRequest,
  ) {
    const parsed = z.enum(['confirm', 'decline']).safeParse(action);
    if (!parsed.success) throw new BadRequestException('Unknown action.');
    return this.profiles.decideAffiliation(
      a,
      uuid(id),
      uuid(affiliationId),
      parsed.data,
      clientInfo(req),
    );
  }

  @Post(':id/change-requests')
  requestChange(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    // A union schema cannot be a DTO class, so it is validated with an explicit pipe.
    @Body(new ZodValidationPipe(profileChangeRequestSchema)) body: ProfileChangeRequestInput,
    @Req() req: AuthedRequest,
  ) {
    return this.profiles.requestChange(a, uuid(id), body, clientInfo(req));
  }

  @Post(':id/change-requests/:requestId/withdraw')
  @HttpCode(200)
  withdraw(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Req() req: AuthedRequest,
  ) {
    return this.profiles.withdrawChange(a, uuid(id), uuid(requestId), clientInfo(req));
  }
}

/** Staff review of profile changes. Permission checked by SessionGuard. */
@ApiTags('admin')
@Controller('admin/profile-changes')
@UseGuards(SessionGuard)
export class ProfileChangesAdminController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get()
  @RequirePermissions('profile_changes.review')
  list(@Query() q: ChangeQueueQuery) {
    return this.profiles.listForReview(q.status);
  }

  @Post(':id/decision')
  @HttpCode(200)
  @RequirePermissions('profile_changes.review')
  decide(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: ChangeDecisionDto,
    @Req() req: AuthedRequest,
  ) {
    return this.profiles.decide(a, uuid(id), body, clientInfo(req));
  }
}
