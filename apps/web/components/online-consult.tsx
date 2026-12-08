import { Card } from '@doctordm/ui';
import { ExternalLink, MessageSquare, Phone, Video } from 'lucide-react';

const MODES = {
  VIDEO: { label: 'Video', icon: Video },
  PHONE: { label: 'Phone', icon: Phone },
  CHAT: { label: 'Chat', icon: MessageSquare },
} as const;

/**
 * Online consultation as stated by the professional. Shown only once their registration has been
 * verified, because the Telemedicine Practice Guidelines allow only registered practitioners to
 * consult remotely. DoctorDM does not host, arrange or take payment for consultations.
 */
export function OnlineConsultCard({
  modes,
  bookingUrl,
  verificationLabel,
}: {
  modes: string[];
  bookingUrl: string | null;
  verificationLabel: string;
}) {
  const shown = modes.filter((m): m is keyof typeof MODES => m in MODES);
  if (shown.length === 0 || verificationLabel !== 'REGISTRATION_VERIFIED') return null;
  return (
    <Card className="p-6">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Video className="h-5 w-5 text-primary" /> Online consultation
      </h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {shown.map((m) => {
          const { label, icon: Icon } = MODES[m];
          return (
            <li
              key={m}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-sm font-medium text-primary"
            >
              <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
            </li>
          );
        })}
      </ul>
      {bookingUrl && (
        <a
          href={bookingUrl}
          target="_blank"
          rel="nofollow noopener noreferrer"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
        >
          Book on the doctor&apos;s own website <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      )}
      <p className="mt-4 border-t border-border pt-3 text-xs text-muted-foreground">
        Stated by the doctor. Consultations are arranged and paid for directly with the doctor, not
        through DoctorDM. Online consultations are not for emergencies: call 112 or go to the
        nearest hospital.
      </p>
    </Card>
  );
}
