# User flows

Flows from PRD parts 5–8, as they map onto the data model. Screens are built in later milestones.

## 1. Patient finds a professional (public, no login)

1. Search by name, specialty, city/locality or "near me" (PostGIS distance).
2. Results are ordered by relevance, distance or name only. No paid placement.
3. Profile shows: name, category, qualifications, registrations (authority + number), affiliations by branch,
   the derived verification label, **what was checked and when**, and the standard disclaimer.
4. "Report incorrect information" opens `/report/` and creates a `privacy_requests` row (no login needed; rate limited); staff answer it on `/admin/requests/`.

## 2. Professional claims a profile

```
DRAFT → SUBMITTED → PENDING_CONTACT_VERIFICATION → AWAITING_DOCUMENTS → UNDER_REVIEW
                                                                 ↘ ADDITIONAL_INFORMATION_REQUIRED ↗
UNDER_REVIEW → APPROVED | REJECTED        APPROVED ⇄ SUSPENDED        any pre-decision state → WITHDRAWN
```

1. Find own profile → "Claim this profile". Not listed → `/claim-profile/new/` (new-listing application): the
   same steps below, plus category, specialty and qualifications. The new profile stays hidden until approved,
   and a degree certificate is required as well. `/professionals/` explains the three steps (account, verify,
   go live), modelled on the Practo doctor onboarding page but on the web with no app.
2. Create account (email + password) and accept the declaration and privacy notice (timestamps stored on the claim).
3. Verify email/mobile with a one-time code → `contact_verified_at`.
4. Upload registration certificate and ID (PDF/JPEG/PNG, ≤ 10 MB, private storage, virus scan).
5. Staff review compares the submission with the official register; each check is a `verification_records` row.
6. On `APPROVED`, in one transaction: create the `OWNER` access row, set `is_claimed`, re-derive the label,
   append `verification_events` and `audit_logs`. On `REJECTED`, the reason is recorded and the claimant is told.
7. Documents are deleted after the retention period (`delete_after`).
8. After approval the dashboard shows a "Get your profile ready for patients" checklist (title, introduction,
   qualifications, practice location, hours). The doctor can also say they consult online (video, phone, chat)
   and link their own booking page; DoctorDM never hosts, arranges or charges for consultations.

## 3. Institution claims a listing

Same state machine with `type = INSTITUTION`.

1. The representative finds the listing on `/claim-profile/#clinic` or from "Claim this listing" on the public page,
   and opens `/claim-profile/clinic/{slug}/`.
2. They enter name, designation, official email, mobile and registration details, and confirm their authority.
3. They verify the official email with a code, then upload an authorisation letter, the establishment registration
   and a photo ID.
4. Staff review it at `/admin/claims/{reference}/`, check the ABDM Health Facility Registry or the state register,
   and record what matched. Approval creates an `institution_account_users` `OWNER` row and opens
   `/dashboard/institution/`.

Inviting `ADMIN`/`EDITOR` users (optionally limited to one branch) is supported by the data model and the API's
permission checks; the invitation screen is a follow-up.

### Clinic dashboard

- Profile tips: a completeness checklist (description, timings, phone, departments, facilities, doctors, registration,
  website).
- Applied at once and audited: description, website, per-location phone, email and opening hours, departments and
  facilities.
- Doctors: confirm or decline doctors who ask to be listed; ask a doctor to confirm; remove a doctor who left. A link is
  public only when both sides have agreed.
- Reviewed by staff: listing name, new registration numbers, address corrections.
- Not offered, by design: patient reviews, ratings or testimonials, paid placement, consultations and patient records.

## 4. Account holder edits a profile

- Low-risk fields (about, hours, photo) publish directly and are audited.
- Sensitive fields (name, registration, qualifications, affiliations) create `profile_change_requests` for staff review.
- An institution can propose an affiliation; the professional confirms it (`PROPOSED_BY_INSTITUTION → CONFIRMED`).
- A professional asking to join a claimed clinic creates `PROPOSED_BY_PROFESSIONAL`; the clinic confirms it. Requests to
  unclaimed listings go to staff review.

## 5. Staff operations

Verification queue, duplicate review and merge (`duplicate_candidates` → `record_merges`, old slugs redirected),
information reports, privacy requests. Every action needs a permission from the staff role and is audited.
