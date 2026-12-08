import type { Metadata } from 'next';
import { InfoPage } from '@/components/info-page';

export const metadata: Metadata = { title: 'Log in' };

export default function LogInPage() {
  return (
    <InfoPage
      title="Log in"
      intro="Professional and institution accounts."
      comingSoon="Accounts open together with profile claiming in the next release."
    />
  );
}
