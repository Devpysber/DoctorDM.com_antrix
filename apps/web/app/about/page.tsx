import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = {
  title: 'About DoctorDM',
  alternates: { canonical: '/about/' },
};

export default function AboutDoctordmPage() {
  return (
    <InfoPage
      title="About DoctorDM"
      intro="A trusted digital infrastructure for healthcare discovery and professional information."
    >
      <p>
        DoctorDM helps people find accurate information about healthcare professionals, clinics and
        hospitals, and helps those professionals and institutions keep their information correct.
      </p>
      <h2>Our principles</h2>
      <ul>
        <li>Trust before traffic.</li>
        <li>Verified information before expansion.</li>
        <li>Simplicity before unnecessary features.</li>
        <li>Technology subscriptions, never referral commissions.</li>
        <li>Built to scale from the beginning.</li>
      </ul>
      <p>DoctorDM is a Psyber Technologies product.</p>
    </InfoPage>
  );
}
