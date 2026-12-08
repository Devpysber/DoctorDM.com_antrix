import type { Request } from 'express';

export type AuthContext = {
  userId: string;
  email: string;
  fullName: string | null;
  emailVerified: boolean;
  roles: string[];
  permissions: Set<string>;
  sessionId: string;
};

export type AuthedRequest = Request & { auth?: AuthContext };

export const SESSION_COOKIE = 'ddm_session';
