'use client';

import { useMemo, useState } from 'react';
import { CreditCard } from 'lucide-react';
import { SubZeroLogo } from '@/components/ui/logo';
import styles from './home.module.css';

const sampleSubscriptions = [
  { id: 'streaming', initial: 'S', name: 'Streaming plan', category: 'Entertainment', monthlyAmount: 649, renewalInDays: 15, tone: 'violet' },
  { id: 'storage', initial: 'C', name: 'Cloud storage', category: 'Utilities', monthlyAmount: 1499, renewalInDays: 6, tone: 'blue' },
  { id: 'music', initial: 'M', name: 'Music plan', category: 'Entertainment', monthlyAmount: 199, renewalInDays: 22, tone: 'peach' },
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
    <div className={styles.previewStage}>
      <div className={styles.previewCaption}>
        <span className={styles.previewCaptionLine} />
        A peek inside SubZero
        <span className={styles.previewCaptionLine} />
      </div>

      <div className={styles.dashboard} role="region" aria-label="Interactive illustrative subscription dashboard">
        <div className={styles.dashboardTopbar}>
          <div className={styles.dashboardIdentity}>
            <SubZeroLogo className={styles.dashboardLogo} />
            <span>SubZero</span>
            <span className={styles.dashboardSlash}>/</span>
            <span className={styles.dashboardPageName}>Overview</span>
          </div>
          <span className={styles.sampleBadge}>Sample data · Illustrative preview</span>
        </div>

        <div className={styles.dashboardBody}>
          <aside className={styles.dashboardSidebar} aria-hidden="true">
            <div className={styles.sidebarActive}><span className={styles.sidebarSquare} /> Overview</div>
            <div><span className={styles.sidebarLines} /> Subscriptions</div>
            <div><span className={styles.sidebarCircle} /> Analytics</div>
            <div className={styles.sidebarBottom}>A clearer picture of your money.</div>
          </aside>

          <div className={styles.dashboardContent}>
            <div className={styles.dashboardHeading}>
              <div>
                <p className={styles.dashboardEyebrow}>YOUR OVERVIEW</p>
                <h2>Recurring, made visible.</h2>
              </div>
              <span className={styles.dashboardPeriod}>This month</span>
            </div>

            <div className={styles.dashboardMetrics}>
              <div className={styles.spendCard} aria-live="polite" aria-atomic="true">
                <p>Monthly recurring</p>
                <div className={`${styles.spendAmount} tabular-nums`}>
                  {inr.format(monthlyTotal)} <span>/ month</span>
                </div>
                <div className={styles.spendCardBottom}>
                  <span className={styles.spendDot} /> Across {includedIds.length} sample {includedIds.length === 1 ? 'subscription' : 'subscriptions'}
                </div>
              </div>
              <div className={styles.nextCard}>
                <div className={styles.nextIcon}><CreditCard size={17} aria-hidden="true" /></div>
                <div>
                  <p>Next renewal</p>
                  <strong>{nextRenewal?.name ?? 'No sample selected'}</strong>
                  <span>{nextRenewal ? `Coming up in ${nextRenewal.renewalInDays} days` : 'Choose a sample subscription below'}</span>
                </div>
              </div>
              <div className={styles.annualizedCard} aria-live="polite" aria-atomic="true">
                <span>Annualized run-rate <small>Monthly total × 12</small></span>
                <strong className="tabular-nums">{inr.format(monthlyTotal * 12)}</strong>
              </div>
            </div>

            <div className={styles.previewList}>
              <div className={styles.previewListHeading}>
                <strong>Your subscriptions</strong>
                <span>Toggle to update totals</span>
              </div>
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
                      <span className={`${styles.serviceAvatar} ${styles[subscription.tone]}`} aria-hidden="true">{subscription.initial}</span>
                      <span><strong>{subscription.name}</strong><small>{subscription.category}</small></span>
                    </span>
                    <span className={`${styles.previewAmount} tabular-nums`}>
                      {inr.format(subscription.monthlyAmount)} <span aria-hidden="true">{included ? '✓' : '+'}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      <p className={styles.previewDisclosure}>Sample figures and services. Toggle subscriptions to explore the totals.</p>
    </div>
  );
}
