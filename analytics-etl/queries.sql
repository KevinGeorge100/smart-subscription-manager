-- name: high_spending_months
-- Parameters: :user_id, :threshold_ratio (for example 1.25)
WITH monthly AS (
    SELECT SUBSTRING(t.transaction_date, 1, 7) AS spend_month,
           SUM(t.amount_inr_minor) AS total_inr_minor,
           COUNT(*) AS transaction_count
    FROM transactions AS t
    JOIN receipts AS r ON r.receipt_id = t.receipt_id
    WHERE r.user_id = :user_id
    GROUP BY SUBSTRING(t.transaction_date, 1, 7)
), baseline AS (
    SELECT AVG(total_inr_minor) AS average_monthly_inr_minor
    FROM monthly
)
SELECT monthly.spend_month,
       monthly.total_inr_minor,
       monthly.transaction_count,
       ROUND(baseline.average_monthly_inr_minor, 0) AS average_monthly_inr_minor
FROM monthly CROSS JOIN baseline
WHERE monthly.total_inr_minor >= baseline.average_monthly_inr_minor * :threshold_ratio
ORDER BY monthly.spend_month;

-- name: low_activity_subscriptions
-- Parameters: :user_id, :cutoff_date (ISO date). Candidates last seen before
-- this date are stale and should be reviewed; this is not proof of cancellation.
SELECT rs.recurring_subscription_id,
       m.display_name AS merchant,
       rs.currency,
       rs.amount_minor,
       rs.billing_cycle,
       rs.first_seen,
       rs.last_seen,
       rs.observed_months
FROM recurring_subscriptions AS rs
JOIN merchants AS m ON m.merchant_id = rs.merchant_id
WHERE rs.user_id = :user_id
  AND rs.last_seen < :cutoff_date
ORDER BY rs.last_seen, m.display_name;
