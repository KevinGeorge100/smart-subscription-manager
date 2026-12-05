'use client';

/**
 * QuickSyncCard — Multi-account Gmail OAuth connection widget.
 *
 * - Shows each connected Gmail account with disconnect option
 * - "Add another Gmail" button to connect additional accounts
 * - "Sync All" button to scan all connected inboxes at once
 */

import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { SyncButton } from '@/components/dashboard/SyncButton';
import { Mail, ExternalLink, ShieldCheck, X, PlusCircle } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useTransition, useState, useEffect } from 'react';
import { disconnectGmail } from '@/actions/gmail';
import type { ConnectedEmail } from '@/actions/gmail';
import { formatDistanceToNow } from 'date-fns';
import { Loader2 } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { RetryError } from '@/components/retry-error';

interface QuickSyncCardProps {
    userId: string;
    accounts: ConnectedEmail[];
    onAccountsChanged: () => void; // triggers re-fetch in parent
    isLoading?: boolean;
    error?: Error | null;
    onRetry?: () => void;
    autoSyncError?: boolean;
    onRetryAutoSync?: () => void;
    onConnectGmail: () => void;
    isConnectingGmail: boolean;
}

export function QuickSyncCard({ userId, accounts, onAccountsChanged, isLoading, error, onRetry, autoSyncError, onRetryAutoSync, onConnectGmail, isConnectingGmail }: QuickSyncCardProps) {
    const { toast } = useToast();
    const [isPending, startTransition] = useTransition();
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);

    const isConnected = accounts.length > 0;

    function handleDisconnect(accountId: string, email: string) {
        startTransition(async () => {
            const result = await disconnectGmail(userId, accountId);
            if (result.success) {
                toast({ title: `Disconnected ${email}` });
                onAccountsChanged();
            } else {
                toast({
                    title: 'Error',
                    description: result.error ?? 'Failed to disconnect.',
                    variant: 'destructive',
                });
            }
        });
    }

    return (
        <Card className="glass dashboard-card border-border/80">
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <CardTitle className="text-lg font-semibold tracking-tight">Gmail Sync Vault</CardTitle>
                    {isConnected && (
                        <span className="text-xs text-muted-foreground">
                            {accounts.length} account{accounts.length > 1 ? 's' : ''} connected
                        </span>
                    )}
                </div>
                <CardDescription>
                    {isConnected
                        ? 'Read-only inbox scan for recurring receipts'
                        : 'Link a read-only inbox to find subscription receipts'}
                </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3">
                {isLoading ? (
                    <div className="space-y-3" aria-label="Loading Gmail accounts">
                        <Skeleton className="h-14 w-full" />
                        <Skeleton className="h-9 w-full" />
                    </div>
                ) : error && onRetry ? (
                    <RetryError compact title="Gmail accounts didn’t load" message="Your connection status is unavailable. Retry to check it again." onRetry={onRetry} />
                ) : (
                    <>
                {/* No accounts — single connect prompt */}
                {!isConnected && (
                    <div className="flex items-center gap-4 rounded-lg border border-dashed border-border/60 p-4">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#2E2E2E] bg-[#1C1C1C]">
                            <Mail className="h-5 w-5 text-[#8E8E93]" />
                        </div>
                        <div className="flex-1">
                            <p className="text-sm font-medium">Gmail</p>
                            <p className="text-xs text-muted-foreground">
                                Scan inbox for subscription receipts
                            </p>
                        </div>
                        <Button variant="outline" className="min-h-12" onClick={onConnectGmail} disabled={isConnectingGmail}>
                            {isConnectingGmail ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
                            Connect
                            {!isConnectingGmail && <ExternalLink className="ml-1.5 h-3.5 w-3.5" />}
                        </Button>
                    </div>
                )}

                {/* Connected accounts list */}
                {accounts.map((account) => (
                    <div
                        key={account.id}
                        className="flex items-center gap-3 rounded-lg border border-border/80 bg-muted/30 px-3 py-2.5"
                    >
                        <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[#2E2E2E] bg-[#1C1C1C] flex-shrink-0">
                            <Mail className="h-4 w-4 text-[#8E8E93]" />
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium truncate">{account.email}</p>
                            <p className="text-xs text-muted-foreground">
                                {mounted && account.lastSyncedAt
                                    ? `Synced ${formatDistanceToNow(new Date(account.lastSyncedAt), { addSuffix: true })}`
                                    : mounted && account.connectedAt
                                        ? `Connected ${formatDistanceToNow(new Date(account.connectedAt), { addSuffix: true })}`
                                        : 'Processing...'}
                            </p>
                        </div>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-12 w-12 text-muted-foreground hover:text-destructive flex-shrink-0"
                            onClick={() => handleDisconnect(account.id, account.email)}
                            disabled={isPending}
                            title={`Disconnect ${account.email}`}
                        >
                            <X className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                ))}

                {/* Add another Gmail */}
                {isConnected && (
                    <Button variant="outline" className="min-h-12 w-full" onClick={onConnectGmail} disabled={isConnectingGmail}>
                        {isConnectingGmail ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlusCircle className="mr-2 h-4 w-4" />}
                        Add another Gmail
                    </Button>
                )}

                {/* Sync All Actions */}
                {isConnected && (
                    <div className="flex flex-col gap-2">
                        <SyncButton
                            userId={userId}
                            accountCount={accounts.length}
                            onSyncComplete={onAccountsChanged}
                        />
                        <SyncButton
                            userId={userId}
                            accountCount={accounts.length}
                            onSyncComplete={onAccountsChanged}
                            timeframe="730d" // ~24 months
                            variant="outline"
                            label="Deep Scan · 24 Months"
                        />
                    </div>
                )}

                {autoSyncError && onRetryAutoSync && (
                    <RetryError compact title="Automatic sync didn’t finish" message="Your connected accounts are still available. You can retry the scan." onRetry={onRetryAutoSync} />
                )}

                {/* Privacy note */}
                <div className="flex items-center gap-2 text-xs text-muted-foreground pt-1">
                    <ShieldCheck className="h-3.5 w-3.5 flex-shrink-0" />
                    <span>Read-only access. Tokens are AES-256 encrypted.</span>
                </div>
                    </>
                )}
            </CardContent>
        </Card>
    );
}
