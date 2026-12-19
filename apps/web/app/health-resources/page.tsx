import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = {
  title: 'Healthcare Resources',
  alternates: { canonical: '/health-resources/' },
};

export default function HealthcareResourcesPage() {
  return (
    <InfoPage
      title="Healthcare Resources"
      intro="Educational articles reviewed by qualified medical reviewers."
      comingSoon="Our first medically reviewed articles are being prepared."
    />
  );
}
