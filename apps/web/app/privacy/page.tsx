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
  title: 'Privacy Notice',
  description:
    'What personal data DoctorDM collects, why, who sees it, how long it is kept and how to exercise your rights under the Digital Personal Data Protection Act, 2023.',
  alternates: { canonical: '/privacy/' },
};

const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

export default function PrivacyPage() {
  return (
    <InfoPage
      title="Privacy Notice"
      intro="How DoctorDM collects, uses and protects personal data, and the choices you have."
    >
      <p>Last updated: {LEGAL_LAST_UPDATED}</p>
      <p>
        DoctorDM (doctordm.com) is operated by {OPERATOR_NAME} (&ldquo;DoctorDM&rdquo;,
        &ldquo;we&rdquo;, &ldquo;us&rdquo;). We are the Data Fiduciary for the personal data
        described here under the Digital Personal Data Protection Act, 2023 (&ldquo;DPDP Act&rdquo;)
        and the Information Technology Act, 2000 and its rules. We collect only what we need for the
        purposes below and we never sell personal data.
      </p>
      <p>
        <strong>DoctorDM does not collect or store medical records</strong>, prescriptions, test
        reports or details of anyone&rsquo;s health condition. Please do not type or upload them
        anywhere on the site.
      </p>

      <h2 id="what-we-collect">1. What we collect and why</h2>
      <p>
        <strong>Visitors browsing the directory.</strong> You can search and read listings without
        an account. We count how many times each public page is viewed, with no cookies and no IP
        address or identifier stored: only the page, the day and the total. Google Analytics and
        Microsoft Clarity run only if you agree to them in the cookie banner (see{' '}
        <a href="#cookies">Cookies</a>).
      </p>
      <p>
        <strong>Accounts.</strong> To sign in (for example to see a listing&rsquo;s phone number, or
        to claim or manage a profile) we collect your name, email address and a password, which is
        stored only as a one-way hash. We record sign-in events (time, IP address and browser) to
        protect accounts against misuse. We send email to confirm your address and for account
        security.
      </p>
      <p>
        <strong>Phone numbers and directions on listings.</strong> These are shown only to signed-in
        visitors, to reduce scraping and spam calls to clinics and doctors.
      </p>
      <p id="callback-requests">
        <strong>Callback and appointment requests.</strong> When you press &ldquo;Book / Get
        callback&rdquo; on a listing, we collect your name, mobile number and the short reason you
        type. We do not currently verify the number by SMS; our team may call you to confirm the
        request before passing it on.
      </p>
      <p id="whatsapp">
        <strong>WhatsApp chat.</strong> Before the WhatsApp button opens a chat with DoctorDM, we
        ask for your name, mobile number, optionally your email, and what you need. We keep these as
        a contact record, linked to the listing you were viewing, so our team can follow up. The
        conversation itself happens in WhatsApp, under WhatsApp&rsquo;s own terms and privacy
        policy.
      </p>
      <p>
        <strong>Enquiries to listings.</strong> Some listings show an enquiry form. We collect your
        name, email, an optional phone number and your message, check it for spam, and forward it to
        that listing by email. Replies come directly from the listing, outside DoctorDM.
      </p>
      <p>
        <strong>Healthcare professionals and institutions.</strong> Listings contain professional
        information that is already public or that the professional or institution gives us: name,
        qualifications, registration number and council, specialties, practice addresses, timings
        and contact numbers. To claim or create a listing we also collect the claimant&rsquo;s
        contact details and verification documents (such as a registration certificate, degree or
        proof of association with the practice).
      </p>
      <p>
        <strong>Messages to us.</strong> If you email us, we keep the message and your email address
        to answer you.
      </p>

      <h2 id="who-sees-it">2. Who sees your data</h2>
      <ul>
        <li>
          <strong>DoctorDM staff</strong>, only as far as their role needs (for example, the
          verification team sees claim documents; the support team sees callback requests).
        </li>
        <li>
          <strong>The doctor, clinic or hospital you contacted</strong>, for callback requests,
          WhatsApp contact records and enquiries about them, once they have claimed and verified
          their listing on DoctorDM.
        </li>
        <li>
          <strong>Service providers who process data for us</strong>: our hosting provider
          (Hostinger), our email provider for sending account and notification email, and, only with
          your consent, Google Analytics and Microsoft Clarity. They may only use the data to
          provide their service to us. If you allow advertising cookies, Meta (Facebook, Instagram)
          receives the fact that you visited our pages for doctors and clinics, as described under
          Cookies.
        </li>
        <li>
          <strong>Authorities</strong>, when Indian law requires it.
        </li>
      </ul>
      <p>
        Verification documents are kept in private storage, opened only by authorised staff after a
        permission check, and are never shown publicly or to search engines. Requests and enquiries
        never change how listings are ordered in search.
      </p>

      <h2 id="cookies">3. Cookies</h2>
      <ul>
        <li>
          <strong>Strictly necessary</strong>: the sign-in session cookie and security cookies.
          These are always on, because the site cannot work without them.
        </li>
        <li>
          <strong>Analytics (Google Analytics 4)</strong>: only if you allow it. We do not send
          search text or the pages of private areas (accounts, dashboards, claims) to Google.
        </li>
        <li>
          <strong>Session recordings (Microsoft Clarity)</strong>: only if you allow it. Form inputs
          are masked.
        </li>
        <li>
          <strong>Advertising (Meta Pixel)</strong>: only if you allow it, and only on our pages for
          doctors and clinics (For doctors, For clinics, claiming or adding a listing, and sign-up).
          It tells Meta that you visited those pages or started a claim, so we can measure our ads
          and show them to healthcare professionals. It never runs on patient search, listing or
          profile pages, and we never send Meta your name, contact details, documents or what you
          searched for.
        </li>
      </ul>
      <p>
        You can change or withdraw your choice at any time from &ldquo;Cookie settings&rdquo; in the
        site footer. We ask again after six months.
      </p>

      <h2 id="retention">4. How long we keep it</h2>
      <p>
        We keep personal data only as long as the purpose needs it. Account data is kept while the
        account is open. Callback requests, WhatsApp contact records and enquiries are kept while
        they are being handled and for a reasonable time after, so we can answer questions about
        them. Verification documents are kept while the claim is reviewed and, after a decision, as
        long as needed to show how the listing was verified. Records of status changes (audit logs)
        are kept for security and legal reasons. When data is no longer needed, or you ask us to
        erase it and no law requires us to keep it, we delete or anonymise it.
      </p>

      <h2 id="your-rights">5. Your rights</h2>
      <p>Under the DPDP Act you can ask us to:</p>
      <ul>
        <li>give you a summary of the personal data we hold about you and how we use it;</li>
        <li>correct, complete or update it;</li>
        <li>erase it, and withdraw any consent you gave (this does not affect earlier use);</li>
        <li>nominate another person to exercise these rights if you die or cannot act;</li>
        <li>resolve a grievance about how we handle your data.</li>
      </ul>
      <p>
        Write to {mail} from the email address or with the mobile number you used with us, and say
        what you are asking for. We may ask you to confirm your identity. You can change your login
        email from your <Link href="/account/">account page</Link> and stop marketing email with the
        unsubscribe link in any such email.
      </p>
      <p>
        <strong>Listed professionals and institutions</strong> can correct their information by
        claiming their listing, or by writing to us. We do not remove factual registration
        information that comes from official public registers, but we will correct it if it is
        wrong.
      </p>

      <h2 id="security">6. Security</h2>
      <p>
        Connections to DoctorDM are encrypted (HTTPS). Passwords are hashed, access to staff tools
        is limited by role, and every change to claims, verification and listings is logged. No
        system is perfectly secure; if a breach affects your personal data we will inform you and
        the Data Protection Board of India as the law requires.
      </p>

      <h2 id="children">7. Children</h2>
      <p>
        DoctorDM accounts are for adults. We do not knowingly collect personal data from anyone
        under 18. If you believe a child has given us their data, write to {mail} and we will delete
        it.
      </p>

      <h2 id="grievances">8. Grievance Officer and contact</h2>
      <p>
        For any privacy question, request or complaint, contact our Grievance Officer,{' '}
        {GRIEVANCE_OFFICER}, at {mail}
        or by post at {GRIEVANCE_ADDRESS}. We acknowledge complaints within 24 hours and aim to
        resolve them within 15 days. If you are not satisfied with our answer, you may complain to
        the Data Protection Board of India.
      </p>

      <h2 id="changes">9. Changes to this notice</h2>
      <p>
        If we change this notice, we will update the date at the top. For significant changes we
        will tell account holders by email.
      </p>
      <p>
        DoctorDM does not provide medical advice or emergency services. In an emergency call 112.
      </p>
    </InfoPage>
  );
}
