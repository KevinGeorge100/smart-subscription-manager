'use client';

import { useMemo } from 'react';
import type { Subscription, DashboardStats } from '@/types';

export function useDashboardStats(subscriptions: Subscription[], isLoading: boolean) {
    return useMemo(() => {
        if (isLoading) return null;
        const now = new Date();

        const totalMonthlySpend = subscriptions.reduce((sum, sub) => {
            const base = sub.amountInBaseCurrency ?? sub.amount;
            return sum + (sub.billingCycle === 'yearly' ? base / 12 : base);
        }, 0);

        return {
            totalMonthlySpend,
            totalYearlySpend: totalMonthlySpend * 12,
            activeCount: subscriptions.length,
            aiDetectedCount: subscriptions.filter((s) => s.source === 'ai-detected').length,
            upcomingRenewals: subscriptions.filter((s) => {
                const millisecondsUntilRenewal = s.renewalDate.getTime() - now.getTime();
                return millisecondsUntilRenewal >= 0 && millisecondsUntilRenewal <= 72 * 60 * 60 * 1000;
            }).length,
        } as DashboardStats;
    }, [subscriptions, isLoading]);
}
