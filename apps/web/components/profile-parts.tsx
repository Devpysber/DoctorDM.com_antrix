import { Button, Card } from '@doctordm/ui';
import { Flag, Info } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { VERIFICATION_DISCLAIMER } from '@doctordm/shared';

export function ProfileSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        {icon}
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </Card>
  );
}

export function Disclaimer() {
  return (
    <p className="flex gap-2 text-xs text-muted-foreground">
      <Info className="mt-px h-3.5 w-3.5 shrink-0" />
      {VERIFICATION_DISCLAIMER}
    </p>
  );
}

export function ReportIncorrect({
  subject,
  kind,
  slug,
}: {
  subject: string;
  kind: 'professional' | 'institution';
  slug: string;
}) {
  return (
    <Card className="p-6">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Flag className="h-4 w-4 text-primary" /> Something not right?
      </h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Tell us if any information about {subject} is incorrect or out of date. Every report is
        reviewed. If this is your listing, you can also ask for it to be removed.
      </p>
      <Button variant="outline" className="mt-4 w-full" asChild>
        <Link href={`/report/?${kind}=${slug}`} rel="nofollow">
          Report Incorrect Information
        </Link>
      </Button>
    </Card>
  );
}
