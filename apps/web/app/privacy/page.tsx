import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = { title: 'Privacy' };

export default function PrivacyPage() {
  return (
    <InfoPage
      title="Privacy"
      intro="How DoctorDM handles personal data."
      comingSoon="The full privacy notice will be published before launch, in line with the Digital Personal Data Protection Act, 2023."
    />
  );
}
