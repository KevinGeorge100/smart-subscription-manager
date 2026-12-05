# Spend Analytics Project Plan

## Outcome

Make the personal-spend analysis in the SubZero project reproducible from user-provided transaction data, while keeping the existing Firebase subscription product as the production application.

## Working method

Use a lightweight RFC and milestone workflow: document scope and decisions before implementation, deliver one independently reviewable milestone at a time, define acceptance checks, and attach test/build evidence. This borrows common engineering practices (written proposals, staged delivery, and verification); it is not a claim that this repository follows Meta's internal process.

## Scope and non-goals

- Accept an explicit CSV export of transaction/receipt records; never scan arbitrary local files or upload data automatically.
- Normalize and deduplicate rows into a local SQLite relational model, then provide reproducible monthly-spend queries.
- Do not fabricate personal transactions or infer an actual savings amount without a supplied dataset.
- Do not replace Firestore or change the hosted app's data path in this initiative. Any production import UI/API requires a separately reviewed design for consent, access controls, retention, and deployment.

## Milestones

1. **Audit and project brief** — map each resume claim to source evidence and record scope. Done: this document and the audit in the current Codex task.
2. **Local transaction ETL** — define an import contract, validation/cleaning, deduplication, and a CLI with automated tests. Done: valid rows load idempotently; malformed rows are rejected individually; summary prints aggregate counts only.
3. **Relational model and analysis** — add a documented 3NF SQLite schema linking receipts, merchants, categories, and transactions; add queries for monthly totals and unusually high months. Done: foreign keys are enabled, totals remain grouped by currency, and high months use a documented 25% threshold over the same-currency monthly average.
4. **Evidence against real data** — run against a user-provided anonymized export, inspect rejected/duplicate counts, and report findings with the date range and method. The roughly ₹1,200/month statement remains unverified until this milestone.
5. **Closeout** — update architecture/project docs, run relevant checks, and decide whether app integration is warranted.

## Audit of the supplied project claims

| Claim | Repository evidence / status |
| --- | --- |
| Python/SQL cleaning of personal transactions and a ₹1,200/month finding | The reusable local pipeline now exists. No personal CSV is present, so the claimed row count, cleanup results, and savings finding are not verified. |
| 3NF receipt/transaction database and high-spend-month query | Implemented for the offline SQLite analysis path, with category rules and recurring-charge candidates for review. The hosted app still uses Firestore and has no transaction CSV import screen. |
| Firebase/Gmail/AI receipt discovery | Already implemented: Gmail read-only OAuth, Gemini extraction, Firestore subscription persistence, and real-time dashboard listeners. The separate spending-insight function is heuristic/rule-based, despite AI-oriented names/comments. |
| CI, health checks, Docker, authenticated schedules | Already implemented in GitHub Actions, `/api/health`, Docker files, and Vercel cron routes. |

## Risks and decisions

- CSV formats vary. The first importer uses a small explicit header contract and fails clearly on unsupported formats rather than guessing silently.
- Composite deduplication can merge two legitimately identical same-day transactions. Prefer a source transaction ID; otherwise use a deterministic receipt/merchant/date/amount/currency key and document the limitation.
- Receipt data is sensitive. The importer runs locally, does not log row contents, and should use a private database path excluded from Git.
