import {
  BarChart3,
  Building2,
  ListChecks,
  Settings2,
  Target,
  Users,
  Crown,
  Gift,
  History,
  Inbox,
  PhoneCall,
  PartyPopper,
  Scale,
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
    title: 'Sales',
    items: [
      { href: '/admin/crm/', label: 'My day', icon: Target, permission: 'sales.work' },
      {
        href: '/admin/crm/prospects/',
        label: 'Prospects',
        icon: ListChecks,
        permission: 'sales.work',
      },
      {
        href: '/admin/sales/',
        label: 'Sales dashboard',
        icon: BarChart3,
        permission: 'sales.manage',
      },
      {
        href: '/admin/sales/team/',
        label: 'Team & cities',
        icon: Users,
        permission: 'sales.manage',
      },
      {
        href: '/admin/sales/settings/',
        label: 'WhatsApp & automations',
        icon: Settings2,
        permission: 'sales.manage',
      },
    ],
  },
  {
    title: 'Growth',
    items: [
      {
        href: '/admin/referrals/',
        label: 'Referrals',
        icon: Users,
        permission: 'referrals.manage',
      },
      {
        href: '/admin/referrals/rewards/',
        label: 'Referral rewards',
        icon: Gift,
        permission: 'referrals.manage',
      },
      {
        href: '/admin/referrals/settings/',
        label: 'Referral programme',
        icon: Settings2,
        permission: 'referrals.manage',
      },
    ],
  },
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
        label: 'Patient leads',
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
        href: '/admin/requests/',
        label: 'Reports & privacy',
        icon: Scale,
        permission: 'compliance.review',
      },
      {
        href: '/admin/upgrade-requests/',
        label: 'Pro upgrade requests',
        icon: Crown,
        permission: 'subscriptions.manage',
      },
    ],
  },
  {
    title: 'Website',
    items: [
      {
        href: '/admin/occasions/',
        label: 'Occasion theme',
        icon: PartyPopper,
        permission: 'settings.manage',
      },
    ],
  },
];
