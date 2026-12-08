import { Body, Controller, Get, HttpCode, Post, Put, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { indexNowSubmitSchema, seoSettingsSchema } from '@doctordm/validation';
import { createZodDto } from 'nestjs-zod';
import type { AuthContext } from '../auth/auth.types';
import { CurrentAuth, RequirePermissions, SessionGuard } from '../auth/guards';
import { SeoService } from './seo.service';

class SeoSettingsDto extends createZodDto(seoSettingsSchema) {}
class IndexNowSubmitDto extends createZodDto(indexNowSubmitSchema) {}

/** Search integrations (PRD 21, 22). Staff with settings.manage only. */
@ApiTags('admin')
@Controller('admin/seo')
@UseGuards(SessionGuard)
@RequirePermissions('settings.manage')
export class SeoAdminController {
  constructor(private readonly seo: SeoService) {}

  @Get('settings')
  get() {
    return this.seo.getSettings();
  }

  @Put('settings')
  save(@CurrentAuth() a: AuthContext, @Body() body: SeoSettingsDto) {
    return this.seo.saveSettings(a, body);
  }

  @Post('indexnow')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  submit(@CurrentAuth() a: AuthContext, @Body() body: IndexNowSubmitDto) {
    return this.seo.submitNow(a, body.urls);
  }
}
