#!/usr/bin/env python3
"""Import user-authorized receipt/transaction exports into normalized SQL."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import re
import sqlite3
import sys
from dataclasses import dataclass
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from typing import Any, Iterable

ROOT = Path(__file__).resolve().parent
SCHEMA = ROOT / "schema.sql"
CURRENCY_EXPONENTS = {
    "BHD": 3, "IQD": 3, "JOD": 3, "KWD": 3, "LYD": 3, "OMR": 3, "TND": 3,
    "CLP": 0, "ISK": 0, "JPY": 0, "KRW": 0, "VND": 0,
}
REQUIRED_FIELDS = {"date", "merchant", "amount", "currency"}


def clean_text(value: Any) -> str:
    return " ".join(str(value or "").split())


def parse_datetime(value: Any) -> str:
    """Normalize supported dates to ISO date or UTC ISO timestamp."""
    raw = clean_text(value)
    if not raw:
        raise ValueError("date is required")
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(raw, fmt).date().isoformat()
        except ValueError:
            continue

    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError as exc:
        raise ValueError("date must be ISO-8601 or DD/MM/YYYY") from exc
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def date_part(iso_date: str) -> str:
    return iso_date[:10]


def normalized_key(*parts: str) -> str:
    return "\x1f".join(clean_text(part).casefold() for part in parts)


def stable_id(*parts: str) -> str:
    return hashlib.sha256(normalized_key(*parts).encode("utf-8")).hexdigest()


def currency_exponent(currency: str) -> int:
    return CURRENCY_EXPONENTS.get(currency, 2)


def to_minor_units(value: Any, currency: str) -> int:
    raw = clean_text(value)
    if not re.fullmatch(r"[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?", raw):
        raise ValueError("amount must be a decimal number with optional comma grouping")
    try:
        amount = Decimal(raw.replace(",", ""))
    except InvalidOperation as exc:
        raise ValueError("amount is not a valid decimal") from exc
    if not amount.is_finite() or amount <= 0:
        raise ValueError("amount must be a finite positive number")
    exponent = currency_exponent(currency)
    minor = amount * (10**exponent)
    if minor != minor.to_integral_value():
        raise ValueError(f"amount has more than {exponent} decimal places for {currency}")
    return int(minor)


def from_minor_units(value: int, currency: str) -> Decimal:
    return Decimal(value) / (10**currency_exponent(currency))


@dataclass(frozen=True)
class ExchangeRate:
    currency: str
    rate_date: str
    inr_per_unit: Decimal
    source: str


class Database:
    """Small adapter for SQLite and optional psycopg 3 PostgreSQL connections."""

    def __init__(self, connection: Any, dialect: str):
        self.connection = connection
        self.dialect = dialect

    @classmethod
    def connect(cls, database_url: str) -> "Database":
        if database_url.startswith(("postgres://", "postgresql://")):
            try:
                import psycopg
                from psycopg.rows import dict_row
            except ImportError as exc:
                raise RuntimeError("PostgreSQL support requires analytics-etl/requirements.txt") from exc
            return cls(psycopg.connect(database_url, row_factory=dict_row), "postgres")

        path = database_url.removeprefix("sqlite:///")
        connection = sqlite3.connect(path)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        return cls(connection, "sqlite")

    def execute(self, sql: str, params: Any = ()):
        if self.dialect == "postgres":
            sql = sql.replace("?", "%s")
        return self.connection.execute(sql, params)

    def execute_named(self, sql: str, params: dict[str, Any]):
        if self.dialect == "postgres":
            names: list[str] = []

            def replace(match: re.Match[str]) -> str:
                names.append(match.group(1))
                return "%s"

            sql = re.sub(r":([a-zA-Z_][a-zA-Z0-9_]*)", replace, sql)
            return self.connection.execute(sql, tuple(params[name] for name in names))
        return self.connection.execute(sql, params)

    def initialize(self) -> None:
        schema = SCHEMA.read_text(encoding="utf-8")
        statements = [part.strip() for part in schema.split(";") if part.strip()]
        for statement in statements:
            self.execute(statement)
        self.connection.commit()

    def close(self) -> None:
        self.connection.close()


def read_records(path: Path) -> list[dict[str, Any]]:
    if path.suffix.lower() == ".csv":
        with path.open("r", encoding="utf-8-sig", newline="") as stream:
            reader = csv.DictReader(stream)
            return [{clean_text(k).lower(): v for k, v in row.items() if k} for row in reader]

    if path.suffix.lower() != ".json":
        raise ValueError("input must be CSV or JSON")
    payload = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(payload, list):
        return payload
    if not isinstance(payload, dict):
        raise ValueError("JSON input must be an object or array")
    if isinstance(payload.get("transactions"), list):
        return payload["transactions"]
    if isinstance(payload.get("receipts"), list):
        rows = []
        for receipt in payload["receipts"]:
            if not isinstance(receipt, dict):
                continue
            items = receipt.get("transactions", receipt.get("items", receipt.get("line_items")))
            if isinstance(items, list):
                for item in items:
                    if isinstance(item, dict):
                        rows.append({**receipt, **item, "receipt_id": receipt.get("receipt_id", receipt.get("id"))})
            else:
                rows.append(receipt)
        return rows
    return [payload]


def read_exchange_rates(path: Path | None) -> dict[tuple[str, str], ExchangeRate]:
    if path is None:
        return {}
    payload = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(payload, dict) and isinstance(payload.get("rates"), list):
        rows = payload["rates"]
    elif isinstance(payload, list):
        rows = payload
    else:
        raise ValueError("FX file must be a JSON array or an object with a rates array")

    rates: dict[tuple[str, str], ExchangeRate] = {}
    for row in rows:
        currency = clean_text(row.get("currency")).upper()
        rate_date = date_part(parse_datetime(row.get("date", row.get("rate_date"))))
        rate = Decimal(str(row.get("inr_per_unit", row.get("rate_to_inr", ""))))
        source = clean_text(row.get("source"))
        if not re.fullmatch(r"[A-Z]{3}", currency) or not rate.is_finite() or rate <= 0 or not source:
            raise ValueError("each FX rate needs a currency, positive INR rate, date, and source")
        rates[(currency, rate_date)] = ExchangeRate(currency, rate_date, rate, source)
    return rates


def ensure_user(db: Database, user_id: str) -> None:
    if not clean_text(user_id):
        raise ValueError("--user-id is required; no user profile is invented")
    now = datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    db.execute("INSERT INTO users(user_id, created_at) VALUES (?, ?) ON CONFLICT(user_id) DO NOTHING", (user_id, now))


def ensure_merchant(db: Database, merchant: str) -> str:
    normalized = clean_text(merchant).casefold()
    merchant_id = stable_id("merchant", normalized)
    db.execute(
        "INSERT INTO merchants(merchant_id, normalized_name, display_name) VALUES (?, ?, ?) "
        "ON CONFLICT(normalized_name) DO NOTHING",
        (merchant_id, normalized, clean_text(merchant)),
    )
    row = db.execute("SELECT merchant_id FROM merchants WHERE normalized_name = ?", (normalized,)).fetchone()
    return row["merchant_id"]


def ensure_exchange_rate(db: Database, rate: ExchangeRate) -> str:
    rate_id = stable_id("fx", rate.currency, rate.rate_date, rate.source)
    db.execute(
        "INSERT INTO exchange_rates(exchange_rate_id, currency, rate_date, rate_source, inr_per_unit) "
        "VALUES (?, ?, ?, ?, ?) ON CONFLICT(currency, rate_date, rate_source) DO NOTHING",
        (rate_id, rate.currency, rate.rate_date, rate.source, str(rate.inr_per_unit)),
    )
    row = db.execute(
        "SELECT exchange_rate_id, inr_per_unit FROM exchange_rates WHERE currency = ? AND rate_date = ? AND rate_source = ?",
        (rate.currency, rate.rate_date, rate.source),
    ).fetchone()
    if row is None or Decimal(str(row["inr_per_unit"])) != rate.inr_per_unit:
        raise ValueError("existing exchange rate conflicts with supplied rate")
    return row["exchange_rate_id"]


def resolve_exchange_rate(
    db: Database,
    currency: str,
    transaction_date: str,
    supplied_rates: dict[tuple[str, str], ExchangeRate],
) -> tuple[str, Decimal]:
    rate_date = date_part(transaction_date)
    rate = ExchangeRate("INR", rate_date, Decimal("1"), "identity") if currency == "INR" else supplied_rates.get((currency, rate_date))
    if rate is None:
        raise ValueError(f"no dated INR exchange rate supplied for {currency} on {rate_date}")
    return ensure_exchange_rate(db, rate), rate.inr_per_unit


def _field(row: dict[str, Any], *names: str) -> Any:
    for name in names:
        if name in row and row[name] not in (None, ""):
            return row[name]
    return None


def import_records(
    db: Database,
    user_id: str,
    records: Iterable[dict[str, Any]],
    rates: dict[tuple[str, str], ExchangeRate] | None = None,
) -> dict[str, int]:
    rates = rates or {}
    counts = {"imported": 0, "duplicates": 0, "rejected": 0}
    ensure_user(db, user_id)

    for line, raw in enumerate(records, start=1):
        savepoint = f"import_row_{line}"
        db.execute(f"SAVEPOINT {savepoint}")
        try:
            if not isinstance(raw, dict):
                raise ValueError("row must be an object")
            transaction_date = parse_datetime(_field(raw, "date", "transaction_date", "timestamp"))
            merchant = clean_text(_field(raw, "merchant", "merchant_name", "payee"))
            currency = clean_text(_field(raw, "currency", "original_currency")).upper()
            if not merchant:
                raise ValueError("merchant is required")
            if not re.fullmatch(r"[A-Z]{3}", currency):
                raise ValueError("currency must be a three-letter code")

            amount_minor = to_minor_units(_field(raw, "amount", "amount_original"), currency)
            exchange_rate_id, inr_per_unit = resolve_exchange_rate(db, currency, transaction_date, rates)
            amount_inr_minor = int(
                (from_minor_units(amount_minor, currency) * inr_per_unit * 100)
                .quantize(Decimal("1"), rounding=ROUND_HALF_UP)
            )
            receipt_external_id = clean_text(_field(raw, "receipt_id", "external_receipt_id", "invoice_id")) or None
            transaction_external_id = clean_text(_field(raw, "transaction_id", "external_transaction_id", "id")) or None
            merchant_id = ensure_merchant(db, merchant)
            receipt_date = date_part(transaction_date)
            receipt_key = receipt_external_id or stable_id("receipt", user_id, merchant_id, receipt_date)
            receipt_id = stable_id("receipt-row", user_id, receipt_key)
            db.execute(
                "INSERT INTO receipts(receipt_id, user_id, merchant_id, external_receipt_id, receipt_key, receipt_date) "
                "VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id, receipt_key) DO NOTHING",
                (receipt_id, user_id, merchant_id, receipt_external_id, receipt_key, receipt_date),
            )
            receipt = db.execute(
                "SELECT receipt_id, merchant_id, receipt_date FROM receipts WHERE user_id = ? AND receipt_key = ?",
                (user_id, receipt_key),
            ).fetchone()
            if receipt is None or receipt["merchant_id"] != merchant_id or receipt["receipt_date"] != receipt_date:
                raise ValueError("receipt identifier conflicts with a different merchant or date")

            if transaction_external_id:
                dedupe_key = stable_id("source-transaction", user_id, transaction_external_id)
            else:
                dedupe_key = stable_id("business-transaction", user_id, receipt_key, merchant_id, transaction_date, str(amount_minor), currency)
            transaction_id = stable_id("transaction", dedupe_key)
            cursor = db.execute(
                "INSERT INTO transactions(transaction_id, receipt_id, external_transaction_id, dedupe_key, transaction_date, amount_minor, exchange_rate_id, amount_inr_minor) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(dedupe_key) DO NOTHING",
                (transaction_id, receipt["receipt_id"], transaction_external_id, dedupe_key, transaction_date, amount_minor, exchange_rate_id, amount_inr_minor),
            )
            if cursor.rowcount:
                counts["imported"] += 1
                db.execute(f"RELEASE SAVEPOINT {savepoint}")
            else:
                counts["duplicates"] += 1
                db.execute(f"ROLLBACK TO SAVEPOINT {savepoint}")
                db.execute(f"RELEASE SAVEPOINT {savepoint}")
        except (ValueError, InvalidOperation, sqlite3.IntegrityError) as exc:
            counts["rejected"] += 1
            db.execute(f"ROLLBACK TO SAVEPOINT {savepoint}")
            db.execute(f"RELEASE SAVEPOINT {savepoint}")
            print(f"Row {line} rejected: {exc}", file=sys.stderr)

    classify_recurring(db, user_id)
    db.connection.commit()
    return counts


def classify_recurring(db: Database, user_id: str) -> None:
    rows = db.execute(
        """SELECT r.user_id, r.merchant_id, fx.currency, t.amount_minor,
                  MIN(t.transaction_date) AS first_seen, MAX(t.transaction_date) AS last_seen,
                  COUNT(DISTINCT SUBSTRING(t.transaction_date, 1, 7)) AS observed_months,
                  COUNT(*) AS transaction_count
           FROM transactions t
           JOIN receipts r ON r.receipt_id = t.receipt_id
           JOIN exchange_rates fx ON fx.exchange_rate_id = t.exchange_rate_id
           WHERE r.user_id = ?
           GROUP BY r.user_id, r.merchant_id, fx.currency, t.amount_minor
           HAVING COUNT(DISTINCT SUBSTRING(t.transaction_date, 1, 7)) >= 2""",
        (user_id,),
    ).fetchall()
    for row in rows:
        first = parse_datetime(row["first_seen"])
        last = parse_datetime(row["last_seen"])
        elapsed_days = (date.fromisoformat(date_part(last)) - date.fromisoformat(date_part(first))).days
        cycle = "monthly" if 25 <= elapsed_days <= 40 else "yearly" if 330 <= elapsed_days <= 400 else "unknown"
        recurring_id = stable_id("recurring", user_id, row["merchant_id"], row["currency"], str(row["amount_minor"]))
        db.execute(
            """INSERT INTO recurring_subscriptions
               (recurring_subscription_id, user_id, merchant_id, currency, amount_minor, billing_cycle,
                first_seen, last_seen, observed_months, classification_rule)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT(user_id, merchant_id, currency, amount_minor) DO UPDATE SET
                 billing_cycle = excluded.billing_cycle,
                 first_seen = excluded.first_seen,
                 last_seen = excluded.last_seen,
                 observed_months = excluded.observed_months""",
            (recurring_id, user_id, row["merchant_id"], row["currency"], row["amount_minor"], cycle,
             row["first_seen"], row["last_seen"], row["observed_months"], "same merchant/amount/currency in 2+ months"),
        )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path, help="CSV or JSON export")
    parser.add_argument("--user-id", required=True, help="Opaque owner ID from the export; never an email address")
    parser.add_argument("--db", help="SQLite database path; defaults to DATABASE_URL or ./private-data/analytics.sqlite")
    parser.add_argument("--fx-rates", type=Path, help="User-supplied dated JSON exchange rates to INR")
    args = parser.parse_args()
    if not args.input.is_file():
        parser.error("input file does not exist")
    database_url = args.db or os.environ.get("DATABASE_URL") or "private-data/analytics.sqlite"
    if not database_url.startswith(("postgres://", "postgresql://", "sqlite:///")):
        Path(database_url).parent.mkdir(parents=True, exist_ok=True)

    db: Database | None = None
    try:
        records = read_records(args.input)
        rates = read_exchange_rates(args.fx_rates)
        db = Database.connect(database_url)
        db.initialize()
        counts = import_records(db, clean_text(args.user_id), records, rates)
    except (OSError, ValueError, sqlite3.Error, RuntimeError) as exc:
        print(f"Import failed: {exc}", file=sys.stderr)
        return 1
    finally:
        if db:
            db.close()
    print("Import complete: " + ", ".join(f"{key}={value}" for key, value in counts.items()))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
