import { Card, cn } from '@doctordm/ui';
import { STAGE_LABEL, STAGE_STYLE } from '@/lib/sales';

export function StagePill({ stage }: { stage: string }) {
  return (
    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', STAGE_STYLE[stage])}>
      {STAGE_LABEL[stage] ?? stage}
    </span>
  );
}

export function Tile({
  label,
  value,
  warn,
  hint,
}: {
  label: string;
  value: number | string | undefined;
  warn?: boolean;
  hint?: string;
}) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={cn('mt-1 text-2xl font-bold tabular-nums', warn && 'text-amber-700')}>
        {value === undefined
          ? '–'
          : typeof value === 'number'
            ? value.toLocaleString('en-IN')
            : value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}
