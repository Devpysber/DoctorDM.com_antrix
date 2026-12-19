# Refer-a-friend

Members invite doctors, clinics, hospitals and friends to DoctorDM with a personal link and a
prewritten message, shared in one tap. Invites are tracked from the link visit to sign-up to
verification, and only verified invites earn anything.

## Compliance rules (do not change without legal review)

- **Professionals and institutions earn only for inviting peers** (other doctors, clinics and
  hospitals) who are then verified. Patients they bring in earn them nothing: NMC conduct rules
  bar inducements for patient referrals, and CLAUDE.md rule 4 bars referral commissions.
- **Patients earn points and badges only.** Points have no cash value, cannot be exchanged for
  money and are never linked to booking or paying for care.
- **Rewards are DoctorDM services, never cash.** Free Pro months are software; Pro never changes
  search order or verification labels. "Featured placement" is not offered as a reward because
  it would change search order.
- The leaderboard shows only "Dr. Anil S."-style names to signed-in members, and members can hide
  themselves.

## Flow

1. A member opens `/account/invite/` (or `/invite`). Their 8-character code is created
   (`referral_codes`). They pick who they are inviting (doctor, clinic or hospital, friend), can
   edit the message, and share through WhatsApp (`wa.me`), the device share sheet
   (`navigator.share`), SMS, email or copy. Each tap is counted (`POST /referrals/share`).
2. The link is `/r/CODE/?to=doctor|clinic&c=<channel>`. That page calls `POST /referrals/click`,
   which counts the visit (`referral_clicks_daily`, bots excluded) and sets the httpOnly
   `ddm_ref` cookie (30 days; never for visitors already signed in, never overwriting an earlier
   invite), then lands on For doctors, For clinics or a sign-up page for friends.
3. Sign-up (`POST /auth/register`) reads the cookie and creates a `referrals` row (SIGNED_UP).
4. It becomes QUALIFIED when the invited account is verified: email confirmed for members, a claim
   or new-listing application approved for professionals and institutions (a member referral is
   upgraded to a peer referral at approval).
5. Rewards are worked out for the referrer (`ReferralsService.evaluate`): Pro-month milestones for
   professionals and institutions (PENDING for staff, unless "switch on without a staff check" is
   set), points for patient members (granted at once). Each rule pays once.

## Anti-abuse

An invite is held for staff (HELD, "Needs a check") when:

- the invited mailbox is the referrer's own (Gmail dots and `+tags` collapsed);
- it signed up from the referrer's last login network, or more than N sign-ups came from one network
  on the same link in 24 hours (default 3);
- the phone on the approved claim already counted for another invite, or is the referrer's own;
- the referrer already has more than N verified invites in 24 hours (default 10).

The same mailbox is never recorded twice, and an account can only be referred once. Endpoints are
rate limited. Staff can count or reject any invite; rejecting removes the points it earned.

## Admin

- `/admin/referrals/`: funnel totals, invites by status, hold reason, both people with their listing
  and CRM prospect.
- `/admin/referrals/rewards/`: switch on or revoke Pro months (creates or extends the account's Pro
  subscription; revoking shortens it again).
- `/admin/referrals/settings/`: programme on/off, milestones, points, ranks, leaderboard, limits and
  the three prewritten messages (`{link}` required).

All need `referrals.manage`. Every status change is in `audit_logs`.

## Sales CRM

Referred businesses become leads: when an invited professional or institution is approved, its CRM
prospect gets a system activity ("Joined DoctorDM through a referral from …: a good moment to offer
ads and marketing services") and the referrer's own listing gets "Referred …". A professional's or
institution's first share also logs "Started inviting peers". The referrals admin list links each
person to their CRM prospect.

## Defaults

| Setting                              | Default                                     |
| ------------------------------------ | ------------------------------------------- |
| Pro months for verified colleagues   | 1 at 1, 3 at 3, 12 at 10                    |
| Points per verified friend (members) | 100                                         |
| Ranks                                | Bronze 1, Silver 3, Gold 5, Platinum 10     |
| Staff check before Pro months go on  | Yes                                         |
| Limits                               | 10 verified invites/day, 3 sign-ups/network |

Rewards are placeholders until the product owner decides them; staff can change them at any time.
