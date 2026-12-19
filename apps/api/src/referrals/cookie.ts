import { REFERRAL_COOKIE } from '@doctordm/shared';
import type { AuthedRequest } from '../auth/auth.types';

/** Reads "CODE:channel" from the attribution cookie set when an invite link was opened. */
export function readReferralCookie(req: AuthedRequest): { code?: string; channel?: string } {
  const raw = (req.cookies as Record<string, string> | undefined)?.[REFERRAL_COOKIE];
  if (!raw || raw.length > 40) return {};
  const [code, channel] = raw.split(':');
  return { code, channel };
}
