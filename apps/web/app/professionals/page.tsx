import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = { title: 'For Professionals' };

export default function ForProfessionalsPage() {
  return (
    <InfoPage
      title="For Professionals"
      intro="Keep your professional information accurate and easy to find."
    >
      <p>
        DoctorDM gives registered healthcare professionals a free, factual profile: qualifications,
        registration, specialties, practice locations and consultation hours.
      </p>
      <h2>What you get</h2>
      <ul>
        <li>A verified profile that shows exactly what was checked.</li>
        <li>One place to update your practice locations and hours.</li>
        <li>Software tools from Psyber Technologies for running your practice (optional, paid).</li>
      </ul>
      <p>
        <strong>What we never do:</strong> sell search rankings, boost paying profiles, or charge
        commissions on patient referrals.
      </p>
    </InfoPage>
  );
}
