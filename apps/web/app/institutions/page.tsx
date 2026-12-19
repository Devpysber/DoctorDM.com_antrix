import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = {
  title: 'For Institutions',
  alternates: { canonical: '/institutions/' },
};

export default function ForInstitutionsPage() {
  return (
    <InfoPage
      title="For Institutions"
      intro="Manage every location, department and facility from one account."
    >
      <p>Clinics, hospitals and diagnostic centres can claim their listing and manage:</p>
      <ul>
        <li>Multiple branches with their own address, hours and contacts.</li>
        <li>Departments and facilities, per branch or for the whole institution.</li>
        <li>Affiliated professionals, confirmed by both sides.</li>
        <li>Team access with owner, admin and editor roles.</li>
      </ul>
    </InfoPage>
  );
}
