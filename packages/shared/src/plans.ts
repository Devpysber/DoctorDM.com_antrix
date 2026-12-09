/**
 * Software plans (PRD part 14). Pro is a software subscription: it adds tools to the dashboard.
 * It never changes search ordering, never buys a verification label and never adds reviews
 * (PRD 14.3, 17.2; CLAUDE.md rule 4). Prices are not hardcoded here (PRD 14.6).
 */

export const PlanCode = { FREE: 'FREE', PRO: 'PRO' } as const;
export type PlanCode = (typeof PlanCode)[keyof typeof PlanCode];

/** Feature codes stored on `plans.features`. The API checks these, not the plan name. */
export const PlanFeature = {
  ENQUIRIES: 'enquiries',
  PROFILE_INSIGHTS: 'profile_insights',
  CREDENTIAL_REMINDERS: 'credential_reminders',
  MULTI_LOCATION_TOOLS: 'multi_location_tools',
  PRIORITY_SUPPORT: 'priority_support',
} as const;
export type PlanFeature = (typeof PlanFeature)[keyof typeof PlanFeature];

export type PlanFeatureCopy = {
  code: PlanFeature;
  title: string;
  description: string;
  /** `available` is built; `planned` is on the roadmap and labelled "Coming soon". */
  status: 'available' | 'planned';
  /** Which dashboards list it. */
  audience: readonly ('professional' | 'institution')[];
};

/** Dashboard copy for each Pro feature. Plain, factual, no outcome promises. */
export const PLAN_FEATURES: readonly PlanFeatureCopy[] = [
  {
    code: 'enquiries',
    title: 'Enquiry form on your profile',
    description:
      'Visitors can send a short enquiry from your public profile. Our team screens each one for spam before it reaches you.',
    status: 'available',
    audience: ['professional', 'institution'],
  },
  {
    code: 'profile_insights',
    title: 'Profile insights',
    description: 'A monthly report of profile views and enquiry counts.',
    status: 'planned',
    audience: ['professional', 'institution'],
  },
  {
    code: 'credential_reminders',
    title: 'Registration renewal reminders',
    description: 'Reminders before your council registration or listed documents are due.',
    status: 'planned',
    audience: ['professional'],
  },
  {
    code: 'multi_location_tools',
    title: 'Multi-location tools',
    description: 'Manage timings, contacts and doctors across all branches from one screen.',
    status: 'planned',
    audience: ['institution'],
  },
  {
    code: 'priority_support',
    title: 'Priority support',
    description: 'A named contact at DoctorDM for profile and account questions.',
    status: 'available',
    audience: ['professional', 'institution'],
  },
];

/** What Pro never does. Shown on the Pro page so the plan cannot be mistaken for promotion. */
export const PLAN_NEVER = [
  'Pro does not change where you appear in search. Ordering is the same for every profile.',
  'Verification stays free for everyone and is never part of a paid plan.',
  'DoctorDM does not sell patient leads, take referral fees or show patient reviews.',
] as const;

export const SubscriptionStatus = {
  PENDING: 'PENDING',
  ACTIVE: 'ACTIVE',
  PAST_DUE: 'PAST_DUE',
  SUSPENDED: 'SUSPENDED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
  REFUNDED: 'REFUNDED',
} as const;
export type SubscriptionStatus = (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];
