import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = { title: 'Claim Your Profile' };

export default function ClaimYourProfilePage() {
  return (
    <InfoPage
      title="Claim Your Profile"
      intro="Take ownership of your DoctorDM profile and keep it accurate."
      comingSoon="Online claiming opens in the next release. You will be able to find your profile, verify your email and mobile, and submit your registration certificate for review."
    >
      <h2>How claiming works</h2>
      <ul>
        <li>Find your existing profile, or tell us yours is missing.</li>
        <li>Create an account and verify your email and mobile number.</li>
        <li>Upload your registration certificate and a photo ID. Documents stay private.</li>
        <li>Our verification team checks your details against the official register.</li>
        <li>Once approved, you can manage your profile, practice locations and hours.</li>
      </ul>
      <p>
        Every claim receives a reference number such as DDM-CLM-2026-000123 so you can follow its
        progress.
      </p>
    </InfoPage>
  );
}
