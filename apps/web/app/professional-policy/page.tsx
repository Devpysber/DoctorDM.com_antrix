import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = {
  title: 'Professional Policy',
  alternates: { canonical: '/professional-policy/' },
};

export default function ProfessionalPolicyPage() {
  return (
    <InfoPage
      title="Professional Policy"
      intro="Rules for professional profiles on DoctorDM."
      comingSoon="The full professional policy is being reviewed by our compliance advisers."
    >
      <p>
        Profiles contain factual information only. DoctorDM does not offer paid rankings, sponsored
        placement or patient referral commissions.
      </p>
    </InfoPage>
  );
}
