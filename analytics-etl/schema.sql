-- Portable SQLite/PostgreSQL DDL. IDs are caller-generated text keys so the
-- same schema can be used by both engines without engine-specific sequences.
CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS merchants (
    merchant_id TEXT PRIMARY KEY,
    normalized_name TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS exchange_rates (
    exchange_rate_id TEXT PRIMARY KEY,
    currency TEXT NOT NULL CHECK (length(currency) = 3),
    rate_date TEXT NOT NULL,
    rate_source TEXT NOT NULL,
    inr_per_unit NUMERIC(20, 10) NOT NULL CHECK (inr_per_unit > 0),
    UNIQUE (currency, rate_date, rate_source)
);

CREATE TABLE IF NOT EXISTS receipts (
    receipt_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(user_id),
    merchant_id TEXT NOT NULL REFERENCES merchants(merchant_id),
    external_receipt_id TEXT,
    receipt_key TEXT NOT NULL,
    receipt_date TEXT NOT NULL,
    UNIQUE (user_id, receipt_key),
    UNIQUE (user_id, external_receipt_id)
);

CREATE TABLE IF NOT EXISTS transactions (
    transaction_id TEXT PRIMARY KEY,
    receipt_id TEXT NOT NULL REFERENCES receipts(receipt_id),
    external_transaction_id TEXT,
    dedupe_key TEXT NOT NULL UNIQUE,
    transaction_date TEXT NOT NULL,
    amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
    exchange_rate_id TEXT NOT NULL REFERENCES exchange_rates(exchange_rate_id),
    amount_inr_minor INTEGER NOT NULL CHECK (amount_inr_minor > 0),
    UNIQUE (receipt_id, external_transaction_id)
);

CREATE TABLE IF NOT EXISTS recurring_subscriptions (
    recurring_subscription_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(user_id),
    merchant_id TEXT NOT NULL REFERENCES merchants(merchant_id),
    currency TEXT NOT NULL CHECK (length(currency) = 3),
    amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
    billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly', 'unknown')),
    first_seen TEXT NOT NULL,
    last_seen TEXT NOT NULL,
    observed_months INTEGER NOT NULL CHECK (observed_months >= 2),
    classification_rule TEXT NOT NULL,
    UNIQUE (user_id, merchant_id, currency, amount_minor)
);

CREATE INDEX IF NOT EXISTS idx_receipts_user_date ON receipts(user_id, receipt_date);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(transaction_date);
CREATE INDEX IF NOT EXISTS idx_recurring_user_activity ON recurring_subscriptions(user_id, last_seen);
