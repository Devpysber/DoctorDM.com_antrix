# Deployment

**Nothing is deployed yet.** No change goes to production, and the live doctordm.com WordPress site is not touched,
without written approval from the product owner (`CLAUDE.md` rule 8).

## Environments

| Environment | Purpose                             | Data                                         | Indexing |
| ----------- | ----------------------------------- | -------------------------------------------- | -------- |
| Local       | Development                         | `[SAMPLE]` seed only                         | off      |
| CI          | Tests on every pull request         | fresh test DB, `[SAMPLE]` seed               | n/a      |
| Staging     | Review before release, behind login | `[SAMPLE]` + approved imports                | off      |
| Production  | Public                              | real, verified records only; seed never runs | on       |

## Target topology (to be approved)

- Web: Next.js on a Node host (or Vercel), API: NestJS container, both behind HTTPS.
- PostgreSQL 16 + PostGIS managed instance with daily backups and point-in-time recovery, in India.
- Private S3-compatible bucket for claim documents (no public access, signed URLs only).
- Transactional email over SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `MAIL_REPLY_TO`); doctordm.com uses the Hostinger mailbox noreply@doctordm.com on smtp.hostinger.com:465. SMS/WhatsApp OTP provider still to be chosen.
- Secrets in the host's secret manager; never in Git.

## Release steps (draft)

1. CI green on `main` (lint, typecheck, unit, integration).
2. `prisma migrate deploy` against the target database (never `migrate dev` or `reset` outside local).
3. Deploy API, then web. Smoke-test `/api/v1/health`.
4. Old-site URL redirects (`slug_redirects` and a redirect map) go live with the switchover, after approval.

## Migration from the old site

The current WordPress site is used only to understand content and URLs. A separate, approved milestone will export
its listings, match them to verified records, and map old URLs to new ones (301) to preserve useful SEO.
