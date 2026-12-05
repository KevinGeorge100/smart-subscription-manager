# Local transaction analytics ETL

This optional ETL processes a user-authorized CSV or JSON export into a separate SQLite or PostgreSQL database. It is not part of the hosted Next.js/Firebase request path, does not upload exports, and does not populate dashboard records. No real dataset is included, so it produces no personal-spend finding.

## Schema and classification

`schema.sql` separates users, merchants, receipts, transactions, recurring candidates, and dated exchange rates. Foreign keys and uniqueness constraints enforce ownership and deterministic deduplication. The recurring classifier flags the same merchant, currency, and amount in at least two distinct months. It records a monthly/yearly cadence only when the dates support that estimate; otherwise the cadence is `unknown`. Candidates need human review and are not proof of an active subscription.

## Import

CSV requires `date,merchant,amount,currency`; optional columns include `receipt_id` and `transaction_id`. JSON accepts a record, array, `{ "transactions": [...] }`, or `{ "receipts": [...] }` with transaction/item arrays. ISO dates/timestamps and the legacy day-first date formats are normalized; timestamps without a timezone are interpreted as UTC. Amounts are stored as integer minor units. The required opaque `--user-id` scopes records without creating fake profiles or storing email addresses.

INR rows use an identity exchange rate. Other currencies require a user-supplied, dated FX JSON file; the importer rejects a row when no matching rate exists rather than guessing. FX rows use `currency`, `date`, `inr_per_unit`, and `source` (for example `[ {"currency":"USD","date":"2026-01-10","inr_per_unit":"86.25","source":"authorized-export"} ]`). The applied rate and source are stored in `exchange_rates`.

```bash
python -m pip install -r analytics-etl/requirements.txt
python analytics-etl/pipeline.py --input private-transactions.csv --user-id local-owner-01 --db private-data/analytics.sqlite
```

For PostgreSQL, set `DATABASE_URL=postgresql://...` and omit `--db`. Keep the URI, export, FX file, and database private. The SQL in `queries.sql` uses named parameters (`:user_id`, `:threshold_ratio`, `:cutoff_date`); bind them through a database driver. High-spend months use an explicit 25% default threshold when queried. Low-activity candidates are those whose last observed transaction predates the supplied cutoff.

## Tests

```bash
pytest analytics-etl/tests
```

Tests use synthetic rows and temporary SQLite databases. They do not claim real-user savings or spending results.
