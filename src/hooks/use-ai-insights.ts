'use client';

import { useState, useEffect, useCallback } from 'react';
import { Subscription, AIAnalysisResult } from '@/types';
import { analyzeSpending } from '@/lib/genkit/flows/analyze-spending';

export function useAIInsights(subscriptions: Subscription[]) {
    const [analysis, setAnalysis] = useState<AIAnalysisResult | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<Error | null>(null);
    const [retryKey, setRetryKey] = useState(0);
    const retry = useCallback(() => setRetryKey((key) => key + 1), []);

    useEffect(() => {
        if (subscriptions.length === 0) {
            setAnalysis(null);
            setError(null);
            setIsLoading(false);
            return;
        }

        let active = true;
        async function runAnalysis() {
            setIsLoading(true);
            setError(null);
            try {
                const result = await analyzeSpending(subscriptions);
                if (active) setAnalysis(result);
            } catch (error) {
                console.error('[useAIInsights] Analysis failed:', error);
                if (active) setError(error instanceof Error ? error : new Error('Analysis failed.'));
            } finally {
                if (active) setIsLoading(false);
            }
        }

        runAnalysis();
        return () => { active = false; };
    }, [subscriptions, retryKey]);

    return {
        insights: analysis?.insights || [],
        estimatedMonthlySavings: analysis?.estimatedMonthlySavings || 0,
        isLoading,
        error,
        retry,
    };
}
