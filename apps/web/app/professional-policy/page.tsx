import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoPage } from '@/components/info-page';
import { CONTACT_EMAIL, LEGAL_LAST_UPDATED } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Professional Policy',
  description:
    'Rules for doctor, clinic and hospital profiles on DoctorDM: factual information only, verified claims, no paid rankings and no patient referral commissions.',
  alternates: { canonical: '/professional-policy/' },
};

export default function ProfessionalPolicyPage() {
  return (
    <InfoPage
      title="Professional Policy"
      intro="Rules for professional and institution profiles on DoctorDM."
    >
      <p>Last updated: {LEGAL_LAST_UPDATED}</p>
      <p>
        This policy applies to every healthcare professional, clinic and hospital listed on
        DoctorDM, and to anyone who manages a listing. It sits alongside our{' '}
        <Link href="/terms/">Terms of Use</Link> and{' '}
        <Link href="/verification-policy/">Verification Policy</Link>.
      </p>

      <h2>1. Profiles are factual</h2>
      <ul>
        <li>
          A profile may show qualifications, registrations, specialties, practice locations,
          timings, languages, services, facilities and contact details.
        </li>
        <li>
          It must not contain claims of cure or guaranteed results, comparisons with other
          practitioners, patient testimonials presented as medical evidence, or anything else your
          professional council or Indian advertising law does not allow.
        </li>
        <li>
          It must not use words such as &ldquo;best&rdquo; or &ldquo;No. 1&rdquo;, offer discounts
          or free treatment, or mention determining or selecting the sex of a baby. The dashboard
          refuses obvious cases, and we may remove others. The National Medical Commission&rsquo;s
          Guidelines on Ethical Advertising and Public Communication (October 2026) apply to doctors
          and hospitals wherever they publish.
        </li>
        <li>Photos must be of you or your premises and must not show patients.</li>
      </ul>

      <h2>2. Claiming and verification</h2>
      <ul>
        <li>
          Only the professional, or a person authorised by the institution, may claim a listing.
          Access is granted only after our team approves the claim.
        </li>
        <li>
          We check registrations against the official council register and the documents you upload.
          Labels say exactly what was checked and when; they are not an endorsement of clinical
          skill.
        </li>
        <li>
          Institution access never lets anyone edit a professional&rsquo;s own credentials. A
          doctor&rsquo;s link to a clinic is shown when both sides confirm it.
        </li>
        <li>
          If a registration lapses, is suspended or cannot be verified, we may change or remove the
          label, or hide the profile, until it is resolved.
        </li>
      </ul>

      <h2>3. Neutral search, no paid ranking</h2>
      <p>
        Search results are ordered by relevance, distance, exact match or name. DoctorDM does not
        offer paid rankings, sponsored placement, subscription-based boosts or patient referral
        commissions. Optional paid tools, such as an enquiry form, never change where a profile
        appears or its verification status, and are never charged per patient or per enquiry.
      </p>

      <h2>4. Patient contact</h2>
      <ul>
        <li>
          Callback requests, enquiries and WhatsApp contacts sent through DoctorDM may be used only
          to answer that person&rsquo;s request.
        </li>
        <li>Do not add patients to marketing lists or share their details with anyone else.</li>
        <li>
          DoctorDM does not handle medical records. Ask patients to bring reports to the
          consultation, not to send them through DoctorDM.
        </li>
      </ul>

      <h2>5. Corrections and removal</h2>
      <p>
        You can correct your profile from your dashboard once your claim is approved, or by writing
        to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Factual registration information
        from official public registers stays listed, but we will correct it if it is wrong. Profiles
        that break this policy may be edited, hidden or removed, and the account suspended.
      </p>
    </InfoPage>
  );
}
