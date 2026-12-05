'use client';

import { useMemo, useState } from 'react';
import { ArrowUpRight, CreditCard } from 'lucide-react';
import { SubZeroLogo } from '@/components/brand/subzero-logo';
import styles from './home.module.css';

const sampleSubscriptions = [
  { id: 'streaming', initial: 'S', name: 'Streaming plan', category: 'Entertainment', monthlyAmount: 649, renewalInDays: 15 },
  { id: 'storage', initial: 'C', name: 'Cloud storage', category: 'Utilities', monthlyAmount: 1499, renewalInDays: 6 },
  { id: 'music', initial: 'M', name: 'Music plan', category: 'Entertainment', monthlyAmount: 199, renewalInDays: 22 },
] as const;

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

export function DashboardPreview() {
  const [includedIds, setIncludedIds] = useState<string[]>(sampleSubscriptions.map(({ id }) => id));

  const monthlyTotal = useMemo(
    () => sampleSubscriptions.reduce(
      (total, subscription) => total + (includedIds.includes(subscription.id) ? subscription.monthlyAmount : 0),
      0,
    ),
    [includedIds],
  );
  const nextRenewal = sampleSubscriptions
    .filter(({ id }) => includedIds.includes(id))
    .sort((first, second) => first.renewalInDays - second.renewalInDays)[0];

  function toggleSubscription(subscriptionId: string) {
    setIncludedIds((current) => current.includes(subscriptionId)
      ? current.filter((id) => id !== subscriptionId)
      : [...current, subscriptionId]);
  }

  return (
    <div className={styles.previewColumn}>
      <div className={styles.previewEyebrow}><span /> A CLEARER MONTH, AT A GLANCE</div>
      <div className={styles.previewCard} role="region" aria-label="Interactive illustrative SubZero dashboard preview">
        <div className={styles.previewTopbar}>
          <div className={styles.previewIdentity}>
            <SubZeroLogo className={styles.previewLogo} showWordmark />
            <span className={styles.previewSlash}>/</span><span className={styles.previewOverview}>Overview</span>
          </div>
          <span className={styles.sampleBadge}>SAMPLE DATA · ILLUSTRATIVE</span>
        </div>

        <div className={styles.previewContent}>
          <div className={styles.previewHeading}>
            <div><small>YOUR SUBSCRIPTIONS</small><h2>Recurring, made visible.</h2></div>
            <span className={styles.previewPeriod}>INR</span>
          </div>

          <div className={styles.previewTotals}>
            <article className={styles.previewTotalCard} aria-live="polite" aria-atomic="true">
              <span>MONTHLY RUN-RATE</span>
              <strong className="tabular-nums">{inr.format(monthlyTotal)}</strong>
              <small>{includedIds.length} sample {includedIds.length === 1 ? 'subscription' : 'subscriptions'} selected</small>
            </article>
            <article className={styles.previewTotalCard} aria-live="polite" aria-atomic="true">
              <span>12-MONTH RUN-RATE ESTIMATE</span>
              <strong className="tabular-nums">{inr.format(monthlyTotal * 12)}</strong>
              <small>Monthly total × 12</small>
            </article>
          </div>

          <div className={styles.previewRenewal}>
            <span className={styles.previewRenewalIcon}><CreditCard size={16} aria-hidden="true" /></span>
            <span className={styles.previewRenewalCopy}>
              <small>NEXT RENEWAL</small>
              <strong>{nextRenewal?.name ?? 'No sample selected'}</strong>
            </span>
            <span className={styles.previewRenewalDate}>{nextRenewal ? `${nextRenewal.renewalInDays} DAYS` : '—'}</span>
          </div>

          <div className={styles.previewListHeading}>
            <strong>Sample subscriptions</strong><span>Tap a row to include or remove</span>
          </div>
          <div className={styles.previewRows}>
            {sampleSubscriptions.map((subscription) => {
              const included = includedIds.includes(subscription.id);
              return (
                <button
                  className={`${styles.previewRow} ${included ? '' : styles.previewRowExcluded}`}
                  key={subscription.id}
                  type="button"
                  aria-pressed={included}
                  aria-label={`${included ? 'Remove' : 'Include'} ${subscription.name} in sample totals`}
                  onClick={() => toggleSubscription(subscription.id)}
                >
                  <span className={styles.previewService}>
                    <span className={styles.serviceAvatar} aria-hidden="true">{subscription.initial}</span>
                    <span><strong>{subscription.name}</strong><small>{subscription.category}</small></span>
                  </span>
                  <span className={`${styles.previewAmount} tabular-nums`}>
                    {inr.format(subscription.monthlyAmount)}<span className={styles.previewToggleMark} aria-hidden="true">{included ? '✓' : '+'}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <p className={styles.previewDisclaimer}>Illustrative figures only. Estimates are not actual transaction history.</p>
        </div>
        <a className={styles.previewOpenLink} href="/register">See your own list <ArrowUpRight size={14} aria-hidden="true" /></a>
      </div>
    </div>
  );
}
