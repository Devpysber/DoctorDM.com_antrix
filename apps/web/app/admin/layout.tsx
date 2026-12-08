import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Staff', robots: { index: false, follow: false } };

/** Staff pages. The API enforces every permission; these pages only display what it allows. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    // Session recordings (Microsoft Clarity) mask all text on staff pages.
    <div data-clarity-mask="True" className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <p className="mb-4 inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
        DoctorDM staff
      </p>
      {children}
    </div>
  );
}
