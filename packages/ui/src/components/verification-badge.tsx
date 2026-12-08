import { VERIFICATION_LABEL_TEXT, VerificationLabel } from '@doctordm/shared';
import { cn } from '../lib/utils';

const tone: Record<VerificationLabel, string> = {
  REGISTRATION_VERIFIED: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  PARTIALLY_VERIFIED: 'bg-sky-50 text-sky-800 ring-sky-600/20',
  CLAIM_UNDER_REVIEW: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  VERIFICATION_EXPIRED: 'bg-rose-50 text-rose-800 ring-rose-600/20',
  VERIFICATION_NOT_COMPLETED: 'bg-slate-50 text-slate-700 ring-slate-500/20',
  INFORMATION_SUBMITTED: 'bg-slate-50 text-slate-700 ring-slate-500/20',
  PROFILE_UNCLAIMED: 'bg-slate-50 text-slate-700 ring-slate-500/20',
};

/**
 * Public verification label. `checked` lists exactly what was verified, as
 * PRD 6.4 requires ("a verified indicator must specify which information was checked").
 */
export function VerificationBadge({
  label,
  checked = [],
  className,
}: {
  label: VerificationLabel;
  checked?: string[];
  className?: string;
}) {
  const title = checked.length > 0 ? `Checked: ${checked.join(', ')}` : undefined;
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        tone[label],
        className,
      )}
    >
      {VERIFICATION_LABEL_TEXT[label]}
      {checked.length > 0 && <span className="sr-only"> — checked: {checked.join(', ')}</span>}
    </span>
  );
}
