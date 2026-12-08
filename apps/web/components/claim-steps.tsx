import { cn } from '@doctordm/ui';
import { Check } from 'lucide-react';

export const CLAIM_STEPS = [
  'Find your profile',
  'Your details',
  'Verify contact',
  'Upload documents',
  'Review',
] as const;

export function ClaimSteps({ current }: { current: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-3 text-sm">
      {CLAIM_STEPS.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={step} className="flex items-center gap-2">
            <span
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded-full border text-xs font-semibold',
                done && 'border-primary bg-primary text-primary-foreground',
                active && 'border-primary bg-primary-soft text-primary',
                !done && !active && 'border-border bg-card text-muted-foreground',
              )}
            >
              {done ? <Check className="h-4 w-4" /> : i + 1}
            </span>
            <span
              className={cn('font-medium', active ? 'text-secondary' : 'text-muted-foreground')}
            >
              {step}
            </span>
            {i < CLAIM_STEPS.length - 1 && (
              <span aria-hidden="true" className="mx-1 hidden h-px w-6 bg-border sm:block" />
            )}
          </li>
        );
      })}
    </ol>
  );
}
