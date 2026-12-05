'use client';
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CalendarClock } from 'lucide-react';
import { differenceInCalendarDays, format, startOfDay } from 'date-fns';
import type { Subscription } from '@/types';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import Link from 'next/link';
import { RetryError } from '@/components/retry-error';
import { formatINR } from '@/lib/finance-utils';

interface UpcomingRenewalsProps {
    subscriptions: Subscription[] | null;
    isLoading: boolean;
    error?: Error | null;
    onRetry?: () => void;
}

export function UpcomingRenewals({ subscriptions, isLoading, error, onRetry }: UpcomingRenewalsProps) {
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    if (error && !isLoading && onRetry) {
        return (
            <Card className="glass dashboard-card border-border/80">
                <CardHeader className="pb-3"><CardTitle className="text-lg font-semibold">Upcoming Renewals</CardTitle></CardHeader>
                <CardContent><RetryError compact title="Renewals didn’t load" onRetry={onRetry} /></CardContent>
            </Card>
        );
    }

    if (isLoading || !mounted) {
        return (
            <Card className="glass dashboard-card border-border/80">
                <CardHeader className="pb-3">
                    <CardTitle className="text-lg font-semibold">Upcoming Renewals</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    {[1, 2, 3].map((i) => (
                        <div key={i} className="h-10 rounded-lg bg-muted/30 animate-pulse" />
                    ))}
                </CardContent>
            </Card>
        );
    }

    const today = startOfDay(new Date());

    const upcoming = (subscriptions ?? [])
        .filter((sub) => {
            if (!(sub.renewalDate instanceof Date)) return false;
            const daysUntilRenewal = differenceInCalendarDays(sub.renewalDate, today);
            return daysUntilRenewal >= 0 && daysUntilRenewal <= 7;
        })
        .sort((a, b) => a.renewalDate.getTime() - b.renewalDate.getTime());

    return (
        <Card className="glass dashboard-card border-border/80">
            <CardHeader className="pb-3">
                <CardTitle className="text-lg font-semibold flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-primary" />
                    Upcoming Renewals
                </CardTitle>
            </CardHeader>
            <CardContent>
                {upcoming.length === 0 ? (
                    subscriptions?.length === 0 ? (
                    <div className="space-y-3 py-5 text-center">
                        <p className="text-sm text-muted-foreground">Add a subscription to see its next renewal here.</p>
                        <Button asChild size="sm" variant="outline"><Link href="/dashboard/subscriptions">Add subscription</Link></Button>
                    </div>
                ) : (
                    <p className="text-sm text-muted-foreground text-center py-6">No renewals in the next 7 days.</p>
                    )
                ) : (
                    <div className="space-y-2">
                        {upcoming.map((sub) => {
                            const daysLeft = differenceInCalendarDays(sub.renewalDate, today);
                            return (
                                <div
                                    key={sub.id}
                                    className="flex items-center justify-between rounded-lg border border-border/30 bg-muted/10 p-3"
                                >
                                    <div>
                                        <p className="text-sm font-medium">{sub.name}</p>
                                        <p className="text-xs text-muted-foreground">
                                            {format(sub.renewalDate, 'MMM d')}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-sm font-semibold tabular-nums">{formatINR(sub.amountInBaseCurrency ?? sub.amount)}</p>
                                        {daysLeft <= 3 ? (
                                            <Badge variant="outline" className="mt-1 border-amber-500/40 bg-amber-500/10 text-amber-300">
                                                {daysLeft === 0 ? 'Due today' : `Due in ${daysLeft}d`}
                                            </Badge>
                                        ) : (
                                            <p className="text-xs text-muted-foreground">{daysLeft}d left</p>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
