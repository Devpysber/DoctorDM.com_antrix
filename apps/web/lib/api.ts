/** Server-side base URL for the DoctorDM API. */
export const API_BASE_URL = process.env.API_BASE_URL ?? 'http://localhost:4000/api/v1';

export type ApiHealth = { status: 'ok'; version: string } | { status: 'unreachable' };

export async function getApiHealth(fetchImpl: typeof fetch = fetch): Promise<ApiHealth> {
  try {
    const res = await fetchImpl(`${API_BASE_URL}/health`, { cache: 'no-store' });
    if (!res.ok) return { status: 'unreachable' };
    const body = (await res.json()) as { status?: string; version?: string };
    return body.status === 'ok'
      ? { status: 'ok', version: body.version ?? 'unknown' }
      : { status: 'unreachable' };
  } catch {
    return { status: 'unreachable' };
  }
}
