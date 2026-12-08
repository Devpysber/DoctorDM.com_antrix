import type { Metadata } from 'next';
import type { CSSProperties, ReactNode } from 'react';
import { AdminSidebar } from '@/components/admin-sidebar';

export const metadata: Metadata = { title: 'Staff', robots: { index: false, follow: false } };

/** Staff pages always use DoctorDM blue, whatever the public site's accent is. */
const BLUE = {
  '--primary': 'oklch(0.5 0.17 258)',
  '--primary-soft': 'oklch(0.95 0.03 255)',
  '--ring': 'oklch(0.5 0.17 258)',
} as CSSProperties;

/** Staff pages. The API enforces every permission; these pages only display what it allows. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    // Session recordings (Microsoft Clarity) mask all text on staff pages.
    <div style={BLUE} data-clarity-mask="True" className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6">
      <div className="grid gap-8 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-6 lg:self-start">
          <p className="mb-5 ml-3 inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
            DoctorDM staff
          </p>
          <AdminSidebar />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
