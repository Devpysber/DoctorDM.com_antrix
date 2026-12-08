# Changelog

All notable changes to DoctorDM 2.0 are recorded here.
Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow milestones until the first release.

## [Unreleased] — Milestone 0: environment and architecture

### Added

- `PRD.md` (master product requirements, v2.0, 8 Dec 2026) and `CLAUDE.md` (permanent development rules).
- pnpm + Turborepo monorepo with shared TypeScript, ESLint and Prettier configuration (`packages/config`).
- `packages/shared`: claim statuses and transitions (PRD 7.5), claim reference format (PRD 7.6), verification labels and derivation (PRD 6.4), staff and account roles.
- `packages/validation`: Zod schemas for claims, search and pagination; normalisers for registration numbers, Indian mobiles, emails and slugs.
