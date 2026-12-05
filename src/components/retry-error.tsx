'use client';

import { Button } from '@/components/ui/button';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface RetryErrorProps {
    title?: string;
    message?: string;
    onRetry: () => void;
    compact?: boolean;
}

export function RetryError({
    title = 'We couldn’t load this data',
    message = 'Check your connection and try again.',
    onRetry,
    compact = false,
}: RetryErrorProps) {
    return (
        <div role="alert" className={`flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 sm:flex-row sm:items-center sm:justify-between ${compact ? 'text-xs' : ''}`}>
            <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                <div>
                    <p className="font-medium text-foreground">{title}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{message}</p>
                </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={onRetry} className="shrink-0 self-start sm:self-auto">
                <RefreshCw className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                Try again
            </Button>
        </div>
    );
}
