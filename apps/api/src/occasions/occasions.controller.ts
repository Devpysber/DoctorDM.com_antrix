import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  occasionDatesSchema,
  occasionOptionsSchema,
  occasionTextSchema,
  occasionTrackSchema,
} from '@doctordm/validation';
import { createZodDto } from 'nestjs-zod';
import type { AuthContext, AuthedRequest } from '../auth/auth.types';
import { assertSameOrigin, CurrentAuth, RequirePermissions, SessionGuard } from '../auth/guards';
import { isBot } from '../sales/traffic';
import { OccasionsService } from './occasions.service';

class OccasionOptionsDto extends createZodDto(occasionOptionsSchema) {}
class OccasionTextDto extends createZodDto(occasionTextSchema) {}
class OccasionDatesDto extends createZodDto(occasionDatesSchema) {}
class OccasionTrackDto extends createZodDto(occasionTrackSchema) {}

/** Admin "Occasion theme" page. Staff with settings.manage only. */
@ApiTags('admin')
@Controller('admin/occasions')
@UseGuards(SessionGuard)
@RequirePermissions('settings.manage')
export class OccasionsAdminController {
  constructor(private readonly occasions: OccasionsService) {}

  @Get()
  overview() {
    return this.occasions.overview();
  }

  @Put('options')
  options(@CurrentAuth() a: AuthContext, @Body() body: OccasionOptionsDto) {
    return this.occasions.saveOptions(a, body);
  }

  @Put(':key/text')
  text(@CurrentAuth() a: AuthContext, @Param('key') key: string, @Body() body: OccasionTextDto) {
    return this.occasions.saveText(a, key, body);
  }

  @Post(':key/apply')
  @HttpCode(200)
  apply(@CurrentAuth() a: AuthContext, @Param('key') key: string) {
    return this.occasions.apply(a, key);
  }

  @Post('normal')
  @HttpCode(200)
  normal(@CurrentAuth() a: AuthContext) {
    return this.occasions.backToNormal(a);
  }

  @Post(':key/schedule')
  @HttpCode(200)
  schedule(
    @CurrentAuth() a: AuthContext,
    @Param('key') key: string,
    @Body() body: OccasionDatesDto,
  ) {
    return this.occasions.addSchedule(a, key, body);
  }

  @Put('schedule/:id')
  changeDates(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body() body: OccasionDatesDto,
  ) {
    return this.occasions.changeDates(a, id, body);
  }

  @Delete('schedule/:id')
  remove(@CurrentAuth() a: AuthContext, @Param('id') id: string) {
    return this.occasions.removeSchedule(a, id);
  }

  /** Preview: the theme for the signed-in staff member only (visitors never get it). */
  @Get('preview/:key')
  preview(@Param('key') key: string) {
    return this.occasions.preview(key);
  }
}

/** Public, cookieless counts: pages shown with the theme, taps and leads after a tap. */
@ApiTags('public')
@Controller('occasions')
export class OccasionsPublicController {
  constructor(private readonly occasions: OccasionsService) {}

  @Post('track')
  @HttpCode(204)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async track(@Body() body: OccasionTrackDto, @Req() req: AuthedRequest) {
    assertSameOrigin(req);
    if (isBot(req.headers['user-agent'])) return;
    await this.occasions.track(body);
  }
}
