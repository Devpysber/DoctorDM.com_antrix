/** Internal staff roles (PRD 3.6). */
export const StaffRole = {
  SUPER_ADMINISTRATOR: 'SUPER_ADMINISTRATOR',
  OPERATIONS_MANAGER: 'OPERATIONS_MANAGER',
  VERIFICATION_EXECUTIVE: 'VERIFICATION_EXECUTIVE',
  INSTITUTION_ONBOARDING_EXECUTIVE: 'INSTITUTION_ONBOARDING_EXECUTIVE',
  CONTENT_EDITOR: 'CONTENT_EDITOR',
  CUSTOMER_SUPPORT_EXECUTIVE: 'CUSTOMER_SUPPORT_EXECUTIVE',
  FINANCE_ADMINISTRATOR: 'FINANCE_ADMINISTRATOR',
  COMPLIANCE_REVIEWER: 'COMPLIANCE_REVIEWER',
} as const;
export type StaffRole = (typeof StaffRole)[keyof typeof StaffRole];

/** Access a user holds on a professional record. */
export const ProfessionalAccessRole = { OWNER: 'OWNER', MANAGER: 'MANAGER' } as const;
export type ProfessionalAccessRole =
  (typeof ProfessionalAccessRole)[keyof typeof ProfessionalAccessRole];

/** Access a user holds on an institution record. */
export const InstitutionAccessRole = { OWNER: 'OWNER', ADMIN: 'ADMIN', EDITOR: 'EDITOR' } as const;
export type InstitutionAccessRole =
  (typeof InstitutionAccessRole)[keyof typeof InstitutionAccessRole];
