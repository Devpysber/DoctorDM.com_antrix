import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = {
  title: 'Verification Policy',
  alternates: { canonical: '/verification-policy/' },
};

export default function VerificationPolicyPage() {
  return (
    <InfoPage
      title="Verification Policy"
      intro="What our verification labels mean, and what they do not mean."
    >
      <p>
        Each label on DoctorDM describes a specific check that was carried out. A label always
        states <strong>what was checked</strong>, <strong>against which source</strong> and{' '}
        <strong>when</strong>.
      </p>
      <h2>Labels</h2>
      <ul>
        <li>
          <strong>Registration Verified</strong>: the registration number, name and council were
          confirmed against the official register.
        </li>
        <li>
          <strong>Partially Verified</strong>: some information was confirmed; the profile lists
          which.
        </li>
        <li>
          <strong>Claim Under Review</strong>: someone has claimed this profile and our team is
          reviewing the evidence.
        </li>
        <li>
          <strong>Information Submitted</strong>: details were provided but not yet checked.
        </li>
        <li>
          <strong>Profile Unclaimed</strong>: the profile has not been claimed by the professional.
        </li>
        <li>
          <strong>Verification Expired</strong>: the last check is older than our re-verification
          period.
        </li>
      </ul>
      <h2>Where unclaimed listings come from</h2>
      <p>
        Most clinic and hospital listings start from public online business listings: name, address,
        phone and website. Until the owner claims the listing, DoctorDM has not checked these
        details, and the listing says so. The name is shown as the business uses it: words such as
        &ldquo;best&rdquo; in a name are the business&rsquo;s own and are not DoctorDM&rsquo;s view.
      </p>
      <h2>What verification is not</h2>
      <p>
        Verification is not an endorsement of clinical competence, medical outcomes or treatment
        quality.
      </p>
    </InfoPage>
  );
}
