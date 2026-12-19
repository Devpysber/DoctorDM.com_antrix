import type { Metadata } from 'next';
import Link from 'next/link';
import { InfoPage } from '@/components/info-page';
import {
  CONTACT_EMAIL,
  GRIEVANCE_ADDRESS,
  GRIEVANCE_OFFICER,
  LEGAL_LAST_UPDATED,
  OPERATOR_NAME,
} from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Terms of Use',
  description:
    'The terms for using DoctorDM: an information directory of healthcare professionals, clinics and hospitals in India, not a medical or emergency service.',
  alternates: { canonical: '/terms/' },
};

const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

export default function TermsPage() {
  return (
    <InfoPage title="Terms of Use" intro="The rules for using DoctorDM. Please read them.">
      <p>Last updated: {LEGAL_LAST_UPDATED}</p>
      <p>
        DoctorDM (doctordm.com) is operated by {OPERATOR_NAME} (&ldquo;DoctorDM&rdquo;,
        &ldquo;we&rdquo;, &ldquo;us&rdquo;). By using the site you agree to these terms and to our{' '}
        <Link href="/privacy/">Privacy Notice</Link>. If you do not agree, please do not use the
        site.
      </p>

      <h2 id="what-doctordm-is">1. What DoctorDM is, and is not</h2>
      <p>
        DoctorDM is an information directory of healthcare professionals, clinics and hospitals in
        India. It helps people find factual information such as qualifications, registrations,
        addresses and timings, and helps professionals and institutions keep that information
        correct.
      </p>
      <ul>
        <li>
          <strong>Not medical advice.</strong> Nothing on DoctorDM is medical advice, diagnosis or
          treatment. Always consult a qualified professional about your health.
        </li>
        <li>
          <strong>Not an emergency service.</strong> In an emergency call 112 or go to the nearest
          hospital.
        </li>
        <li>
          <strong>Not a healthcare provider or agent.</strong> DoctorDM does not provide
          consultations or treatment, and is not a party to any arrangement between you and a
          professional or institution. Appointments, fees, care and its outcome are between you and
          them.
        </li>
        <li>
          <strong>Verification is not an endorsement.</strong> A verification label states only what
          was checked, against which source and when (see our{' '}
          <Link href="/verification-policy/">Verification Policy</Link>). It does not rate clinical
          skill or quality of care.
        </li>
        <li>
          <strong>Neutral search.</strong> Listings are ordered by relevance, distance, exact match
          or name. We do not sell rankings, sponsored placement or patient referrals.
        </li>
      </ul>

      <h2 id="information">2. Information on listings</h2>
      <p>
        Listing information comes from public sources, official registers and the professionals and
        institutions themselves. We work to keep it accurate but cannot guarantee that every detail
        is complete or current: timings, fees, doctors and services change. Please confirm important
        details with the professional or institution before you visit. Ratings or reviews shown from
        third parties (such as Google) are their content, shown as they provide it.
      </p>
      <p>
        If something is wrong, tell us at {mail} with the link to the page and we will review it.
      </p>

      <h2 id="accounts">3. Accounts</h2>
      <ul>
        <li>You must be at least 18 and give accurate information.</li>
        <li>
          Keep your password secret. You are responsible for what happens under your account; tell
          us at once if you think it has been misused.
        </li>
        <li>
          Some features, such as seeing a listing&rsquo;s phone number, need you to be signed in.
        </li>
        <li>
          We may suspend or close an account that breaks these terms, gives false information or
          puts others at risk.
        </li>
      </ul>

      <h2 id="claims">4. Claiming or creating a listing</h2>
      <p>
        If you are a healthcare professional, or are authorised to act for a clinic or hospital, you
        can claim an existing listing or apply for a new one. You confirm that:
      </p>
      <ul>
        <li>you are the professional, or are authorised by the institution, you claim to be;</li>
        <li>
          the documents and details you submit are genuine, current and yours to share, and you will
          keep your listing accurate;
        </li>
        <li>
          you hold a valid registration where the law requires one, and will tell us if it lapses,
          is suspended or is cancelled.
        </li>
      </ul>
      <p>
        Access to manage a listing is given only after our team approves the claim. We may refuse,
        pause or withdraw access, or mark or remove a listing, if information cannot be verified or
        turns out to be false. Submitting false documents may also be an offence under Indian law.
        You give us permission to publish the professional information you provide on DoctorDM and
        in search results.
      </p>
      <p>
        Listings must contain factual information only. They must not include misleading claims,
        guarantees of cure, comparisons with other practitioners or anything else that breaks the
        rules of your professional council or Indian advertising law.
      </p>

      <h2 id="contact-requests">5. Callback requests, enquiries and WhatsApp</h2>
      <p>
        When you send a callback request, an enquiry or a WhatsApp contact through DoctorDM, you
        agree that DoctorDM and the listing you contacted may call, message or email you about it.
        Do not include medical reports or details of your condition. Listings that receive these
        requests must use them only to answer that request, must not share or sell them, and must
        follow Indian data protection law.
      </p>

      <h2 id="paid-plans">6. Paid plans</h2>
      <p>
        Professionals and institutions may choose optional paid plans for extra profile tools, such
        as an enquiry form. Prices and terms are shown or agreed before you pay. A paid plan never
        changes a listing&rsquo;s position in search or its verification status.
      </p>

      <h2 id="acceptable-use">7. Acceptable use</h2>
      <p>You must not:</p>
      <ul>
        <li>copy, scrape or bulk-download listings, contact details or other data;</li>
        <li>
          use contact details from DoctorDM for unsolicited marketing, spam or anything unlawful;
        </li>
        <li>pretend to be someone else, or submit false requests, claims or reviews;</li>
        <li>
          try to break, overload or get around the security of the site, or access areas you are not
          allowed into;
        </li>
        <li>
          upload anything unlawful, harmful, defamatory or that infringes others&rsquo; rights.
        </li>
      </ul>

      <h2 id="ip">8. Our content</h2>
      <p>
        The DoctorDM name, logo, design and the way the directory is compiled belong to us. You may
        view and share links to pages for personal, non-commercial use. Search engines may index
        public pages as allowed by our robots.txt.
      </p>

      <h2 id="liability">9. Limits on our responsibility</h2>
      <p>
        DoctorDM is provided &ldquo;as is&rdquo;. To the extent the law allows, we are not
        responsible for decisions you make based on information on the site, for the services, fees
        or conduct of any professional or institution listed, or for losses caused by the site being
        unavailable. Nothing in these terms limits rights you have under Indian consumer protection
        law that cannot be limited.
      </p>

      <h2 id="intermediary">10. Reporting content and grievances</h2>
      <p>
        If you find content on DoctorDM that is false, unlawful or infringes your rights, or you
        have a complaint about the site, write to our Grievance Officer, {GRIEVANCE_OFFICER}, at{' '}
        {mail}
        (post: {GRIEVANCE_ADDRESS}) with the page link and the reason. We acknowledge complaints
        within 24 hours and aim to resolve them within 15 days, as the Information Technology
        (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 require.
      </p>

      <h2 id="changes">11. Changes and governing law</h2>
      <p>
        We may update these terms; the date at the top shows the latest version, and continuing to
        use DoctorDM means you accept it. These terms are governed by the laws of India, and the
        courts of India have jurisdiction over any dispute.
      </p>
      <p>
        Questions? Visit the <Link href="/contact/">contact page</Link> or write to {mail}.
      </p>
    </InfoPage>
  );
}
