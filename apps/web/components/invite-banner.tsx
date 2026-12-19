import { Button, Card } from '@doctordm/ui';
import { Gift } from 'lucide-react';
import Link from 'next/link';

/** Points members to their invite page (/account/invite/). */
export function InviteBanner({ peer }: { peer: boolean }) {
  return (
    <Card className="flex flex-wrap items-center gap-4 border-primary/30 bg-primary/5 p-5">
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Gift className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {peer
            ? 'Invite colleagues, earn free Pro months'
            : 'Invite friends, earn points and badges'}
        </p>
        <p className="text-sm text-muted-foreground">
          {peer
            ? 'Share DoctorDM with doctors, clinics and hospitals on WhatsApp in one tap.'
            : 'Share DoctorDM with friends and family on WhatsApp in one tap.'}
        </p>
      </div>
      <Button asChild>
        <Link href="/account/invite/">Invite & earn</Link>
      </Button>
    </Card>
  );
}
