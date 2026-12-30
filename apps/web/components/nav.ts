/** Public navigation (PRD 4.1) and URLs (PRD 4.2). */
export const MAIN_NAV = [
  { href: '/find-a-doctor/', label: 'Find a Doctor' },
  { href: '/clinics/', label: 'Clinics' },
  { href: '/hospitals/', label: 'Hospitals' },
  { href: '/specialties/', label: 'Specialties' },
  { href: '/locations/', label: 'Locations' },
] as const;

export const AUDIENCE_NAV = [
  { href: '/professionals/', label: 'For Professionals' },
  { href: '/institutions/', label: 'For Institutions' },
] as const;

export const FOOTER_NAV = {
  Discover: [
    { href: '/find-a-doctor/', label: 'Find a Doctor' },
    { href: '/clinics/', label: 'Find a Clinic' },
    { href: '/hospitals/', label: 'Find a Hospital' },
    { href: '/specialties/', label: 'Specialties' },
    { href: '/locations/', label: 'Locations' },
  ],
  'For providers': [
    { href: '/claim-profile/', label: 'Claim Your Profile' },
    { href: '/professionals/', label: 'For Professionals' },
    { href: '/institutions/', label: 'For Institutions' },
    { href: '/institution-registration/', label: 'Institution Registration' },
  ],
  Trust: [
    { href: '/verification-policy/', label: 'Verification Policy' },
    { href: '/professional-policy/', label: 'Professional Policy' },
    { href: '/privacy/', label: 'Privacy' },
    { href: '/terms/', label: 'Terms' },
    { href: '/report/', label: 'Report or Privacy Request' },
  ],
  Company: [
    { href: '/about/', label: 'About DoctorDM' },
    { href: '/contact/', label: 'Contact' },
  ],
} as const;
