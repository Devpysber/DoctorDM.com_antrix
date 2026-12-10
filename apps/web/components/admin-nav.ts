import {
  Building2,
  Crown,
  History,
  Inbox,
  PhoneCall,
  ShieldCheck,
  Upload,
  type LucideIcon,
} from 'lucide-react';

export type AdminNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown only to staff holding this permission (the API enforces it as well). */
  permission: string;
};

/**
 * Staff sidebar. Add a section or an item here when a new admin page lands; the sidebar hides
 * items the signed-in staff member has no permission for.
 */
export const ADMIN_NAV: { title: string; items: AdminNavItem[] }[] = [
  {
    title: 'Listings & claims',
    items: [
      {
        href: '/admin/listings/',
        label: 'All listings',
        icon: Building2,
        permission: 'listings.import',
      },
      { href: '/admin/claims/', label: 'Claims', icon: ShieldCheck, permission: 'claims.review' },
      {
        href: '/admin/imports/',
        label: 'Import listings',
        icon: Upload,
        permission: 'listings.import',
      },
      {
        href: '/admin/imports/history/',
        label: 'Import history',
        icon: History,
        permission: 'listings.import',
      },
    ],
  },
  {
    title: 'Leads & enquiries',
    items: [
      {
        href: '/admin/leads/',
        label: 'Callback leads',
        icon: PhoneCall,
        permission: 'enquiries.review',
      },
      {
        href: '/admin/enquiries/',
        label: 'Enquiries',
        icon: Inbox,
        permission: 'enquiries.review',
      },
      {
        href: '/admin/upgrade-requests/',
        label: 'Pro upgrade requests',
        icon: Crown,
        permission: 'subscriptions.manage',
      },
    ],
  },
];
