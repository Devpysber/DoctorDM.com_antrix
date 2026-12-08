import type { ApiHealth } from '@/lib/api';

export function ApiStatus({ health }: { health: ApiHealth }) {
  return health.status === 'ok' ? (
    <p className="text-sm text-emerald-700">API connected (v{health.version})</p>
  ) : (
    <p className="text-sm text-rose-700">
      API not reachable. Start it with <code>pnpm dev</code>.
    </p>
  );
}
