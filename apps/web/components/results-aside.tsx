import { Button } from '@doctordm/ui';
import { BadgeCheck, Scale, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

/** Side panel beside search results: how listings work, and the claim call to action. */
export function ResultsAside({
  audience = 'professional',
}: {
  audience?: 'professional' | 'institution';
}) {
  return (
    <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
      <div className="rounded-2xl border border-border bg-card p-5">
        <h2 className="text-base font-semibold">How listings work</h2>
        <ul className="mt-3 space-y-3 text-sm text-muted-foreground">
          <li className="flex gap-2.5">
            <Scale className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            Results are sorted alphabetically. Nobody can pay to rank higher.
          </li>
          <li className="flex gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />A verified label lists
            exactly what was checked and against which register.
          </li>
          <li className="flex gap-2.5">
            <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            No ratings or reviews. Profiles show facts, not opinions.
          </li>
        </ul>
        <Link
          href="/verification-policy/"
          className="mt-4 inline-block text-sm font-semibold text-primary hover:underline"
        >
          Read the verification policy
        </Link>
      </div>
      <div className="relative overflow-hidden rounded-2xl bg-secondary p-5 text-secondary-foreground">
        <div
          aria-hidden="true"
          className="absolute -bottom-10 -right-10 h-32 w-32 rounded-full bg-primary/50 blur-2xl"
        />
        <h2 className="relative text-base font-semibold text-secondary-foreground">
          {audience === 'professional' ? 'Are you listed here?' : 'Run a clinic or hospital?'}
        </h2>
        <p className="relative mt-2 text-sm text-secondary-foreground/80">
          {audience === 'professional'
            ? 'Claim your profile to keep your qualifications and practice details accurate.'
            : 'Claim your listing to manage locations, departments and facilities.'}
        </p>
        <Button variant="accent" size="sm" className="relative mt-4" asChild>
          <Link href={audience === 'professional' ? '/claim-profile/' : '/institutions/'}>
            {audience === 'professional' ? 'Claim your profile' : 'Explore institution tools'}
          </Link>
        </Button>
      </div>
    </aside>
  );
}
