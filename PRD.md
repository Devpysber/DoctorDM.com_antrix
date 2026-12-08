# DOCTORDM 2.0
# MASTER PRODUCT REQUIREMENTS DOCUMENT
## Healthcare Discovery, Professional Management & Institutional Technology Platform

**Product:** DoctorDM  
**Domain:** https://doctordm.com/  
**Parent Company:** Psyber Technologies / Psyber Inc  
**Document Version:** 2.0 — Master PRD  
**Date:** 8 December 2026  
**Initial Market:** India  
**Expansion:** International  
**Development Environment:** Claude Code  
**Architecture:** Custom Node.js Application + SQL Database  
**Product Inspiration:** Practo (product architecture and usability reference only)

---

# PART 1 — PRODUCT VISION AND STRATEGY

## 1.1 Executive Summary

DoctorDM is a custom-built healthcare discovery and professional management platform designed to connect the public with accurate healthcare professional and institutional information.

The platform will enable:

- Patients and the public to discover healthcare professionals.
- Doctors to claim and manage their professional profiles.
- Healthcare professionals to verify their qualifications and registrations.
- Clinics to maintain their institutional information.
- Hospitals to manage their departments and facilities.
- Healthcare institutions to access digital management tools.
- Professionals and institutions to purchase eligible software subscriptions.
- Psyber Technologies to provide the technology, infrastructure and implementation services behind the ecosystem.

DoctorDM will be developed as an independent technology platform, not as a WordPress website.

The architecture must support significant growth in professional records, institutional records, users, transactions and integrations.

## 1.2 Vision Statement

To build a trusted digital infrastructure for healthcare discovery and professional information management, making accurate healthcare information easier to find, verify and maintain.

## 1.3 Mission

To provide a central platform where healthcare professionals and institutions can maintain their digital presence through reliable information, verification workflows and modern technology.

## 1.4 Product Positioning

**Brand:** DoctorDM

**Primary tagline:**

Find Healthcare. Verify Information. Stay Connected.

**Supporting message:**

A smarter digital platform for healthcare professionals, clinics, hospitals and the public.

## 1.5 Product Philosophy

DoctorDM will be developed around five principles:

1. Trust before traffic.
2. Verified information before expansion.
3. Simplicity before unnecessary features.
4. Technology subscriptions rather than prohibited referral monetisation.
5. Scalability from the beginning.

## 1.6 Product Inspiration

Use Practo as a reference for broad product capabilities:

- Healthcare professional discovery.
- Doctor profile pages.
- Clinic and hospital directories.
- Professional account management.
- Institution management.
- Healthcare software.
- Public search experiences.

DoctorDM must have its own:

- Branding.
- Interface.
- Database.
- Source code.
- Search architecture.
- User journeys.
- Monetisation strategy.
- Product features.

Do not copy proprietary designs, text, databases, code or protected assets from Practo.

---

# PART 2 — PRODUCT SCOPE

## 2.1 Three Main Product Layers

### Layer A — Public Healthcare Discovery

The public website will allow visitors to:

- Search for healthcare professionals.
- Browse by specialty.
- Browse by city.
- Find clinics.
- Find hospitals.
- View professional qualifications and registration information.
- View institution facilities and departments.
- Access healthcare educational resources.
- Report incorrect information.

### Layer B — Professional and Institutional Management

Registered users will be able to:

- Claim professional profiles.
- Submit verification documents.
- Track verification.
- Manage permitted professional information.
- Manage practice information.
- Manage institution profiles.
- Submit corrections.
- Manage account information.
- Access eligible software tools.

### Layer C — Business and Technology Infrastructure

DoctorDM will provide:

- Subscription management.
- Institutional software products.
- Professional information management tools.
- Website and technology services through Psyber.
- Secure integrations.
- Administrative automation.
- Reporting and analytics.
- Customer support infrastructure.

## 2.2 Out of Scope for Initial Release

Do not build the following into the MVP:

- Telemedicine.
- Video consultations.
- Electronic medical records.
- Prescription management.
- Patient medical history storage.
- Pharmacy transactions.
- Medicine sales.
- Patient referral commissions.
- Paid doctor rankings.
- Doctor rating manipulation.
- Paid patient testimonials.
- AI diagnosis.
- AI treatment recommendations.
- Automated medical prescriptions.

These may only be considered as separate future products after technical, regulatory and business feasibility assessments.

---

# PART 3 — TARGET USERS

## 3.1 Public Visitors

People searching for healthcare information.

Their requirements:

- Easy discovery.
- Accurate information.
- Simple navigation.
- Location-based search.
- Clear professional credentials.
- Transparent verification indicators.
- Reliable contact information.

## 3.2 Registered Medical Practitioners

Their requirements:

- Claim existing profiles.
- Verify professional credentials.
- Manage qualifications and practice information.
- Maintain institution affiliations.
- Correct outdated information.
- Access professional account tools.
- Receive administrative notifications.

## 3.3 Other Healthcare Professionals

Examples:

- Dentists.
- Physiotherapists.
- AYUSH practitioners.
- Psychologists.
- Nutritionists.
- Occupational therapists.
- Other eligible professionals.

The platform must support different verification frameworks according to professional category and applicable jurisdiction.

## 3.4 Clinics

Requirements:

- Claim clinic profile.
- Maintain accurate contact information.
- Manage operating hours.
- Manage facilities.
- Manage professional associations.
- Update institutional information.
- Access software subscriptions.

## 3.5 Hospitals

Requirements:

- Claim hospital profile.
- Manage hospital information.
- Manage departments.
- Manage facilities.
- Manage branches.
- Manage authorised representatives.
- Maintain professional associations.
- Access institutional technology.

## 3.6 DoctorDM Internal Team

Roles:

- Super Administrator.
- Operations Manager.
- Verification Executive.
- Institution Onboarding Executive.
- Content Editor.
- Customer Support Executive.
- Finance Administrator.
- Compliance Reviewer.

Permissions must be role-based.

---

# PART 4 — PRODUCT NAVIGATION AND WEBSITE STRUCTURE

## 4.1 Public Navigation

Main navigation:

- Home
- Find a Doctor
- Find a Clinic
- Find a Hospital
- Specialties
- Locations
- Healthcare Resources
- For Professionals
- For Institutions
- About DoctorDM

Header CTAs:

- Find Healthcare
- Claim Your Profile

## 4.2 Public URL Architecture

| Page | URL |
|---|---|
| Homepage | / |
| Find a Doctor | /find-a-doctor/ |
| Find a Clinic | /clinics/ |
| Find a Hospital | /hospitals/ |
| Specialties | /specialties/ |
| Locations | /locations/ |
| Claim Profile | /claim-profile/ |
| For Professionals | /professionals/ |
| For Institutions | /institutions/ |
| Healthcare Resources | /health-resources/ |
| About | /about/ |
| Contact | /contact/ |

## 4.3 Professional URLs

/professional/[slug]/

Example:

/professional/dr-example-name/

## 4.4 Institution URLs

/clinic/[slug]/

/hospital/[slug]/

## 4.5 Specialty URLs

/specialties/[specialty-slug]/

Example:

/specialties/cardiology/

## 4.6 City URLs

/locations/[city-slug]/

Example:

/locations/mumbai/

## 4.7 City and Specialty URLs

/locations/[city-slug]/[specialty-slug]/

Example:

/locations/mumbai/cardiology/

All URLs must be unique, readable, canonicalised and SEO-friendly.

Do not create indexable pages with insufficient or duplicated information.

---

# PART 5 — HOMEPAGE REQUIREMENTS

## 5.1 Homepage Objective

The homepage must communicate DoctorDM's purpose immediately.

It must provide two clear paths:

1. Discover healthcare.
2. Claim or manage a professional profile.

## 5.2 Homepage Layout

### Section 1 — Header

- DoctorDM logo.
- Navigation.
- Search access.
- Login.
- Claim Your Profile.

### Section 2 — Hero

Headline:

"Find the Right Healthcare Information. All in One Place."

Supporting text:

"Discover healthcare professionals, clinics and hospitals. Access accurate professional and institutional information."

Main search component:

- Search doctors, specialties or institutions.
- Select city.
- Select locality.
- Search button.

### Section 3 — Browse Specialties

Display selected specialty categories.

Examples:
- Cardiology.
- Dermatology.
- Dentistry.
- Orthopaedics.
- Paediatrics.
- Neurology.
- Ophthalmology.
- Physiotherapy.

### Section 4 — Browse by City

Display available cities based on actual directory data.

### Section 5 — Healthcare Institutions

Display clinics, hospitals and other eligible institutions.

### Section 6 — Claim Your Professional Profile

Headline:

"Are You a Healthcare Professional?"

CTA:

"Find and Claim Your Profile."

### Section 7 — For Healthcare Institutions

Explain institutional information management and software services.

### Section 8 — Healthcare Resources

Display medically reviewed educational content.

### Section 9 — Trust and Transparency

Explain:
- What verification means.
- How information is collected.
- How professionals claim profiles.
- How corrections are handled.

### Section 10 — Footer

Include:
- About.
- Contact.
- Privacy.
- Terms.
- Verification policy.
- Professional policy.
- Institution registration.
- Psyber ownership information.

---

# PART 6 — HEALTHCARE PROFESSIONAL DIRECTORY

This is the primary database-driven product.

## 6.1 Professional Categories

Create an expandable professional taxonomy.

Initial categories:

1. Registered Medical Practitioners.
2. Dental Professionals.
3. AYUSH Professionals.
4. Physiotherapists.
5. Psychologists.
6. Nutrition and Dietetics Professionals.
7. Occupational Therapists.
8. Other eligible healthcare professionals.

Each category must support its own qualification and verification rules.

## 6.2 Professional Database Fields

### Basic Information

- Internal UUID.
- Full name.
- Professional title.
- Professional category.
- Profile slug.
- Account ownership.
- Profile creation date.
- Last updated date.
- Record status.

### Qualifications

- Qualification name.
- Awarding institution.
- Completion year, where supplied.
- Qualification verification status.
- Supporting reference.

### Professional Registration

- Registration authority.
- Registration number.
- Registration jurisdiction.
- Registration status.
- Registration verification date.
- Verification source.
- Last re-verification date.

### Specialties

- Primary specialty.
- Additional specialties.
- Relevant professional category.
- Qualification relationship.

### Practice Information

- Practice name.
- Clinic association.
- Hospital association.
- Address.
- City.
- State.
- Postal code.
- Country.
- Official practice phone.
- Official email, where authorised.
- Official website.
- Operating hours.

### Professional Profile Metadata

- Claimed/unclaimed.
- Verification status.
- Last profile confirmation.
- Public visibility status.
- Information source.
- Data collection date.
- Correction history.

## 6.3 Public Professional Profile

Every profile must display:

- Professional name.
- Professional category.
- Qualifications.
- Specialty.
- Registration details where appropriate.
- Verification indicator.
- Practice association.
- Institution details.
- Official contact information where authorised.
- Location.
- Consultation hours where supplied.
- Factual professional information.
- Last verification date.
- Report Incorrect Information.

Profile photographs should be disabled by default for regulated practitioners until the proposed use has been legally reviewed.

## 6.4 Verification Labels

Use transparent labels:

- Information Submitted.
- Profile Unclaimed.
- Claim Under Review.
- Registration Verified.
- Partially Verified.
- Verification Expired.
- Verification Not Completed.

A verified indicator must specify which information was checked.

Verification must not be presented as an endorsement of clinical competence, medical outcomes or treatment quality.

---

# PART 7 — PROFESSIONAL PROFILE CLAIMING

## 7.1 Primary Objective

Allow a legitimate professional to establish control over their public information.

## 7.2 Claim Entry Points

- Homepage.
- Professional profile.
- Header.
- For Professionals page.
- Direct claim URL.

## 7.3 Claim Workflow

1. User visits claim page.
2. Selects professional category.
3. Searches existing profile.
4. Selects the correct record.
5. Creates an account or signs in.
6. Verifies email and contact details.
7. Enters professional registration information.
8. Uploads supporting documentation.
9. Accepts relevant declarations and privacy notices.
10. Submits the application.
11. Receives claim reference number.
12. Verification team reviews the application.
13. Team requests further information or approves/rejects.
14. Approved account becomes linked to the professional record.
15. Professional accesses dashboard.

## 7.4 Claim Form Fields

Mandatory where applicable:

- Full name.
- Professional category.
- Email.
- Mobile number.
- City.
- Registration authority.
- Registration number.
- Existing profile URL or ID.
- Required identity and professional documents.
- Declaration of accuracy.

## 7.5 Claim Statuses

- Draft.
- Submitted.
- Pending Contact Verification.
- Awaiting Documents.
- Under Review.
- Additional Information Required.
- Approved.
- Rejected.
- Withdrawn.
- Suspended.

## 7.6 Application Reference

Every submitted application must receive a unique reference.

Suggested format:

DDM-CLM-2026-000001

The number must be generated server-side and be unique.

## 7.7 Verification Workflow

The admin must be able to:

- Open application.
- View submitted information.
- Access protected documents.
- Check relevant professional registers.
- Record verification sources.
- Request additional information.
- Approve.
- Reject.
- Suspend.
- Escalate.

All status changes must be logged.

## 7.8 Verification Documents

Documents must:

- Be stored privately.
- Never be indexed by search engines.
- Never be accessible through public profile URLs.
- Be accessible only to authorised reviewers and the submitting user where appropriate.
- Have restricted file types and sizes.
- Be scanned for malicious files.
- Follow retention and deletion policies.

---

# PART 8 — CLINIC AND HOSPITAL DIRECTORY

## 8.1 Institution Categories

- Hospitals.
- Clinics.
- Diagnostic centres.
- Dental clinics.
- Physiotherapy centres.
- Healthcare centres.
- Other eligible healthcare institutions.

## 8.2 Institution Database

Fields:

- Internal UUID.
- Institution name.
- Legal name.
- Institution type.
- Registration information.
- Address.
- City.
- State.
- Country.
- Postal code.
- Official phone.
- Official email.
- Website.
- Operating hours.
- Departments.
- Facilities.
- Equipment information.
- Applicable accreditation information.
- Verification status.
- Source information.
- Last updated date.

## 8.3 Institution Public Profile

Display:

- Institution name.
- Type.
- Location.
- Address.
- Contact details.
- Departments.
- Facilities.
- Operating hours.
- Verified institutional information.
- Affiliated professionals, where relationships are confirmed.
- Last updated date.
- Report incorrect information.

## 8.4 Institution Claim Workflow

An authorised representative must submit:

- Full name.
- Designation.
- Official email.
- Contact number.
- Institution name.
- Registration details.
- Authorisation documents.
- Declaration of authority.

Institution verification must be separate from professional verification.

## 8.5 Institution Dashboard

Allow authorised administrators to:

- Update institutional details.
- Manage departments.
- Update facilities.
- Manage operating hours.
- Manage official contact information.
- Submit profile corrections.
- Request professional association changes.
- Manage authorised users.
- Access software subscriptions.

Institution ownership must not grant permission to modify professional credentials.

---

# PART 9 — SEARCH ENGINE

## 9.1 Search Requirements

Build a unified search experience.

Search must support:

- Professional name.
- Institution name.
- Specialty.
- Professional category.
- City.
- Locality.
- Registration number through appropriate restricted workflows.

## 9.2 Filters

Professional search:

- Category.
- Specialty.
- City.
- Locality.
- Verification status.
- Institution association.

Institution search:

- Institution type.
- City.
- Locality.
- Department.
- Facilities.
- Verification status.

## 9.3 Search Technology

Start with PostgreSQL full-text search and indexed structured fields.

Evaluate dedicated search infrastructure only when actual scale or relevance requirements justify it.

Potential future options:
- Meilisearch.
- OpenSearch.
- Elasticsearch.

Do not introduce unnecessary infrastructure in the MVP.

## 9.4 Search Ranking

Search ordering must remain neutral.

Permitted:
- Alphabetical.
- Query relevance.
- Location relevance.
- Exact matching.

Prohibited:
- Paid ranking.
- Subscription-based boosts.
- Sponsored doctor ordering.
- Patient referral commissions.

Provide an explanation of search ordering.

## 9.5 Search Performance

Target:
- Typical indexed search response under 500ms at the API layer under expected initial load.
- Pagination.
- Database indexing.
- Search input debouncing.
- Query validation.
- Rate limiting.
- Caching of common searches where appropriate.

---

# PART 10 — USER AUTHENTICATION AND ACCOUNT MANAGEMENT

## 10.1 Account Types

- Public User.
- Healthcare Professional.
- Institution Administrator.
- DoctorDM Staff.
- Super Administrator.

## 10.2 Authentication

Support:

- Email and password.
- Email verification.
- Secure password reset.
- Session management.
- Optional MFA.
- Login throttling.
- Account recovery.
- Account deactivation.

Phone OTP may be added after selecting an appropriate provider and reviewing cost and abuse controls.

## 10.3 Role-Based Access Control

Permissions must be enforced by the backend, not merely hidden in the frontend.

Examples:

A professional can update their own permitted profile fields.

An institution administrator can update authorised institution fields.

A verification executive can review applications but cannot change their own privileges.

A content editor cannot access private verification documents unless explicitly authorised.

## 10.4 Account Security

- Secure password hashing.
- Secure session cookies.
- CSRF protection where applicable.
- Input validation.
- Rate limiting.
- Audit logging.
- MFA for privileged roles.
- Session invalidation.
- Suspicious login monitoring.

---

# PART 11 — PROFESSIONAL DASHBOARD

URL: /dashboard/professional/

## 11.1 Dashboard Navigation

- Overview.
- My Profile.
- Verification.
- Practice Information.
- Institution Associations.
- Profile Corrections.
- Software Services.
- Subscriptions.
- Billing.
- Support.
- Account Settings.

## 11.2 Dashboard Overview

Display:

- Account status.
- Profile ownership status.
- Verification status.
- Pending documents.
- Missing information.
- Recent profile changes.
- Pending support requests.
- Subscription status.

## 11.3 Profile Management

Allow:
- Name correction requests.
- Qualification update requests.
- Practice information updates.
- Address updates.
- Contact updates.
- Institution association requests.

Changes to verified fields must trigger appropriate re-verification.

## 11.4 Profile Change History

Store:
- Old value.
- New value.
- Requested by.
- Request date.
- Reviewed by.
- Approval status.
- Approval date.
- Reason.

Sensitive information must be protected.

---

# PART 12 — INSTITUTION DASHBOARD

URL: /dashboard/institution/

## 12.1 Dashboard Navigation

- Overview.
- Institution Profile.
- Departments.
- Facilities.
- Locations.
- Professional Associations.
- Staff Accounts.
- Software Services.
- Billing.
- Support.
- Account Settings.

## 12.2 Multi-Location Management

An institution may operate multiple branches.

Each branch must have:

- Unique ID.
- Branch name.
- Address.
- City.
- Contact details.
- Operating hours.
- Departments.
- Facilities.
- Verification information.

A parent institution may manage multiple branches through one authorised account.

## 12.3 Department Management

Allow administrators to:

- Add departments.
- Edit department information.
- Update availability.
- Submit facility information.
- Request professional association changes.

Changes must be reviewed where required.

---

# PART 13 — ADMIN COMMAND CENTRE

URL: /admin/

The admin application is a critical component.

## 13.1 Main Dashboard

Display live database metrics:

- Total professionals.
- Claimed profiles.
- Verified profiles.
- Unclaimed profiles.
- Pending claims.
- Rejected claims.
- Total institutions.
- Verified institutions.
- Pending institution claims.
- Profile correction requests.
- Active subscriptions.
- Open support tickets.

No fabricated metrics.

## 13.2 Admin Navigation

- Overview.
- Professionals.
- Institutions.
- Claims.
- Verification.
- Specialties.
- Locations.
- Categories.
- Profile Corrections.
- Users.
- Subscriptions.
- Payments.
- Content.
- Compliance.
- Support.
- Audit Logs.
- Reports.
- Settings.

## 13.3 Professional Administration

Functions:

- Create record.
- Edit factual information.
- View history.
- Review source.
- Merge duplicates.
- Suspend.
- Archive.
- Re-verify.
- View associated claims.

## 13.4 Institution Administration

Functions:

- Create institution.
- Edit details.
- Review claims.
- Manage branches.
- Manage departments.
- Verify registration.
- Suspend or archive.
- View history.

## 13.5 Claim Administration

Functions:

- View pending claims.
- Filter by category.
- Assign reviewers.
- Review documents.
- Request documents.
- Approve.
- Reject.
- Escalate.
- Record internal notes.

## 13.6 Audit Logs

Track:

- Login events.
- Account changes.
- Profile changes.
- Verification decisions.
- Document access.
- Permission changes.
- Subscription changes.
- Payment events.
- Admin actions.

Audit logs must be tamper-resistant through restricted permissions and appropriate retention controls.

---

# PART 14 — BUSINESS MODEL AND REVENUE

## 14.1 Revenue Strategy

DoctorDM should have recurring software revenue and institutional technology revenue.

Revenue streams:

1. Professional software subscriptions.
2. Institution software subscriptions.
3. Multi-location administration software.
4. Healthcare website development.
5. Technical maintenance.
6. Internal workflow automation.
7. Institutional software integrations.
8. Custom technology development.

## 14.2 Free Professional Account

Includes:

- Claim profile.
- Verification workflow.
- Factual profile management.
- Correction requests.
- Basic dashboard.
- Account settings.
- Support.

Claiming an existing profile must not require payment.

## 14.3 Professional Software Products

Potential products, subject to category-specific legal review:

- Professional information manager.
- Secure document vault.
- Multiple practice information management.
- Professional credential reminder system.
- Administrative record management.
- Account reporting.

Paid features must provide actual software functionality.

They must not offer better patient discovery, promotional ranking or prohibited advertising.

## 14.4 Institutional Software Products

Potential products:

- Clinic information manager.
- Hospital information manager.
- Department manager.
- Facility manager.
- Branch management.
- Staff directory.
- Website CMS.
- Administrative reporting.
- Secure enquiry management.
- Workflow automation.

## 14.5 Psyber Technology Services

Psyber can provide:

- Website development.
- Website maintenance.
- Custom dashboards.
- CRM development.
- Administrative automation.
- Infrastructure.
- Software integration.
- Technical consulting.

Promotional marketing and advertising must be reviewed against the rules applicable to the specific professional or institution.

## 14.6 Pricing Infrastructure

Build a flexible product and subscription engine.

Do not hardcode pricing throughout the frontend.

Plans should support:

- Monthly pricing.
- Annual pricing.
- Trial settings where appropriate.
- Tax configuration.
- Discounts where permitted.
- Renewal settings.
- Cancellation.
- Refunds.
- Invoices.

Pricing and actual products will be approved separately before public launch.

---

# PART 15 — PAYMENT SYSTEM

Use Razorpay for approved software products.

## 15.1 Payment Features

- Checkout.
- Payment confirmation.
- Subscription creation.
- Renewal.
- Cancellation.
- Failed payments.
- Refunds.
- Transaction history.
- Invoices.
- Webhooks.

## 15.2 Payment Security

- Server-side payment verification.
- Webhook signature validation.
- Idempotency.
- Transaction logging.
- Duplicate-event handling.
- No storage of card information.
- Secure API key management.

A frontend redirect must never be treated as proof of successful payment.

## 15.3 Subscription States

- Pending.
- Active.
- Past Due.
- Suspended.
- Cancelled.
- Expired.
- Refunded.

---

# PART 16 — NOTIFICATIONS AND AUTOMATION

## 16.1 Email

Support notifications for:

- Registration.
- Email verification.
- Claim submission.
- Claim status.
- Document requests.
- Verification results.
- Profile changes.
- Institution changes.
- Payment confirmation.
- Subscription renewals.
- Password recovery.
- Security alerts.

## 16.2 WhatsApp

Future integration for appropriate transactional communication.

Examples:
- Claim acknowledgement.
- Verification update.
- Support acknowledgement.
- Document request.

Respect consent and applicable messaging rules.

## 16.3 n8n

Use n8n for operational automation where useful.

Potential workflows:

- New claim notification.
- Reviewer assignment.
- Pending claim reminders.
- Institution onboarding.
- Support assignment.
- Subscription expiry reminders.
- Backup monitoring.
- Security alerts.

Critical professional verification decisions must remain human-controlled.

---

# PART 17 — HEALTHCARE COMPLIANCE AND TRUST

Compliance must be built into the application architecture.

## 17.1 Professional Categories

Each professional category must have its own compliance configuration.

Do not assume that the rules governing registered medical practitioners automatically apply identically to every healthcare professional.

## 17.2 Advertising Restrictions

Do not implement:

- Paid doctor search rankings.
- Paid patient referrals.
- Patient acquisition commissions.
- Fake ratings.
- Paid patient endorsements.
- Misleading medical claims.
- Unverified clinical claims.
- Guaranteed patient outcomes.

## 17.3 Institutional Communication

Institutional factual communication must be distinguished from promotional advertising.

Campaigns must be reviewed against applicable professional, healthcare, consumer and platform requirements.

## 17.4 AI Governance

AI can assist with:

- Data formatting.
- Duplicate detection.
- Missing-field detection.
- Factual consistency checks.
- Grammar.
- Document classification.
- Administrative summaries.

AI must not independently:

- Verify professional qualifications.
- Approve professional accounts.
- Invent credentials.
- Diagnose patients.
- Recommend treatments.
- Generate fabricated testimonials.
- Publish unreviewed healthcare claims.

## 17.5 Medical Content

Healthcare educational content must:

- Have identifiable authorship.
- Have appropriate qualified medical review.
- Use reliable sources.
- Have review and update dates.
- Avoid misleading treatment promises.
- Include appropriate disclaimers.

## 17.6 Reviews and Ratings

Do not introduce a doctor-rating or testimonial product in the MVP.

---

# PART 18 — TECHNICAL ARCHITECTURE

## 18.1 Approved Stack

Frontend:
- Next.js.
- React.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.

Backend:
- Node.js LTS.
- NestJS.
- TypeScript.
- REST API initially.

Database:
- PostgreSQL.
- Prisma ORM.

Infrastructure:
- Docker.
- Docker Compose for local development.
- Nginx or managed reverse proxy.
- Redis when required.
- Private object storage.

Integrations:
- Razorpay.
- Email provider.
- WhatsApp Business integration.
- n8n.

## 18.2 Architecture Model

Use a modular monolith.

Do not start with microservices.

The frontend and backend must be logically separate applications within one monorepo.

The backend must contain independently organised business modules.

## 18.3 Monorepo Structure

```text
doctordm/
│
├── CLAUDE.md
├── PRD.md
├── README.md
├── CHANGELOG.md
├── package.json
├── pnpm-workspace.yaml
├── docker-compose.yml
├── .env.example
│
├── apps/
│   ├── web/
│   │   ├── app/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── lib/
│   │   └── public/
│   │
│   └── api/
│       ├── src/
│       │   ├── auth/
│       │   ├── users/
│       │   ├── professionals/
│       │   ├── institutions/
│       │   ├── specialties/
│       │   ├── locations/
│       │   ├── claims/
│       │   ├── verification/
│       │   ├── subscriptions/
│       │   ├── payments/
│       │   ├── notifications/
│       │   ├── compliance/
│       │   ├── audit/
│       │   └── common/
│       └── test/
│
├── packages/
│   ├── database/
│   ├── shared/
│   ├── validation/
│   └── ui/
│
├── docs/
├── scripts/
└── tests/
```

Claude may refine this structure but must document any architectural changes.

## 18.4 API Design

Base URL:

/api/v1/

Initial API modules:

- /auth
- /users
- /professionals
- /institutions
- /specialties
- /locations
- /claims
- /verification
- /profile-changes
- /subscriptions
- /payments
- /notifications
- /support
- /admin
- /compliance

Requirements:

- Versioned APIs.
- DTO validation.
- Authentication.
- Role permissions.
- Rate limiting.
- Structured error responses.
- Logging.
- Swagger documentation.

## 18.5 Database Principles

- Use PostgreSQL.
- Use UUID primary keys for core entities.
- Use foreign keys.
- Add appropriate indexes.
- Use database migrations.
- Apply transactions to multi-step critical operations.
- Enforce unique constraints.
- Track created_at and updated_at.
- Use soft deletion where appropriate.
- Maintain audit history.

Do not store the entire application data in JSON columns.

JSONB may be used for genuinely flexible metadata where justified.

---

# PART 19 — DATABASE SCHEMA

The initial relational model should include the following entities.

## 19.1 Identity and Access

users
roles
permissions
user_roles
sessions
login_events

## 19.2 Professional Information

professionals
professional_categories
qualifications
professional_qualifications
professional_registrations
specialties
professional_specialties

## 19.3 Institutions

institutions
institution_branches
departments
facilities
institution_departments
professional_institutions

## 19.4 Locations

countries
states
cities
localities
addresses

## 19.5 Verification

claims
claim_documents
verification_records
verification_sources
verification_events
profile_change_requests

## 19.6 Subscriptions

products
plans
subscriptions
payments
invoices
payment_webhook_events

## 19.7 Content

articles
article_authors
article_reviewers
article_sources
categories

## 19.8 Governance

audit_logs
consent_records
privacy_requests
support_tickets
notifications
system_settings

## 19.9 Important Relationship Rules

One user may manage multiple authorised professional or institution accounts.

One professional may have multiple qualifications.

One professional may have multiple specialties.

One professional may work at multiple institutions.

One institution may have multiple branches.

One institution may have multiple departments.

One claim must be associated with the relevant professional or institution record.

One verification record must retain its source and reviewer.

One subscription must be associated with an account and a specific product.

## 19.10 Data Integrity

Enforce:
- Unique registration identifiers within the appropriate authority and jurisdiction.
- Unique account emails.
- Valid professional-institution relationships.
- Valid foreign keys.
- Consistent subscription status.
- Valid verification transitions.

Do not assume registration numbers are globally unique across all professional categories.

---

# PART 20 — SECURITY AND PRIVACY

## 20.1 Security Requirements

- HTTPS.
- Secure authentication.
- Password hashing.
- Role-based access control.
- Input validation.
- Output encoding.
- SQL injection protection.
- XSS protection.
- CSRF protection where applicable.
- Rate limiting.
- File validation.
- Private document storage.
- Secure headers.
- Audit logging.
- Backup encryption.
- Database access restrictions.

## 20.2 Privacy

- Data minimisation.
- Transparent privacy notices.
- Lawful processing basis.
- Consent management where applicable.
- Data correction requests.
- Data access requests.
- Account closure.
- Retention schedules.
- Document deletion.
- Data breach procedures.

## 20.3 Patient Data

The MVP must not collect or store patient medical records.

No prescriptions, clinical histories, clinical photographs or detailed patient health information.

Any future patient-facing account or clinical workflow must receive a separate privacy and security design review.

## 20.4 Regulatory References

Assess the following, as applicable at the time of launch:

- Digital Personal Data Protection Act, 2023.
- Digital Personal Data Protection Rules, 2025.
- Applicable commencement notifications.
- Information Technology Act and applicable rules.
- National Medical Commission regulations.
- Relevant professional council regulations.
- Consumer protection requirements.
- CERT-In requirements where applicable.
- State healthcare establishment requirements.

A qualified Indian healthcare regulatory and privacy lawyer must approve the applicable operating model and public policies.

---

# PART 21 — SEO AND AI SEARCH

## 21.1 SEO Strategy

The public platform must be search-engine-friendly from day one.

Use Next.js server rendering for indexable public pages.

## 21.2 SEO Requirements

- Dynamic title tags.
- Meta descriptions.
- Canonical URLs.
- XML sitemaps.
- Robots.txt.
- Breadcrumbs.
- Open Graph tags.
- Structured data.
- Internal links.
- Pagination.
- Image optimisation.
- Redirect management.
- 404 handling.

## 21.3 Structured Data

Use only appropriate structured data:

- Organization.
- Person.
- MedicalOrganization.
- LocalBusiness.
- Article.
- BreadcrumbList.
- WebSite.

Only use the schema types that accurately represent the information.

Do not create fabricated ratings or review schema.

## 21.4 AI Search

Prepare for AI search engines by maintaining:

- Structured professional entities.
- Structured institution entities.
- Accurate qualifications.
- Clear registration sources.
- Last verification dates.
- Editorial attribution.
- Medical content references.
- Accessible public information.

Avoid generating thousands of thin pages.

---

# PART 22 — ANALYTICS AND REPORTING

## 22.1 Google Analytics

Integrate GA4.

Track:

- page_view
- search_submitted
- search_results_viewed
- professional_profile_viewed
- institution_profile_viewed
- claim_started
- claim_submitted
- verification_completed
- correction_requested
- institution_claim_started
- subscription_started
- subscription_completed

Never send private verification documents, registration identifiers or sensitive form data to analytics.

## 22.2 Search Console

Monitor:

- Indexed pages.
- Organic clicks.
- Impressions.
- Search queries.
- CTR.
- Search positions.
- Sitemap status.
- Structured data errors.

## 22.3 Internal Reporting

The admin dashboard must support date-based reports for:

- New professional records.
- Claims submitted.
- Claims approved.
- Claims rejected.
- Institutions registered.
- Verification turnaround.
- Profile corrections.
- Active subscriptions.
- Revenue.
- Support resolution.

Reports must use actual database values.

---

# PART 23 — PERFORMANCE AND SCALABILITY

## 23.1 Performance Targets

- Public pages must be server-rendered where appropriate.
- Core Web Vitals targets: LCP ≤ 2.5s, INP ≤ 200ms, CLS ≤ 0.1.
- Typical initial search API response target: under 500ms under expected load.
- Efficient database indexing.
- Paginated search.
- Image optimisation.
- API rate limiting.
- Caching.
- Background jobs for slow operations.

## 23.2 Scalability

The initial architecture should support growth from thousands to hundreds of thousands of professional and institutional records without requiring an immediate architectural rewrite.

Do not promise specific concurrent-user capacity without load testing.

## 23.3 Backup

Implement:

- Automated database backups.
- Encrypted backup storage.
- Backup retention policy.
- Restoration testing.
- Application file backup.
- Disaster recovery documentation.

---

# PART 24 — TESTING AND QUALITY ASSURANCE

## 24.1 Testing Types

- Unit tests.
- Integration tests.
- API tests.
- Database tests.
- Frontend component tests.
- End-to-end tests.
- Security tests.
- Performance tests.
- Mobile responsiveness tests.

## 24.2 Critical Test Scenarios

1. Professional registration.
2. Email verification.
3. Professional claim submission.
4. Private document upload.
5. Verification approval.
6. Verification rejection.
7. Profile correction.
8. Institution registration.
9. Institution ownership verification.
10. Multi-location institution management.
11. Role permission isolation.
12. Search.
13. Duplicate profile handling.
14. Subscription creation.
15. Payment confirmation.
16. Duplicate payment webhook.
17. Refund.
18. Account deletion request.
19. Admin audit logging.
20. Mobile claim workflow.

## 24.3 Security Acceptance

No unresolved critical or high-severity vulnerabilities may remain at production launch.

All sensitive access must be tested with users of different roles.

---

# PART 25 — DEVELOPMENT ROADMAP

Development must be divided into milestones.

## MILESTONE 0 — ENVIRONMENT AND ARCHITECTURE

Tasks:
- Inspect project folder.
- Read PRD.
- Check installed development tools.
- Set up Git.
- Establish Node.js environment.
- Configure package manager.
- Set up monorepo.
- Configure Docker Compose.
- Establish PostgreSQL.
- Configure Prisma.
- Create project documentation.
- Prepare architecture diagrams.

Deliverable:
A working development foundation.

## MILESTONE 1 — BRAND AND PUBLIC WEBSITE

Tasks:
- Design system.
- Header and footer.
- Homepage.
- Main navigation.
- Search interface.
- Professional directory layout.
- Institution directory layout.
- Public information pages.
- Mobile responsive components.

Deliverable:
A fully navigable public website using clearly labelled sample records only in development.

## MILESTONE 2 — DATABASE AND DIRECTORY ENGINE

Tasks:
- Professional schema.
- Institution schema.
- Specialty taxonomy.
- Location taxonomy.
- Professional CRUD.
- Institution CRUD.
- Search API.
- Filters.
- Pagination.
- Profile pages.
- Institution pages.

Deliverable:
Functional directory.

## MILESTONE 3 — AUTHENTICATION

Tasks:
- Registration.
- Login.
- Email verification.
- Password reset.
- Session management.
- Roles.
- Permissions.
- Account settings.

Deliverable:
Secure user account system.

## MILESTONE 4 — CLAIM AND VERIFICATION

Tasks:
- Claim form.
- Claim reference.
- Document upload.
- Private storage.
- Reviewer dashboard.
- Verification status.
- Approval/rejection.
- Email notifications.
- Audit logs.

Deliverable:
Working professional verification system.

## MILESTONE 5 — DASHBOARDS

Tasks:
- Professional dashboard.
- Institution dashboard.
- Profile changes.
- Institution branches.
- Department management.
- Support requests.
- Admin dashboard.

Deliverable:
Complete role-based management platform.

## MILESTONE 6 — COMMERCIAL INFRASTRUCTURE

Tasks:
- Product catalogue.
- SaaS plans.
- Razorpay.
- Subscription management.
- Invoice generation.
- Renewal workflows.
- Finance dashboard.

Deliverable:
Approved software monetisation.

## MILESTONE 7 — SEO AND AUTOMATION

Tasks:
- Metadata.
- Sitemaps.
- Structured data.
- Search Console.
- GA4.
- Email automation.
- WhatsApp support notifications.
- n8n workflows.

Deliverable:
Acquisition and operational infrastructure.

## MILESTONE 8 — SECURITY AND PRODUCTION

Tasks:
- Security audit.
- Penetration testing.
- Performance testing.
- Backup testing.
- Privacy review.
- Legal review.
- Deployment.
- DNS and SSL.
- Monitoring.
- Launch.

Deliverable:
Production-ready DoctorDM.

---

# PART 26 — MVP ACCEPTANCE CRITERIA

The first public release must include:

| Feature | Requirement |
|---|---|
| Homepage | Complete and responsive |
| Doctor search | Functional |
| Specialty search | Functional |
| Location search | Functional |
| Doctor profiles | Database-driven |
| Clinic directory | Functional |
| Hospital directory | Functional |
| Professional registration | Functional |
| Profile claiming | Functional |
| Document upload | Secure |
| Verification | Admin controlled |
| Professional dashboard | Functional |
| Institution claiming | Functional |
| Admin dashboard | Functional |
| Search filters | Functional |
| SEO | Configured |
| Privacy policies | Approved |
| Security | Tested |
| Analytics | Integrated |
| Backups | Automated and tested |

Subscription payments may be introduced after the core platform is stable.

---

# PART 27 — SUCCESS METRICS

## Platform Growth

- Total professional records.
- Total verified records.
- Total claimed records.
- Total institutional records.
- City coverage.
- Specialty coverage.

## Platform Quality

- Duplicate rate.
- Inaccurate record reports.
- Verification turnaround.
- Correction resolution time.
- Data freshness.
- Security incidents.

## Commercial Performance

- Active subscriptions.
- Institutional software clients.
- Monthly recurring revenue.
- Annual recurring revenue.
- Subscription renewal.
- Churn.
- Revenue per account.

## Organic Growth

- Organic impressions.
- Organic clicks.
- Indexed profiles.
- Indexed institutional pages.
- Search visibility.
- Branded and non-branded traffic.

Do not use guaranteed patient leads or paid search position as product success metrics.

---

# PART 28 — FUTURE PRODUCT ROADMAP

These are future possibilities, not MVP commitments.

## Phase 2 — Advanced Professional Management

- Multiple practice management.
- Credential expiry reminders.
- Document vault enhancements.
- Advanced account reporting.
- Institutional team permissions.

## Phase 3 — Institutional Technology

- Advanced clinic information management.
- Hospital CMS.
- Multi-branch management.
- Administrative workflows.
- Secure enquiry management.
- Third-party system integrations.

## Phase 4 — Healthcare Ecosystem

Subject to separate regulatory and security reviews:

- Patient accounts.
- Appointment administration.
- Healthcare communication tools.
- Additional institutional integrations.
- Healthcare information APIs.
- Multilingual discovery.
- International expansion.

Any feature involving patient health data must receive a separate security and privacy architecture before development.

---

# PART 29 — CLAUDE CODE PROJECT INSTRUCTIONS

Claude Code must treat this PRD as the master product specification.

## 29.1 Role

Act as:

- Principal software architect.
- Senior Node.js engineer.
- Senior Next.js engineer.
- PostgreSQL database architect.
- UX engineer.
- Security engineer.
- QA engineer.

## 29.2 Rules

1. Read the complete PRD before coding.
2. Inspect the actual project folder.
3. Use Node.js and TypeScript.
4. Use Next.js and NestJS.
5. Use PostgreSQL and Prisma.
6. Build a modular monolith.
7. Do not use WordPress for core platform functionality.
8. Preserve a clean separation of frontend and backend.
9. Use version-controlled migrations.
10. Maintain documentation.
11. Test every module.
12. Never hardcode credentials.
13. Never expose private documents.
14. Never fabricate professional records.
15. Never bypass verification.
16. Never introduce paid doctor rankings.
17. Never implement patient referral commissions.
18. Do not make production changes without approval.
19. Maintain an implementation changelog.
20. Report incomplete work honestly.

## 29.3 Required Project Files

Create:

- CLAUDE.md
- README.md
- CHANGELOG.md
- docs/architecture.md
- docs/database-schema.md
- docs/api-specification.md
- docs/compliance-matrix.md
- docs/security.md
- docs/testing.md
- docs/deployment.md

## 29.4 Development Method

For every milestone:

1. Review the requirements.
2. Inspect existing code.
3. Explain the proposed implementation.
4. Implement.
5. Test.
6. Review security.
7. Update documentation.
8. Report completion.
9. Obtain approval for major scope or architecture changes.

Do not attempt to build the entire application in one operation.

---

# PART 30 — FINAL PRODUCT DEFINITION

DoctorDM is a custom-built healthcare discovery and professional information management platform owned by Psyber Technologies.

It will combine:

- Public healthcare discovery.
- Professional profile claiming.
- Professional verification.
- Institution management.
- Professional dashboards.
- Institutional dashboards.
- Administrative operations.
- Software subscriptions.
- Technology integrations.
- Search-engine visibility.
- Automation infrastructure.

It will be built using:

**Next.js + React + Node.js + NestJS + TypeScript + PostgreSQL + Prisma.**

It will operate independently from WordPress.

The platform must be designed for long-term scalability, security, maintainability and regulatory compliance.

## THE PRODUCT PRINCIPLE

**DoctorDM — Trusted Healthcare Discovery. Smarter Professional Management. Better Digital Infrastructure.**

---

**DOCUMENT CONTROL**

Owner: Psyber Technologies  
Product: DoctorDM 2.0  
Version: 2.0  
Status: Master Product Requirements Document  
Implementation: Claude Code  
Approval authority: Psyber Technologies Product Owner

Any changes to scope, database architecture, monetisation, security or compliance must be documented and approved before implementation.




2. How I recommend organising your Claude project
Put these files inside the folder you have created:
doctordm/

PRD.md
This document

CLAUDE.md

Development instructions

README.md

Setup and architecture

CHANGELOG.md

Development history

docs/

Technical specifications

apps/

Next.js and NestJS applications

packages/

Shared libraries and database