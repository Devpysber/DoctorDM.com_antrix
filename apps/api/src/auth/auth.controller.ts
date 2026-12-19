import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  changePasswordSchema,
  emailChangeSchema,
  loginSchema,
  oneTimeCodeSchema,
  registerSchema,
} from '@doctordm/validation';
import type { Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { loadEnv } from '../common/config/env';
import { readReferralCookie } from '../referrals/cookie';
import { REFERRAL_COOKIE } from '@doctordm/shared';
import { AuthService } from './auth.service';
import { type AuthContext, type AuthedRequest, SESSION_COOKIE } from './auth.types';
import { assertSameOrigin, clientInfo, CurrentAuth, SessionGuard } from './guards';

class RegisterDto extends createZodDto(registerSchema) {}
class LoginDto extends createZodDto(loginSchema) {}
class CodeDto extends createZodDto(oneTimeCodeSchema) {}
class ChangePasswordDto extends createZodDto(changePasswordSchema) {}
class EmailChangeDto extends createZodDto(emailChangeSchema) {}

function setSessionCookie(res: Response, token: string, expires: Date) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: loadEnv().NODE_ENV === 'production',
    path: '/',
    expires,
  });
}

const me = (a: AuthContext) => ({
  id: a.userId,
  email: a.email,
  fullName: a.fullName,
  emailVerified: a.emailVerified,
  roles: a.roles,
  permissions: [...a.permissions].sort(),
});

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(
    @Body() body: RegisterDto,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    assertSameOrigin(req);
    const s = await this.auth.register(body, clientInfo(req), readReferralCookie(req));
    setSessionCookie(res, s.token, s.expiresAt);
    res.clearCookie(REFERRAL_COOKIE, { path: '/' });
    return { ok: true, emailVerificationSent: true };
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(
    @Body() body: LoginDto,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    assertSameOrigin(req);
    const s = await this.auth.login(body, clientInfo(req));
    setSessionCookie(res, s.token, s.expiresAt);
    return { ok: true };
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  async logout(@CurrentAuth() a: AuthContext, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(a.sessionId);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  }

  @Get('me')
  @UseGuards(SessionGuard)
  me(@CurrentAuth() a: AuthContext) {
    return me(a);
  }

  @Post('password')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async changePassword(@CurrentAuth() a: AuthContext, @Body() body: ChangePasswordDto) {
    await this.auth.changePassword(a, body);
    return { ok: true };
  }

  @Post('email/verify')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async verifyEmail(@CurrentAuth() a: AuthContext, @Body() body: CodeDto) {
    await this.auth.verifyEmail(a.userId, body.code);
    return { ok: true };
  }

  @Post('email/resend')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async resend(@CurrentAuth() a: AuthContext) {
    await this.auth.sendEmailCode(a.userId, a.email);
    return { ok: true };
  }

  /** Sends a code to the new address. Needs the current password. */
  @Post('email/change')
  @HttpCode(202)
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async changeEmail(
    @CurrentAuth() a: AuthContext,
    @Body() body: EmailChangeDto,
    @Req() req: AuthedRequest,
  ) {
    assertSameOrigin(req);
    await this.auth.requestEmailChange(a.userId, body);
    return { ok: true, codeSentTo: body.newEmail };
  }

  /** Switches the login email once the code sent to the new address is entered. */
  @Post('email/change/confirm')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async confirmEmailChange(
    @CurrentAuth() a: AuthContext,
    @Body() body: CodeDto,
    @Req() req: AuthedRequest,
  ) {
    assertSameOrigin(req);
    return this.auth.confirmEmailChange(a.userId, a.sessionId, body.code, clientInfo(req));
  }
}
