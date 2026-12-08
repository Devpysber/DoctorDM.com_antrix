# Security

## Principles

- Least privilege: staff permissions per role (`roles`, `permissions`); account access per record.
- Enforce in the API. The UI only hides what the API already forbids.
- Every privileged write is audited in append-only `audit_logs`.
- No secrets in Git. Config is validated at startup (`apps/api/src/common/config/env.ts`).

## Controls in place (Milestone 0)

| Control          | Implementation                                                                                                               |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Security headers | Helmet on the API; `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` on the web app |
| CORS             | Only `WEB_ORIGIN`                                                                                                            |
| Input validation | Zod on every request; unknown errors return a generic message                                                                |
| Rate limiting    | Global 120/min/IP baseline                                                                                                   |
| Indexing         | `noindex` everywhere unless `NEXT_PUBLIC_ALLOW_INDEXING=true`                                                                |
| Data integrity   | CHECKs, partial uniques, composite FKs, append-only triggers (see database-schema.md)                                        |
| Upload limits    | DB-level size (10 MB) and MIME allow-list on `claim_documents`                                                               |

## Planned (Milestones 2–3)

- Passwords hashed with argon2id; MFA (TOTP) mandatory for staff; session tokens stored hashed; login events logged.
- Private document storage, short-lived signed URLs, virus scan before review, `Content-Disposition: attachment`.
- OTP throttling and lockouts; claim submission throttling.
- Staff cannot grant roles to themselves (`users.manage_roles`).
- Dependency audit in CI; periodic access review of staff roles.

## Reporting a vulnerability

Email the Psyber Technologies security contact (to be published before launch). Do not open a public issue.
