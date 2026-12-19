import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = {
  title: 'Privacy',
  alternates: { canonical: '/privacy/' },
};

export default function PrivacyPage() {
  return (
    <InfoPage
      title="Privacy"
      intro="How DoctorDM handles personal data."
      comingSoon="The full privacy notice will be published before launch, in line with the Digital Personal Data Protection Act, 2023."
    >
      <h2 id="callback-requests">Callback and appointment requests</h2>
      <p>
        When you press &ldquo;Book / Get callback&rdquo; on a profile, we collect your name, your
        mobile number and the short reason you type. We send a one-time code by SMS to confirm the
        number is yours.
      </p>
      <ul>
        <li>
          <strong>Who sees it:</strong> DoctorDM staff, and the doctor, clinic or hospital you
          contacted once they have claimed and verified their profile on DoctorDM. DoctorDM staff or
          that listing may call you about your request.
        </li>
        <li>
          <strong>What we do not collect:</strong> medical reports, prescriptions or details of your
          condition. Please do not type them into the form.
        </li>
        <li>
          <strong>What we never do:</strong> sell your details, or let a request change how listings
          are ordered in search.
        </li>
        <li>
          <strong>Your choices:</strong> to have a request deleted, contact us from the{' '}
          <a href="/contact/" className="underline">
            contact page
          </a>{' '}
          with the mobile number you used.
        </li>
      </ul>
      <h2 id="whatsapp">WhatsApp chat</h2>
      <p>
        Before the WhatsApp button opens a chat with DoctorDM, we ask for your name, mobile number,
        optionally your email, and what you need. We keep these as a contact record so our team can
        help you, and link them to the listing you were viewing. The same choices as for callback
        requests apply. Your conversation itself happens in WhatsApp, under WhatsApp&rsquo;s own
        terms.
      </p>
      <h2 id="visit-counts">Visit counts</h2>
      <p>
        DoctorDM counts how many times each public page is viewed, to show listings what DoctorDM
        did for them. These counts use no cookies and store no IP address or identifier: only the
        page, the day and the total.
      </p>
      <p>
        DoctorDM does not provide medical advice or emergency services. In an emergency call 112.
      </p>
    </InfoPage>
  );
}
