import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = {
  title: 'Institution Registration',
  alternates: { canonical: '/institution-registration/' },
};

export default function InstitutionRegistrationPage() {
  return (
    <InfoPage
      title="Institution Registration"
      intro="List a clinic, hospital or centre on DoctorDM."
      comingSoon="Online registration for institutions opens in an upcoming release."
    />
  );
}
