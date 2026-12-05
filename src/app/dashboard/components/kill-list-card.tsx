'use client';
import { useState, useEffect } from 'react';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { ListChecks, AlertTriangle, ArrowRight, CheckCircle2 } from 'lucide-react';
import { AIInsight } from '@/types';
import { Badge } from '@/components/ui/badge';
import { RetryError } from '@/components/retry-error';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { formatINR } from '@/lib/finance-utils';

function formatCurrencyMentions(text: string): string {
    return text.replace(/₹\s*([\d,]+(?:\.\d+)?)/g, (match, amount: string) => {
        const numericAmount = Number(amount.replace(/,/g, ''));
        return Number.isFinite(numericAmount) ? formatINR(numericAmount) : match;
    });
}

interface KillListCardProps {
    insights: AIInsight[];
    isLoading?: boolean;
    error?: Error | null;
    onRetry?: () => void;
    hasSubscriptions?: boolean;
}

export function KillListCard({ insights, isLoading, error, onRetry, hasSubscriptions = true }: KillListCardProps) {
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    const killSuggestions = insights.filter(i => i.type === 'kill');

    if (error && onRetry) {
        return (
            <Card className="glass dashboard-card border-border/80">
                <CardHeader><CardTitle className="font-mono text-[11px] tracking-[0.16em]">OPTIMIZATION QUEUE</CardTitle></CardHeader>
                <CardContent><RetryError compact title="Review flags didn’t load" onRetry={onRetry} /></CardContent>
            </Card>
        );
    }

    if (isLoading || !mounted) {
        return (
            <Card className="glass dashboard-card border-border/80 animate-pulse bg-muted/20 h-[300px]" />
        );
    }

    if (killSuggestions.length === 0) {
        return (
            <Card className="glass dashboard-card border-border/80">
                <CardHeader className="pb-2">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-[#8E8E93]" />
                        <div>
                        <p className="mb-1 font-mono text-[10px] tracking-[0.16em] text-muted-foreground">OPTIMIZATION QUEUE</p>
                        <CardTitle className="text-lg font-semibold text-foreground">No flags for review</CardTitle>
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    {hasSubscriptions ? (
                        <p className="text-sm text-muted-foreground">No overlapping services were flagged among tracked subscriptions.</p>
                    ) : (
                        <div className="space-y-3">
                            <p className="text-sm text-muted-foreground">Add a subscription to see review flags here.</p>
                            <Button asChild size="sm" variant="outline"><Link href="/dashboard/subscriptions">Add subscription</Link></Button>
                        </div>
                    )}
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className="glass dashboard-card border-border/80">
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2E2E2E] bg-[#1C1C1C]">
                            <ListChecks className="h-4 w-4 text-[#8E8E93]" />
                        </div>
                        <div>
                            <p className="mb-1 font-mono text-[10px] tracking-[0.16em] text-muted-foreground">OPTIMIZATION QUEUE</p>
                            <CardTitle className="text-lg font-semibold text-foreground">Flagged for Cancellation</CardTitle>
                            <CardDescription>Potential overlaps in the recurring ledger</CardDescription>
                        </div>
                    </div>
                    <Badge variant="outline" className="border-[#2E2E2E] bg-[#1C1C1C] text-muted-foreground">
                        {killSuggestions.length} Flag{killSuggestions.length > 1 ? 's' : ''}
                    </Badge>
                </div>
            </CardHeader>
            <CardContent className="space-y-4">
                {killSuggestions.map((suggestion, idx) => (
                    <div
                        key={idx}
                        className="group space-y-2 rounded-lg border border-[#262626] bg-[#1C1C1C] p-3 transition-colors duration-150 hover:border-[#3A3A3A]"
                    >
                        <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-semibold tabular-nums">{formatCurrencyMentions(suggestion.title)}</p>
                            <AlertTriangle className="h-4 w-4 shrink-0 text-[#F5A623]" />
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed tabular-nums">
                            {formatCurrencyMentions(suggestion.summary)}
                        </p>
                        <div className="flex items-center font-mono text-[10px] font-medium tracking-wider text-[#F5A623]">
                            <span>REVIEW SUGGESTED</span>
                            <ArrowRight className="h-3 w-3 ml-1 group-hover:translate-x-1 transition-transform" />
                        </div>
                    </div>
                ))}
            </CardContent>
        </Card>
    );
}
