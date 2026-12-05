import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import pipeline


def database(tmp_path):
    db = pipeline.Database.connect(str(tmp_path / "test.sqlite"))
    db.initialize()
    return db


def named_query(name):
    text = (pipeline.ROOT / "queries.sql").read_text(encoding="utf-8")
    sections = text.split("-- name: ")
    for section in sections[1:]:
        query_name, query = section.split("\n", 1)
        if query_name.strip() == name:
            return "\n".join(line for line in query.splitlines() if not line.lstrip().startswith("--")).strip()
    raise AssertionError(f"missing named query {name}")


def test_normalizes_dates_and_inr_minor_units():
    assert pipeline.parse_datetime("31/01/2026") == "2026-01-31"
    assert pipeline.parse_datetime("2026-01-31T05:30:00+05:30") == "2026-01-31T00:00:00Z"
    assert pipeline.to_minor_units("1,200.50", "INR") == 120050
    assert pipeline.to_minor_units("100", "JPY") == 100
    with pytest.raises(ValueError):
        pipeline.to_minor_units("1.5", "JPY")


def test_import_is_deterministic_and_deduplicates(tmp_path):
    db = database(tmp_path)
    rows = [
        {"date": "31/01/2026", "merchant": "  Stream Co ", "amount": "129.00", "currency": "inr", "receipt_id": "r1", "transaction_id": "t1"},
        {"date": "2026-01-31", "merchant": "stream co", "amount": "129", "currency": "INR", "receipt_id": "r1", "transaction_id": "t1"},
        {"date": "2026-02-28", "merchant": "Stream Co", "amount": "129", "currency": "INR", "receipt_id": "r2", "transaction_id": "t2"},
    ]
    assert pipeline.import_records(db, "owner-1", rows) == {"imported": 2, "duplicates": 1, "rejected": 0}
    assert pipeline.import_records(db, "owner-1", rows) == {"imported": 0, "duplicates": 3, "rejected": 0}
    candidates = db.execute("SELECT billing_cycle, observed_months FROM recurring_subscriptions").fetchall()
    assert [(row["billing_cycle"], row["observed_months"]) for row in candidates] == [("monthly", 2)]
    db.close()


def test_bad_rows_are_rejected_without_coercion_or_default_rates(tmp_path):
    db = database(tmp_path)
    rows = [
        {"date": "2026-01-01", "merchant": "Valid", "amount": "10", "currency": "INR"},
        {"date": "2026-01-02", "merchant": "Unknown FX", "amount": "10", "currency": "USD"},
        {"date": "not-a-date", "merchant": "Bad date", "amount": "1", "currency": "INR"},
        {"date": "2026-01-04", "merchant": "Bad amount", "amount": "not-money", "currency": "INR"},
    ]
    assert pipeline.import_records(db, "owner-2", rows) == {"imported": 1, "duplicates": 0, "rejected": 3}
    assert db.execute("SELECT COUNT(*) AS count FROM transactions").fetchone()["count"] == 1
    assert db.execute("SELECT COUNT(*) AS count FROM merchants").fetchone()["count"] == 1
    db.close()


def test_fx_rates_are_dated_and_applied_to_inr_totals(tmp_path):
    db = database(tmp_path)
    rate = pipeline.ExchangeRate("USD", "2026-01-10", pipeline.Decimal("86.25"), "authorized-export")
    rows = [{"date": "2026-01-10", "merchant": "Cloud Co", "amount": "10", "currency": "USD"}]
    assert pipeline.import_records(db, "owner-3", rows, {("USD", "2026-01-10"): rate})["imported"] == 1
    result = db.execute("SELECT amount_minor, amount_inr_minor FROM transactions").fetchone()
    assert (result["amount_minor"], result["amount_inr_minor"]) == (1000, 86250)
    db.close()


def test_parameterized_analytics_queries_return_expected_rows(tmp_path):
    db = database(tmp_path)
    rows = [
        {"date": "2025-12-05", "merchant": "Shop A", "amount": "100", "currency": "INR", "transaction_id": "dec"},
        {"date": "2026-01-05", "merchant": "Shop A", "amount": "100", "currency": "INR", "transaction_id": "a"},
        {"date": "2026-02-05", "merchant": "Shop A", "amount": "400", "currency": "INR", "transaction_id": "b"},
        {"date": "2026-01-06", "merchant": "Other", "amount": "50", "currency": "INR", "transaction_id": "c"},
    ]
    pipeline.import_records(db, "owner-4", rows)
    high_month = db.execute_named(named_query("high_spending_months"), {
        "user_id": "owner-4", "threshold_ratio": 1.25,
    }).fetchall()
    assert [(row["spend_month"], row["total_inr_minor"]) for row in high_month] == [("2026-02", 40000)]

    low_activity = db.execute_named(named_query("low_activity_subscriptions"), {
        "user_id": "owner-4", "cutoff_date": "2026-03-01",
    }).fetchall()
    assert len(low_activity) == 1
    assert low_activity[0]["merchant"] == "Shop A"
    db.close()


def test_schema_has_required_normalized_entities_and_foreign_keys(tmp_path):
    db = database(tmp_path)
    tables = {row["name"] for row in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall()}
    assert {"users", "merchants", "receipts", "transactions", "recurring_subscriptions", "exchange_rates"} <= tables
    receipt_fks = db.execute("PRAGMA foreign_key_list(receipts)").fetchall()
    transaction_fks = db.execute("PRAGMA foreign_key_list(transactions)").fetchall()
    assert {row["table"] for row in receipt_fks} == {"users", "merchants"}
    assert {row["table"] for row in transaction_fks} == {"receipts", "exchange_rates"}
    db.close()
