import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = {
  title: 'Terms',
  alternates: { canonical: '/terms/' },
};

export default function TermsPage() {
  return (
    <InfoPage
      title="Terms"
      intro="Terms of use for DoctorDM."
      comingSoon="The terms of use will be published before launch."
    />
  );
}
