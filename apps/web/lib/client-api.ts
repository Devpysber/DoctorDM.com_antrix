'use client';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Browser calls to the API go through the same-origin /api/v1 rewrite. */
export async function api<T = unknown>(
  path: string,
  init: RequestInit & { json?: unknown } = {},
): Promise<T> {
  const { json, headers, ...rest } = init;
  // Site URLs end in "/" (trailingSlash), so add it here and avoid a redirect hop.
  const [p, qs] = path.split('?');
  const url = `/api/v1${p!.endsWith('/') ? p : `${p}/`}${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...rest,
    headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  const text = await res.text();
  const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof body.message === 'string' ? body.message : 'Something went wrong.',
      body.details,
    );
  }
  return body as T;
}

export type Me = {
  id: string;
  email: string;
  fullName: string | null;
  emailVerified: boolean;
  roles: string[];
  permissions: string[];
};

export async function getMe(): Promise<Me | null> {
  try {
    return await api<Me>('/auth/me');
  } catch {
    return null;
  }
}

/** Turn a Zod error from the API into field messages. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.details) return {};
  const issues =
    (error.details as { issues?: { path: (string | number)[]; message: string }[] }).issues ?? [];
  return Object.fromEntries(issues.map((i) => [String(i.path[0]), i.message]));
}
