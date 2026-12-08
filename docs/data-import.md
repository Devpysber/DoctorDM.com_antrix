# Importing directory data

The directory must never contain invented records (CLAUDE.md rule 2). Real records arrive through
imports that keep their source, can be audited row by row and can be reversed. This document covers
the listing importer in `packages/database/import/`.

## What it accepts

| Format                 | Recognised by                                                   | Data source code             |
| ---------------------- | --------------------------------------------------------------- | ---------------------------- |
| Google Maps export CSV | columns `Keyword`, `Company name`, `Address` (+ optional `Cid`) | `GOOGLE_MAPS_LISTING_EXPORT` |
| Bing Maps export XLSX  | columns `ID`, `Name`, `Address`, `Bing Maps URL`, `Category`    | `BING_MAPS_LISTING_EXPORT`   |

Any other file is refused before a row is read. That is deliberate: contact lists, advertising leads and
patient lists hold private individuals' data and must never enter the directory (PRD 19.9, rule 6).

## Running it

```bash
# See what would happen, write nothing
pnpm db:import -- --dry-run --report import-report.json path/to/*.csv path/to/*.xlsx

# Import (records are PUBLIC; add --hidden to keep them for staff review)
pnpm db:import -- --collected-at 2026-12-01 path/to/*.csv path/to/*.xlsx

# Make records from earlier --hidden imports public
pnpm db:import -- --publish-imported
```

Options: `--hidden` creates records as `HIDDEN` (the default is `PUBLIC`, the product owner's decision of 8 Dec 2026); `--force` re-runs a file whose exact contents were already
imported; `--collected-at` sets the collection date (default: the file's modification time). The command
refuses `NODE_ENV=production` unless `IMPORT_ALLOW_PRODUCTION=yes` is set, which needs the product owner's
written approval (rule 8).

## Rules

**Kept:** business name, institution type, address, PIN code, city, state, phone, website, coordinates
(Bing only) and the listing id.

**Never imported:** star ratings and review counts (PRD 17.6, 21.3), photos, opening-hours text, emails
scraped from websites (not "official email, where authorised", PRD 6.2), social links.

**Skipped rows** (each recorded in `import_rows.skip_reason`):

- `NOT_HEALTHCARE`: insurers, equipment suppliers, pharma brands, wellness centres, spas and salons,
  children's day care and play schools ("Day-care Clinics" searches return them), and non-health businesses (Bing category or Google search keyword, plus a name check).
- `OUTSIDE_INDIA`: DoctorDM is India-first.
- `NO_POSTAL_CODE`, `NO_CITY`, `NO_STATE`: an address the importer cannot place reliably. It never guesses.

**Normalisation:**

- Names: keyword stuffing after `|`, `•`, `—` or "- Best …" is cut ("Dr. X | Best Plastic Surgeon in
  Mumbai, …" → "Dr. X"). The original name stays in `import_rows.normalized.sourceName`.
- Phones: Indian numbers to `+91XXXXXXXXXX`; toll-free `1800` numbers kept as dialled; anything else dropped.
- Websites: first URL only, tracking parameters removed, social and directory links dropped.
- State: from the address text, else the PIN code's postal circle. City: the source's city column, else the
  address; for metro PIN blocks (Mumbai 400001–400107, Delhi 110xxx, …) the metro city, because addresses
  often end in a locality. Missing states and cities are created on demand.
- Type: from the search keyword or Bing category (hospital, dental, diagnostic, physiotherapy, home
  care/ambulance/blood bank → healthcare centre, otherwise clinic); a name containing "Hospital" or "Dental"
  wins over the keyword.
- Google `Cid` values that Excel has turned into `9.203E+18` are unusable and dropped.

**Duplicates**, in order: same listing id; same phone and PIN code; same website domain and PIN code; same
name and PIN code. A match adds a `record_sources` row and fills empty fields only; a claimed record is never
edited. A new record whose name is very similar to another in the same PIN code (trigram similarity ≥ 0.6) is
created and queued in `duplicate_candidates` for staff to merge or dismiss.

**Professionals are not created.** A map listing gives a practice name, not a person's category,
qualifications or registration. Listings named like one doctor's practice ("Dr. …") are imported as clinics
and flagged (`normalized.looksLikeIndividual`) so staff can link or create the professional once the
details are confirmed, for example through a claim.

## Before publishing imported records

The data sources' `licence_notes` record that these are third-party extractions of map listings. Google's
Maps terms restrict copying Maps content, so legal review is recommended. The product owner chose on 8 Dec 2026 to publish imported records.
Owners confirm and correct details through the claim flow. Showing a "View on Google Maps" link built from
the stored listing id is a compliant way to point visitors to ratings and reviews without copying them.

## Undoing an import

```sql
-- Institutions created by one batch (nothing else references them yet)
DELETE FROM institutions WHERE id IN (
  SELECT institution_id FROM import_rows WHERE batch_id = '<batch id>' AND outcome = 'CREATED');
DELETE FROM import_batches WHERE id = '<batch id>';
```

## Admin import wizard

Staff with the `listings.import` permission (Operations Manager, Super Administrator) import from the admin
site at **/admin/imports/**, under _Listings & claims_ in the staff sidebar. The wizard runs the same engine as
the command line (`ImportEngine` in `import/load.ts`), so every rule above applies.

1. **Upload file**: CSV or XLSX up to 20 MB and 50,000 rows, or **Google Sheet sync** (paste a sheet shared as
   "anyone with the link can view"; the API builds the `docs.google.com/…/export?format=csv` URL itself and
   contacts no other host). A sample CSV template is offered (`GET /api/v1/admin/imports/template.csv`).
   A file with a patient-data column (patient, diagnosis, prescription, Aadhaar, date of birth…) is refused.
2. **Analyze**: rows, columns, the detected source, and the columns that are always left out (ratings,
   reviews, scores, emails, photos, social links, opening hours, fees).
3. **Column mapping**: each column is mapped to a DoctorDM field or ignored. Google Maps and Bing exports and
   the template map themselves. Name and an address or PIN code are required.
4. **Duplicates & cities**: a dry run of the whole file lists rows that match existing listings (and how)
   or repeat an earlier row, and the cities found (new ones marked). Unticking a city skips its rows
   (`EXCLUDED_CITY`).
5. **Preview & confirm**: totals by type and skip reason, the first 200 rows, a required _source note_,
   "show on the public site" (default on) and "update listings that already exist".
6. **Progress**: the import runs in the API process; the page polls it. It can be stopped, and an import
   interrupted by a restart can be resumed (rows already done are kept). The uploaded file is deleted when
   the import ends.

**Import history** (`/admin/imports/history/`) lists every batch (CLI included) with who ran it, the source
note and totals, and shows every row's outcome. **All listings** (`/admin/listings/`) lists every institution
and doctor, newest first.

**Update existing listings**: off by default (existing records only gain an empty phone, website or
coordinates). When on, an unclaimed record takes the row's non-empty name, type, website, phone, street
address and coordinates; the old values go to `import_rows.previous`. Records that are claimed, under claim
or verification, or have account users are never changed, whatever the option says.

**Doctors**: a row is a doctor when its type says so, or it has a practice name, qualifications or a
registration number. The doctor's practice (practice name + address) is matched or created like any listing
and linked with affiliation status `FROM_SOURCE`. Specialties, qualifications and the registration council are
matched against reference data; anything unknown is noted on the row, never created. The category comes from
the row, else the qualification, council or specialty. Registrations are stored with status `UNKNOWN` and
degrees as `UNVERIFIED`: an import never verifies anyone. Doctors are matched by council + registration number,
else name at the same practice, else listing id. A doctor with neither a practice nor a registration number is
skipped (`NO_PRACTICE_OR_REGISTRATION`).

API (all under `/api/v1/admin/imports`, `listings.import` required): `GET /` history, `GET /fields`,
`GET /template.csv`, `POST /upload`, `GET|PUT /sheet`, `POST /sheet/sync`, `GET /:id`, `GET /:id/rows`,
`POST /:id/analyze`, `POST /:id/start`, `POST /:id/resume`, `POST /:id/cancel`; and `GET /api/v1/admin/listings`.
Upload, start, resume, cancel, completion and sheet changes are written to `audit_logs`.
