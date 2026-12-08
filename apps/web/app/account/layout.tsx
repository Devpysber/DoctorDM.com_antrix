import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'My account', robots: { index: false, follow: false } };

export default function AccountLayout({ children }: { children: ReactNode }) {
  // Session recordings (Microsoft Clarity) mask all text on account pages.
  return (
    <div data-clarity-mask="True" className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      {children}
    </div>
  );
}
