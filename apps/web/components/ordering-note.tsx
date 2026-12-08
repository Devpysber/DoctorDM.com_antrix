import { Info } from 'lucide-react';

/** PRD 9.4: "Provide an explanation of search ordering." */
export function OrderingNote() {
  return (
    <p className="flex items-start gap-2 text-xs text-muted-foreground">
      <Info className="mt-px h-3.5 w-3.5 shrink-0" />
      Results are sorted alphabetically by name. Ordering is never affected by payment or
      subscription.
    </p>
  );
}
