import { cn } from '@doctordm/ui';
import { CHANGE_STATUS_TEXT } from '@/lib/profile-changes';

export function ChangeStatus({ status }: { status: string }) {
  const s = CHANGE_STATUS_TEXT[status] ?? { label: status, tone: 'bg-slate-100 text-slate-700' };
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold', s.tone)}>
      {s.label}
    </span>
  );
}
