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
  branchContactSchema,
  institutionAffiliationProposalSchema,
  institutionChangeRequestSchema,
  institutionDetailsSchema,
  institutionServicesSchema,
  operatingHoursSchema,
  type InstitutionChangeRequestInput,
} from '@doctordm/validation';
import { createZodDto, ZodValidationPipe } from 'nestjs-zod';
import { z } from 'zod';
import type { AuthContext, AuthedRequest } from '../auth/auth.types';
import { clientInfo, CurrentAuth, SessionGuard } from '../auth/guards';
import { InstitutionsService } from './institutions.service';

class DetailsDto extends createZodDto(institutionDetailsSchema) {}
class ContactDto extends createZodDto(branchContactSchema) {}
class HoursDto extends createZodDto(operatingHoursSchema) {}
class ServicesDto extends createZodDto(institutionServicesSchema) {}
class ProposalDto extends createZodDto(institutionAffiliationProposalSchema) {}
class OptionsQuery extends createZodDto(z.object({ q: z.string().max(100).optional() })) {}

const uuid = (v: string) => {
  const r = z.uuid().safeParse(v);
  if (!r.success) throw new BadRequestException('Invalid id.');
  return r.data;
};
const doctorAction = (v: string) => {
  const r = z.enum(['confirm', 'decline', 'end']).safeParse(v);
  if (!r.success) throw new BadRequestException('Unknown action.');
  return r.data;
};

/**
 * Clinic and hospital dashboard (PRD 8.5 and part 12). Every route needs an active
 * institution_account_users row; roles and branch scope are checked in the service.
 */
@ApiTags('dashboard')
@Controller('me/institutions')
@UseGuards(SessionGuard)
export class InstitutionDashboardController {
  constructor(private readonly institutions: InstitutionsService) {}

  @Get()
  mine(@CurrentAuth() a: AuthContext) {
    return this.institutions.listMine(a);
  }

  @Get(':id')
  overview(@CurrentAuth() a: AuthContext, @Param('id') id: string) {
    return this.institutions.overview(a, uuid(id));
  }

  @Get(':id/options')
  options(@CurrentAuth() a: AuthContext, @Param('id') id: string, @Query() q: OptionsQuery) {
    return this.institutions.options(a, uuid(id), q.q);
  }

  @Patch(':id/details')
  details(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: DetailsDto,
    @Req() req: AuthedRequest,
  ) {
    return this.institutions.updateDetails(a, uuid(id), body, clientInfo(req));
  }

  @Put(':id/branches/:branchId/contact')
  contact(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Param('branchId') branchId: string,
    @Body() body: ContactDto,
    @Req() req: AuthedRequest,
  ) {
    return this.institutions.updateBranchContact(
      a,
      uuid(id),
      uuid(branchId),
      body,
      clientInfo(req),
    );
  }

  @Put(':id/branches/:branchId/hours')
  hours(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Param('branchId') branchId: string,
    @Body() body: HoursDto,
    @Req() req: AuthedRequest,
  ) {
    return this.institutions.updateBranchHours(a, uuid(id), uuid(branchId), body, clientInfo(req));
  }

  @Put(':id/services')
  services(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: ServicesDto,
    @Req() req: AuthedRequest,
  ) {
    return this.institutions.updateServices(a, uuid(id), body, clientInfo(req));
  }

  @Post(':id/doctors')
  proposeDoctor(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: ProposalDto,
    @Req() req: AuthedRequest,
  ) {
    return this.institutions.proposeDoctor(a, uuid(id), body, clientInfo(req));
  }

  @Post(':id/doctors/:affiliationId/:action')
  @HttpCode(200)
  decideDoctor(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Param('affiliationId') affiliationId: string,
    @Param('action') action: string,
    @Req() req: AuthedRequest,
  ) {
    return this.institutions.decideDoctor(
      a,
      uuid(id),
      uuid(affiliationId),
      doctorAction(action),
      clientInfo(req),
    );
  }

  @Post(':id/change-requests')
  requestChange(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    // A union schema cannot be a DTO class, so it is validated with an explicit pipe.
    @Body(new ZodValidationPipe(institutionChangeRequestSchema))
    body: InstitutionChangeRequestInput,
    @Req() req: AuthedRequest,
  ) {
    return this.institutions.requestChange(a, uuid(id), body, clientInfo(req));
  }

  @Post(':id/change-requests/:requestId/withdraw')
  @HttpCode(200)
  withdraw(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Req() req: AuthedRequest,
  ) {
    return this.institutions.withdrawChange(a, uuid(id), uuid(requestId), clientInfo(req));
  }
}
