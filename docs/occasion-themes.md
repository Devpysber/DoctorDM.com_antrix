# Occasion themes

Admin → Website → **Occasion theme** (`/admin/occasions/`, permission `settings.manage`) gives the public
site a festive look for an occasion, either now (**Apply now**) or on a schedule.

## What a theme changes

Only the look, and only on public pages: colours (`--primary`, `--primary-soft`, `--ring`, `--accent`),
a greeting strip above the header, short decorations (twinkling lights and a one-minute shower of snow,
diyas, colours…, once per visit, hidden for `prefers-reduced-motion`), an emoji badge on the logo and a
banner on the home, Find a Doctor, Clinics and Hospitals pages. Dashboards and account pages get the strip,
decorations and badge only when "Also theme the dashboards" is on. Staff pages (`/admin`, `/__staging`) never
change. Listings, phone-number gating, search order and forms are never touched.

## How the schedule fills itself

- Catalogue and date maths: `packages/shared/src/occasions.ts` (pure, used by API and web, unit tested).
- Fixed occasions (Christmas, Republic Day, Doctors' Day…) repeat on the same days every year.
- Moving festivals (Holi, Eid, Ganesh Chaturthi, Onam, Navratri/Dussehra, Diwali) use the festival day in
  `MOVING_DATES` and run `before`/`after` days around it.
- Days are India calendar days: a theme is on from 00:00 IST on its first day to 23:59 IST on its last.
- **Apply now** wins over the schedule until the end of that occasion's current window (or 7 days).
  **Back to normal look** ends Apply now, or switches the scheduled theme off until its window ends.
- When windows overlap, the one that started last wins.
- The web app caches the settings for 60 seconds, so changes reach visitors within a minute.

### Yearly upkeep (every December)

Add next year's dates to `MOVING_DATES` (check a government holiday list and drikpanchang.com; Eid in
India is usually a day after Saudi Arabia). Until you do, the admin page shows a warning and staff can add
those dates with **+ Schedule**.

## Data

- Settings: `system_settings` key `site.occasion-theme` (validated by `occasionSettingsSchema`).
  Every change is written to `audit_logs` as `settings.occasion_*`.
- Counts: `occasion_stats_daily` via `POST /api/v1/occasions/track` (same-origin, bots ignored, only the
  live occasion is counted, no identifiers).

## API

| Method       | Path                             | Notes                                                       |
| ------------ | -------------------------------- | ----------------------------------------------------------- |
| GET          | `/admin/occasions`               | Overview: live theme, cards, schedule, stats, missing dates |
| PUT          | `/admin/occasions/options`       | `{ autoSchedule, parts }`                                   |
| PUT          | `/admin/occasions/:key/text`     | `{ greeting, banner }` (empty = default text)               |
| POST         | `/admin/occasions/:key/apply`    | Apply now                                                   |
| POST         | `/admin/occasions/normal`        | Back to normal look                                         |
| POST         | `/admin/occasions/:key/schedule` | `{ from, to }` extra dates                                  |
| PUT / DELETE | `/admin/occasions/schedule/:id`  | Change dates / remove (`key:year` or added row id)          |
| GET          | `/admin/occasions/preview/:key`  | Theme for the signed-in staff member's preview              |
| POST         | `/occasions/track`               | Public beacon `{ key, event: view \| tap \| lead, part? }`  |
