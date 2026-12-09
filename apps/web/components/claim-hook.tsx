import { Users } from 'lucide-react';

/** "5 patients asked about you": shown on unclaimed listings and their claim pages. */
export function LeadsWaiting({ count, className }: { count: number; className?: string }) {
  if (count < 1) return null;
  return (
    <p
      className={`flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ${className ?? ''}`}
    >
      <Users className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>
        {count} patient{count === 1 ? '' : 's'} asked for a callback here. Claim this profile to see{' '}
        {count === 1 ? 'their request' : 'their requests'}.
      </span>
    </p>
  );
}
