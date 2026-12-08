import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { SampleDataNotice } from '@/components/sample-tag';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import './globals.css';

const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
const display = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: {
    default: 'DoctorDM — Find Healthcare. Verify Information. Stay Connected.',
    template: '%s | DoctorDM',
  },
  description:
    'Discover healthcare professionals, clinics and hospitals in India. Access accurate professional and institutional information.',
  // Development builds must never be indexed.
  robots:
    process.env.NEXT_PUBLIC_ALLOW_INDEXING === 'true' ? undefined : { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const showSampleNotice = process.env.NEXT_PUBLIC_ALLOW_INDEXING !== 'true';
  return (
    <html lang="en-IN" className={`${body.variable} ${display.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50"
        >
          Skip to content
        </a>
        {showSampleNotice && <SampleDataNotice />}
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
