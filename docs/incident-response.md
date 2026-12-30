# Data breach and security incident plan

Not legal advice. The deadlines below should be confirmed by a lawyer.

A personal data breach is any unauthorised access to, or loss, change or disclosure of, personal
data: for example a leaked database, a stolen staff login, or claim documents opened by the wrong
person.

## Who

- **Lead:** Psyber Technologies product owner. Decides, and approves every outside notice.
- **Contact for people affected:** the Grievance Officer named in `apps/web/lib/legal.ts`.

## Deadlines, counted from when we notice

| When          | What                                                                                                                 | Source                                     |
| ------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 6 hours       | Report the incident to CERT-In (<incident@cert-in.org.in>)                                                           | CERT-In Directions, 28 April 2022          |
| Without delay | Tell each affected person what happened, the likely effect, what we did, what they can do, and whom to contact       | DPDP Act s. 8(6), Rule 7, from 13 May 2027 |
| Without delay | First notice to the Data Protection Board: nature, extent, time and likely impact                                    | Rule 7, from 13 May 2027                   |
| 72 hours      | Full report to the Board: facts, cause, measures taken, who was responsible if known, and the notices sent to people | Rule 7, from 13 May 2027                   |

## Steps

1. **Contain.** Revoke the staff sessions and passwords involved, rotate the affected secrets in the
   Hostinger environment, and take the affected feature offline if needed. Do not delete anything.
2. **Preserve.** Copy `audit_logs`, `login_events` and the server logs to private storage.
3. **Assess.** Which tables and how many people? Were claim documents (identity proofs) involved?
4. **Notify** within the deadlines above. No outside notice goes out without the product owner.
5. **Fix and record.** Write down the cause, the fix and the dates of every notice. Keep the record
   for at least one year.
