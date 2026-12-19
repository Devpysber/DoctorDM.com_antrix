import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = {
  title: 'Contact',
  alternates: { canonical: '/contact/' },
};

export default function ContactPage() {
  return (
    <InfoPage
      title="Contact"
      intro="Questions, corrections or partnership enquiries."
      comingSoon="The contact and report form is coming in an upcoming release."
    />
  );
}
