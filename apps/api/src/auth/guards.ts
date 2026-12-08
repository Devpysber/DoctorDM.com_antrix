import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { loadEnv } from '../common/config/env';
import { AuthService } from './auth.service';
import { type AuthContext, type AuthedRequest, SESSION_COOKIE } from './auth.types';

const PERMISSIONS_KEY = 'ddm:permissions';
/** Staff permissions the route requires (all of them). Enforced server-side by SessionGuard. */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/** Requires a valid session; checks @RequirePermissions; rejects cross-site writes. */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly auth: AuthService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    assertSameOrigin(req);
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    const auth = await this.auth.resolve(token);
    if (!auth) throw new UnauthorizedException('Please log in.');
    req.auth = auth;
    const required = this.reflector.getAllAndOverride<string[] | undefined>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (required?.some((p) => !auth.permissions.has(p))) {
      throw new ForbiddenException('You do not have permission to do this.');
    }
    return true;
  }
}

/** CSRF defence in depth (with SameSite=Lax cookies): a write must not come from another site. */
export function assertSameOrigin(req: AuthedRequest) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return;
  const origin = req.headers.origin;
  if (origin && origin !== loadEnv().WEB_ORIGIN)
    throw new ForbiddenException('Cross-site request blocked.');
}

export const CurrentAuth = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): AuthContext => {
    const auth = ctx.switchToHttp().getRequest<AuthedRequest>().auth;
    if (!auth) throw new UnauthorizedException('Please log in.');
    return auth;
  },
);

export const clientInfo = (req: AuthedRequest) => ({
  ip: req.ip,
  userAgent: req.headers['user-agent']?.slice(0, 300),
});
