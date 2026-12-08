import { VERIFICATION_DISCLAIMER } from '@doctordm/shared';
import { Button, VerificationBadge } from '@doctordm/ui';
import { ApiStatus } from '@/components/api-status';
import { getApiHealth } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Milestone 0 placeholder. The real homepage is built in Milestone 1 (PRD Part 5). */
export default async function HomePage() {
  const health = await getApiHealth();
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">DoctorDM 2.0</h1>
      <p className="text-lg text-muted-foreground">
        Find Healthcare. Verify Information. Stay Connected.
      </p>
      <ApiStatus health={health} />
      <div className="flex items-center gap-3">
        <VerificationBadge label="REGISTRATION_VERIFIED" checked={['Sample registration']} />
        <span className="text-xs text-muted-foreground">Design-system preview</span>
      </div>
      <p className="text-xs text-muted-foreground">{VERIFICATION_DISCLAIMER}</p>
      <div>
        <Button variant="outline" disabled>
          Directory coming in Milestone 2
        </Button>
      </div>
    </main>
  );
}
