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
Profiles now do this, and can show Google reviews live from the Places API: see `docs/google-reviews.md`.

## Undoing an import

```sql
-- Institutions created by one batch (nothing else references them yet)
DELETE FROM institutions WHERE id IN (
  SELECT institution_id FROM import_rows WHERE batch_id = '<batch id>' AND outcome = 'CREATED');
DELETE FROM import_batches WHERE id = '<batch id>';
```
