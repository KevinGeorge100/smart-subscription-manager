'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Check, Circle, Loader2, Mail, Plus, X } from 'lucide-react';

interface FirstRunOnboardingProps {
    gmailConnected: boolean;
    isConnectingGmail: boolean;
    hasReviewedSpendOutlook: boolean;
    onConnectGmail: () => void;
    onAddManualSubscription: () => void;
    onReviewSpendOutlook: () => void;
    onDismiss: () => void;
}

function ChecklistMark({ complete }: { complete: boolean }) {
    return complete ? (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400" aria-label="Complete">
            <Check className="h-4 w-4" aria-hidden="true" />
        </span>
    ) : (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border/60 text-muted-foreground" aria-label="Not complete">
            <Circle className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
    );
}

export function FirstRunOnboarding({
    gmailConnected,
    isConnectingGmail,
    hasReviewedSpendOutlook,
    onConnectGmail,
    onAddManualSubscription,
    onReviewSpendOutlook,
    onDismiss,
}: FirstRunOnboardingProps) {
    return (
        <Card className="glass dashboard-card border-border/80">
            <CardHeader className="pb-4">
                <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">Your first steps</p>
                        <CardTitle className="text-xl">Get your subscription picture in place</CardTitle>
                        <CardDescription>Start with Gmail or add one subscription to see your recurring spend.</CardDescription>
                    </div>
                    <Button type="button" variant="ghost" size="icon" onClick={onDismiss} aria-label="Dismiss setup checklist" className="-mr-2 -mt-2 h-12 w-12 shrink-0 text-muted-foreground">
                        <X className="h-4 w-4" aria-hidden="true" />
                    </Button>
                </div>
            </CardHeader>
            <CardContent className="space-y-5">
                <ol className="grid gap-3 md:grid-cols-3">
                    <li className="flex items-start gap-3 rounded-xl border border-border/80 bg-background/30 p-3">
                        <ChecklistMark complete />
                        <div>
                            <p className="text-sm font-medium">Account created</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">You’re signed in and ready to begin.</p>
                        </div>
                    </li>
                    <li className="flex items-start gap-3 rounded-xl border border-border/80 bg-background/30 p-3">
                        <ChecklistMark complete={gmailConnected} />
                        <div>
                            <p className="text-sm font-medium">Connect Gmail or add your first subscription</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                {gmailConnected ? 'Gmail is connected. You can start a receipt scan or add one manually.' : 'Choose the way you want to get started.'}
                            </p>
                        </div>
                    </li>
                    <li className="flex items-start gap-3 rounded-xl border border-border/80 bg-background/30 p-3">
                        <ChecklistMark complete={hasReviewedSpendOutlook} />
                        <div>
                            <p className="text-sm font-medium">Review your 12-month spend outlook</p>
                            <button type="button" onClick={onReviewSpendOutlook} className="mt-0.5 inline-flex min-h-12 items-center text-left text-xs text-primary underline-offset-4 hover:underline">
                                See the run-rate estimate below
                            </button>
                        </div>
                    </li>
                </ol>

                <div className="flex flex-col gap-3 sm:flex-row">
                    <Button type="button" onClick={onConnectGmail} disabled={isConnectingGmail} className="min-h-12 sm:flex-1">
                        {isConnectingGmail ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Mail className="mr-2 h-4 w-4" aria-hidden="true" />}
                        {isConnectingGmail ? 'Connecting Gmail…' : 'Connect Gmail'}
                    </Button>
                    <Button type="button" variant="outline" onClick={onAddManualSubscription} className="min-h-12 sm:flex-1">
                        <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
                        Add Manual Subscription
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
