import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { DEFAULT_REFERRAL_SETTINGS, REFERRAL_COOKIE, REFERRAL_COOKIE_DAYS } from '@doctordm/shared';
import {
  referralClickSchema,
  referralDecisionSchema,
  referralListQuerySchema,
  referralPrefsSchema,
  referralRewardDecisionSchema,
  referralSettingsSchema,
  referralShareSchema,
  rewardListQuerySchema,
} from '@doctordm/validation';
import type { Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { AuthService } from '../auth/auth.service';
import { type AuthContext, type AuthedRequest, SESSION_COOKIE } from '../auth/auth.types';
import { assertSameOrigin, CurrentAuth, RequirePermissions, SessionGuard } from '../auth/guards';
import { loadEnv } from '../common/config/env';
import { isBot } from '../sales/traffic';
import { readReferralCookie } from './cookie';
import { ReferralsService } from './referrals.service';

class ClickDto extends createZodDto(referralClickSchema) {}
class ShareDto extends createZodDto(referralShareSchema) {}
class PrefsDto extends createZodDto(referralPrefsSchema) {}
class SettingsDto extends createZodDto(referralSettingsSchema) {}
class DecisionDto extends createZodDto(referralDecisionSchema) {}
class RewardDecisionDto extends createZodDto(referralRewardDecisionSchema) {}
class ListQueryDto extends createZodDto(referralListQuerySchema) {}
class RewardQueryDto extends createZodDto(rewardListQuerySchema) {}

/** Invite links (public) and the signed-in member's own invite page. */
@ApiTags('referrals')
@Controller('referrals')
export class ReferralsController {
  constructor(
    private readonly referrals: ReferralsService,
    private readonly auth: AuthService,
  ) {}

  /**
   * An invite link was opened (/r/CODE/). Counts the visit and keeps the code in an httpOnly
   * cookie for 30 days, so a sign-up in that time is credited to the referrer.
   */
  @Post('click')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async click(
    @Body() body: ClickDto,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    assertSameOrigin(req);
    // Link-preview fetchers are not visits; the cookie is still set (bots never sign up).
    const code = await this.referrals.recordClick(body, !isBot(req.headers['user-agent']));
    // Someone who already has an account cannot be referred; do not overwrite an earlier invite.
    const signedIn = await this.auth.resolve(
      (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE],
    );
    if (code && !signedIn && !readReferralCookie(req).code) {
      res.cookie(REFERRAL_COOKIE, `${code}:${body.channel}`, {
        httpOnly: true,
        sameSite: 'lax',
        secure: loadEnv().NODE_ENV === 'production',
        path: '/',
        maxAge: REFERRAL_COOKIE_DAYS * 86_400_000,
      });
    }
    return { ok: true, valid: Boolean(code) };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentAuth() a: AuthContext) {
    return this.referrals.summary(a);
  }

  @Post('share')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  share(@CurrentAuth() a: AuthContext, @Body() body: ShareDto) {
    return this.referrals.recordShare(a, body);
  }

  @Put('me/preferences')
  @UseGuards(SessionGuard)
  prefs(@CurrentAuth() a: AuthContext, @Body() body: PrefsDto) {
    return this.referrals.setPrefs(a.userId, body.leaderboardOptOut);
  }

  /** Signed-in members only: names are shortened ("Dr. Anil S.") and opt-outs are left out. */
  @Get('leaderboard')
  @UseGuards(SessionGuard)
  leaderboard(@CurrentAuth() a: AuthContext, @Query('group') group?: string) {
    return this.referrals.leaderboard(group === 'members' ? 'members' : 'peers', a.userId);
  }
}

/** Staff "Referrals" pages. */
@ApiTags('admin')
@Controller('admin/referrals')
@UseGuards(SessionGuard)
@RequirePermissions('referrals.manage')
export class ReferralsAdminController {
  constructor(private readonly referrals: ReferralsService) {}

  @Get()
  list(@Query() q: ListQueryDto) {
    return this.referrals.adminList(referralListQuerySchema.parse(q));
  }

  @Get('stats')
  stats() {
    return this.referrals.stats();
  }

  @Post(':id/decision')
  @HttpCode(200)
  decide(
    @CurrentAuth() a: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DecisionDto,
  ) {
    return this.referrals.decide(a, id, body);
  }

  @Get('rewards')
  rewards(@Query() q: RewardQueryDto) {
    return this.referrals.rewardList(rewardListQuerySchema.parse(q));
  }

  @Post('rewards/:id/decision')
  @HttpCode(200)
  decideReward(
    @CurrentAuth() a: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RewardDecisionDto,
  ) {
    return this.referrals.decideReward(a, id, body);
  }

  @Get('settings')
  async getSettings() {
    return { settings: await this.referrals.settings(), defaults: DEFAULT_REFERRAL_SETTINGS };
  }

  @Put('settings')
  saveSettings(@CurrentAuth() a: AuthContext, @Body() body: SettingsDto) {
    return this.referrals.saveSettings(a, body);
  }
}
