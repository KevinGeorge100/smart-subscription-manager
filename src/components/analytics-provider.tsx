'use client';

import { useEffect, type ReactNode } from 'react';
import { initializeAnalytics } from '@/lib/analytics';

export function AnalyticsProvider({ children }: { children: ReactNode }) {
    useEffect(() => {
        initializeAnalytics();
    }, []);

    return children;
}
