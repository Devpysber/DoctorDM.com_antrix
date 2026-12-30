import { Card } from '@doctordm/ui';
import { Building2, Mail, PencilLine, ShieldAlert, Stethoscope } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/page-header';
import { CONTACT_EMAIL, GRIEVANCE_ADDRESS, GRIEVANCE_DAYS, GRIEVANCE_OFFICER } from '@/lib/legal';

export const metadata: Metadata = {
  title: 'Contact DoctorDM',
  description:
    'Contact DoctorDM for listing corrections, claiming your doctor or clinic profile, partnerships, privacy requests and grievances.',
  alternates: { canonical: '/contact/' },
};

function mailto(subject: string) {
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;
}

function Row({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card className="flex gap-4 p-5">
      <div className="mt-0.5 shrink-0 text-primary">{icon}</div>
      <div className="space-y-1 text-sm text-muted-foreground">
        <h2 className="text-base font-semibold text-secondary">{title}</h2>
        {children}
      </div>
    </Card>
  );
}

const link = 'font-medium text-primary underline';

export default function ContactPage() {
  return (
    <>
      <PageHeader
        title="Contact DoctorDM"
        intro="We usually reply within one working day."
        breadcrumbs={[{ label: 'Contact' }]}
      />
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-10 sm:px-6">
        <Row icon={<Mail className="h-5 w-5" />} title="Email us">
          <p>
            <a className={link} href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>{' '}
            for any question about DoctorDM. You can also use the WhatsApp button at the bottom of
            the page when it is shown.
          </p>
        </Row>
        <Row
          icon={<PencilLine className="h-5 w-5" />}
          title="Report wrong information on a listing"
        >
          <p>
            Tell us what needs to change, or ask for your own listing to be removed. No account
            needed.{' '}
            <Link className={link} href="/report/?type=LISTING_CORRECTION">
              Report a problem
            </Link>
          </p>
        </Row>
        <Row
          icon={<Stethoscope className="h-5 w-5" />}
          title="Doctors and healthcare professionals"
        >
          <p>
            Claim your free profile or apply for a new one. We check your registration before it
            goes live.{' '}
            <Link className={link} href="/claim-profile/">
              Claim your profile
            </Link>{' '}
            or{' '}
            <Link className={link} href="/professionals/">
              see how it works
            </Link>
            .
          </p>
        </Row>
        <Row icon={<Building2 className="h-5 w-5" />} title="Clinics, hospitals and partnerships">
          <p>
            Manage your clinic or hospital listing, or talk to us about working together.{' '}
            <Link className={link} href="/institutions/">
              For institutions
            </Link>{' '}
            ·{' '}
            <a className={link} href={mailto('Partnership enquiry')}>
              Partnership enquiry
            </a>
          </p>
        </Row>
        <Row icon={<ShieldAlert className="h-5 w-5" />} title="Privacy requests and grievances">
          <p>
            To see, correct or delete your personal data, or to raise a complaint, use the{' '}
            <Link className={link} href="/report/">
              request form
            </Link>{' '}
            or write to our Grievance Officer, {GRIEVANCE_OFFICER}, at{' '}
            <a className={link} href={mailto('Privacy request / grievance')}>
              {CONTACT_EMAIL}
            </a>{' '}
            (post: {GRIEVANCE_ADDRESS}). We acknowledge within 24 hours and resolve within{' '}
            {GRIEVANCE_DAYS} days. See our{' '}
            <Link className={link} href="/privacy/">
              Privacy Notice
            </Link>{' '}
            and{' '}
            <Link className={link} href="/terms/">
              Terms of Use
            </Link>
            .
          </p>
        </Row>
        <p className="pt-2 text-sm text-muted-foreground">
          DoctorDM is an information directory and cannot give medical advice or book emergency
          care. In an emergency call <strong className="text-secondary">112</strong>.
        </p>
      </div>
    </>
  );
}
