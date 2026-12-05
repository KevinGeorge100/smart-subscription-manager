'use client';

import { useMemo } from 'react';
import type { Subscription, BurnDataPoint } from '@/types';
import { format } from 'date-fns';
import { calculateSpendOutlook, calculateOptimization, calculateAnnualSavings } from '@/lib/finance-utils';

export function useAnalytics(subscriptions: Subscription[]) {
    const now = useMemo(() => new Date(), []);
    const currentMonthLabel = format(now, 'MMM yy');

    const burnData: BurnDataPoint[] = useMemo(() => {
        return calculateSpendOutlook(subscriptions, now, 5, 12);
    }, [subscriptions, now]);

    const optimizedData = useMemo(
        () => calculateOptimization(subscriptions, burnData.map((p) => p.month)),
        [subscriptions, burnData]
    );

    const annualSavings = useMemo(() => calculateAnnualSavings(subscriptions), [subscriptions]);

    const burnDataWithOptimized: BurnDataPoint[] = useMemo(
        () => burnData.map((point, i) => ({ ...point, optimized: optimizedData[i]?.optimized })),
        [burnData, optimizedData]
    );

    return {
        burnData: burnDataWithOptimized,
        currentMonthLabel,
        annualSavings,
    };
}
