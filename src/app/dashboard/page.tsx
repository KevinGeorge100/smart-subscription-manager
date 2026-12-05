'use client';

import { useState, useMemo, useCallback, useEffect, Suspense, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams, useRouter } from 'next/navigation';
import { useUser, useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { getGmailConnectionStatus, syncSubscriptions } from '@/actions/gmail';
import type { ConnectedEmail } from '@/actions/gmail';
import { doc } from 'firebase/firestore';
import type { User, Subscription, SubscriptionFormData } from '@/types';

import { useSubscriptions } from '@/hooks/use-subscriptions';
import { useDashboardStats } from '@/hooks/use-dashboard-stats';
import { useAnalytics } from '@/hooks/use-analytics';
import { useAIInsights } from '@/hooks/use-ai-insights';

import { StatsCards } from './components/stats-cards';
import { FirstRunOnboarding } from './components/first-run-onboarding';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent } from '@/components/ui/card';

// Heavy components — lazy loaded to keep initial bundle lean
const FinancialPulse = dynamic(
    () => import('./components/financial-pulse').then((m) => ({ default: m.FinancialPulse })),
    {
        ssr: false,
        loading: () => (
            <Card className="glass border-border/80">
                <CardContent className="p-6">
                    <Skeleton className="h-52 w-full rounded-lg" />
                </CardContent>
            </Card>
        ),
    }
);

const QuickSyncCard = dynamic(
    () => import('./components/quick-sync-card').then((m) => ({ default: m.QuickSyncCard })),
    { ssr: false, loading: () => <Card className="glass border-border/80"><CardContent className="p-6"><Skeleton className="h-32 w-full rounded-lg" /></CardContent></Card> }
);

const KillListCard = dynamic(
    () => import('./components/kill-list-card').then((m) => ({ default: m.KillListCard })),
    { ssr: false, loading: () => <Card className="glass border-border/80"><CardContent className="p-6"><Skeleton className="h-24 w-full rounded-lg" /></CardContent></Card> }
);

const UpcomingRenewals = dynamic(
    () => import('./components/upcoming-renewals').then((m) => ({ default: m.UpcomingRenewals })),
    { ssr: false, loading: () => <Card className="glass border-border/80"><CardContent className="p-6"><Skeleton className="h-24 w-full rounded-lg" /></CardContent></Card> }
);

import { SubscriptionTable } from './components/subscription-table';
import { AddSubscriptionModal } from './components/add-subscription-modal';

import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { differenceInHours } from 'date-fns';
import { formatDistanceToNow } from 'date-fns';
import { RetryError } from '@/components/retry-error';
import { trackEvent } from '@/lib/analytics';

export default function DashboardPage() {
    const { user } = useUser();
    const firestore = useFirestore();

    // Shared Hooks
    const { subscriptions, isLoading, error: subscriptionsError, retry: retrySubscriptions, handleAdd, handleDelete, handleVerify } = useSubscriptions();
    const stats = useDashboardStats(subscriptions, isLoading);
    const { burnData, currentMonthLabel, annualSavings } = useAnalytics(subscriptions);
    const { insights, isLoading: isAIAnalysisLoading, error: insightsError, retry: retryInsights } = useAIInsights(subscriptions);
    const { toast } = useToast();
    const searchParams = useSearchParams();
    const router = useRouter();
    const dashboardViewTracked = useRef(false);

    useEffect(() => {
        if (dashboardViewTracked.current) return;
        trackEvent('dashboard_viewed', {});
        dashboardViewTracked.current = true;
    }, []);

    // Show toast feedback after Gmail OAuth redirect
    useEffect(() => {
        const sync = searchParams.get('sync');
        if (!sync) return;

        if (sync === 'connected') {
            toast({
                title: '✅ Gmail Connected!',
                description: 'Your Gmail account is now linked. Click "Sync" to scan for subscriptions.',
            });
            fetchGmailStatus(); // Refresh the account list immediately
        } else if (sync === 'denied') {
            toast({
                variant: 'destructive',
                title: 'Gmail Access Denied',
                description: 'You declined access. You can try connecting again anytime.',
            });
        } else if (sync === 'error') {
            toast({
                variant: 'destructive',
                title: 'Gmail Connection Failed',
                description: 'Something went wrong. Please try connecting again.',
            });
        }

        // Clean up the URL so the toast only shows once
        router.replace('/dashboard', { scroll: false });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [searchParams]);

    // Modal state
    const [modalOpen, setModalOpen] = useState(false);
    const [editingSubscription, setEditingSubscription] = useState<Subscription | null>(null);
    const [onboardingPreferenceLoadedFor, setOnboardingPreferenceLoadedFor] = useState<string | null>(null);
    const [dismissedOnboardingForUid, setDismissedOnboardingForUid] = useState<string | null>(null);
    const [hasReviewedSpendOutlook, setHasReviewedSpendOutlook] = useState(false);

    useEffect(() => {
        if (!user?.uid) {
            setOnboardingPreferenceLoadedFor(null);
            setDismissedOnboardingForUid(null);
            return;
        }

        const storageKey = `subzero:onboarding-dismissed:${user.uid}`;
        let dismissed = false;
        try {
            dismissed = window.localStorage.getItem(storageKey) === 'true';
        } catch {
            // If storage is unavailable, keep onboarding visible for this session.
        }
        setDismissedOnboardingForUid(dismissed ? user.uid : null);
        setOnboardingPreferenceLoadedFor(user.uid);
    }, [user?.uid]);

    // Gmail connection
    const [gmailAccounts, setGmailAccounts] = useState<ConnectedEmail[]>([]);
    const [gmailStatusLoading, setGmailStatusLoading] = useState(true);
    const [gmailStatusError, setGmailStatusError] = useState<Error | null>(null);
    const [autoSyncError, setAutoSyncError] = useState(false);
    const fetchGmailStatus = useCallback(async () => {
        if (!user?.uid) {
            setGmailStatusLoading(false);
            return;
        }
        setGmailStatusLoading(true);
        setGmailStatusError(null);
        try {
            const result = await getGmailConnectionStatus(user.uid);
            if (result.error) throw new Error(result.error);
            setGmailAccounts(result.accounts);
        } catch {
            setGmailAccounts([]);
            setGmailStatusError(new Error('Could not check connected Gmail accounts.'));
        } finally {
            setGmailStatusLoading(false);
        }
    }, [user?.uid]);

    const latestGmailSync = gmailAccounts
        .map((account) => account.lastSyncedAt ? new Date(account.lastSyncedAt) : null)
        .filter((date): date is Date => date instanceof Date && !Number.isNaN(date.getTime()))
        .sort((a, b) => b.getTime() - a.getTime())[0];

    useEffect(() => {
        fetchGmailStatus();
    }, [fetchGmailStatus]);

    const isSyncingRef = useRef(false);

    const runAutoSync = useCallback(async () => {
        if (!user?.uid || isSyncingRef.current) return;
        isSyncingRef.current = true;
        setAutoSyncError(false);
        try {
            const result = await syncSubscriptions(user.uid);
            if (!result.success) throw new Error(result.error ?? 'Gmail scan failed.');
            toast({
                title: 'Subscriptions refreshed',
                description: result.added ? `Found ${result.added} new subscriptions.` : 'No new subscriptions were found.',
            });
            await fetchGmailStatus();
        } catch (error) {
            console.error('Auto-sync error:', error);
            setAutoSyncError(true);
            toast({
                title: 'Automatic sync failed',
                description: 'Your subscriptions are unchanged. Retry the scan from this dashboard.',
                variant: 'destructive',
            });
        } finally {
            isSyncingRef.current = false;
        }
    }, [user?.uid, toast, fetchGmailStatus]);

    // Auto-sync logic
    useEffect(() => {
        if (gmailStatusLoading || gmailStatusError || gmailAccounts.length === 0 || !user?.uid) return;
        if (isSyncingRef.current) return;

        // Find the most recent sync across all accounts
        const syncDates = gmailAccounts
            .map(a => a.lastSyncedAt ? new Date(a.lastSyncedAt) : new Date(0))
            .sort((a, b) => b.getTime() - a.getTime());

        const lastSync = syncDates[0] || new Date(0);
        const hoursSinceSync = differenceInHours(new Date(), lastSync);

        if (hoursSinceSync >= 24) {
            // Auto-sync triggered (last sync was >= 24h ago)
            toast({
                title: "🔄 Auto-Syncing",
                description: "Updating your subscriptions from Gmail...",
            });
            void runAutoSync();
        }
    }, [gmailAccounts, gmailStatusLoading, gmailStatusError, user?.uid, toast, runAutoSync]);

    // Filter state (for preview table)
    const [searchTerm, setSearchTerm] = useState('');
    const [filterCategory, setFilterCategory] = useState('All');

    const userDocRef = useMemoFirebase(
        () => (user && firestore ? doc(firestore, 'users', user.uid) : null),
        [user, firestore]
    );
    const { error: profileError, retry: retryProfile } = useDoc<User>(userDocRef);

    const filteredSubscriptions = useMemo(() => {
        let subs = [...subscriptions];
        if (searchTerm) {
            subs = subs.filter((s) => s.name.toLowerCase().includes(searchTerm.toLowerCase()));
        }
        if (filterCategory !== 'All') {
            subs = subs.filter((s) => s.category === filterCategory);
        }
        subs.sort((a, b) => (a.renewalDate?.getTime?.() ?? 0) - (b.renewalDate?.getTime?.() ?? 0));
        // Show only upcoming 5 on the overview
        return subs.slice(0, 5);
    }, [subscriptions, searchTerm, filterCategory]);

    const handleEdit = (sub: Subscription) => {
        setEditingSubscription(sub);
        setModalOpen(true);
    };

    const handleOpenNewModal = () => {
        setEditingSubscription(null);
        setModalOpen(true);
    };

    const isConnectingGmailRef = useRef(false);
    const [isConnectingGmail, setIsConnectingGmail] = useState(false);
    const handleConnectGmail = useCallback(async () => {
        if (!user || isConnectingGmailRef.current) return;
        isConnectingGmailRef.current = true;
        setIsConnectingGmail(true);
        try {
            const idToken = await user.getIdToken();
            const response = await fetch('/api/gmail/connect', {
                method: 'POST',
                headers: { Authorization: `Bearer ${idToken}` },
                cache: 'no-store',
            });
            const result = await response.json() as { url?: string; error?: string };
            if (!response.ok || !result.url) {
                throw new Error(result.error ?? 'Could not start Gmail connection. Please try again.');
            }
            window.location.assign(result.url);
        } catch (error) {
            toast({
                title: 'Could not connect Gmail',
                description: error instanceof Error ? error.message : 'Please try again.',
                variant: 'destructive',
            });
            isConnectingGmailRef.current = false;
            setIsConnectingGmail(false);
        }
    }, [user, toast]);

    const dismissFirstRunOnboarding = () => {
        if (!user?.uid) return;
        try {
            window.localStorage.setItem(`subzero:onboarding-dismissed:${user.uid}`, 'true');
        } catch {
            // Keep the dismissal for this session if persistent storage is unavailable.
        }
        setDismissedOnboardingForUid(user.uid);
    };

    const reviewSpendOutlook = () => {
        setHasReviewedSpendOutlook(true);
        document.getElementById('spend-outlook')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    const showFirstRunOnboarding = Boolean(
        user?.uid &&
        onboardingPreferenceLoadedFor === user.uid &&
        dismissedOnboardingForUid !== user.uid &&
        !isLoading &&
        !subscriptionsError &&
        subscriptions.length === 0
    );

    const onFormSubmit = async (data: SubscriptionFormData) => {
        const saved = await handleAdd(data, editingSubscription);
        if (!saved) return;
        setModalOpen(false);
        setEditingSubscription(null);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <p className="mb-2 font-mono text-[10px] tracking-[0.16em] text-muted-foreground">PERSONAL SUBSCRIPTION CONTROL</p>
                    <h1 className="text-3xl font-bold tracking-[-0.035em] text-foreground sm:text-4xl">Recurring Ledger</h1>
                    <p className="mt-2 text-sm text-muted-foreground">Commitments, renewal dates, and estimated run-rate.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="inline-flex min-h-8 items-center gap-2 rounded-full border border-[#2E2E2E] bg-[#1C1C1C] px-3 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        <span className={`h-1.5 w-1.5 rounded-full ${gmailStatusLoading ? 'animate-pulse bg-[#8E8E93]' : gmailStatusError ? 'bg-[#FF5A5F]' : gmailAccounts.length ? 'bg-[#1EE3A8]' : 'bg-[#8E8E93]'}`} />
                        {gmailStatusLoading ? 'Checking sync' : gmailStatusError ? 'Sync status unavailable' : latestGmailSync ? `Synced ${formatDistanceToNow(latestGmailSync, { addSuffix: true })}` : gmailAccounts.length ? 'Gmail connected' : 'Gmail not linked'}
                    </span>
                    <Button onClick={handleOpenNewModal} className="min-h-12 px-4">
                        <Plus className="mr-1.5 h-4 w-4" />
                        Add Subscription
                    </Button>
                </div>
            </div>

            {showFirstRunOnboarding && (
                <FirstRunOnboarding
                    gmailConnected={gmailAccounts.length > 0}
                    isConnectingGmail={isConnectingGmail}
                    hasReviewedSpendOutlook={hasReviewedSpendOutlook}
                    onConnectGmail={handleConnectGmail}
                    onAddManualSubscription={handleOpenNewModal}
                    onReviewSpendOutlook={reviewSpendOutlook}
                    onDismiss={dismissFirstRunOnboarding}
                />
            )}

            {profileError && <RetryError compact title="Profile details didn’t load" message="Your dashboard is available, but your saved profile could not be checked." onRetry={retryProfile} />}

            {subscriptionsError ? (
                <RetryError title="Dashboard subscriptions didn’t load" message="Your spending totals and renewal list are unavailable until the subscription data can be reached." onRetry={retrySubscriptions} />
            ) : (
                <StatsCards stats={stats} isLoading={isLoading} />
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
                <div className="min-w-0 space-y-5 lg:col-span-8 lg:space-y-6">
                    {!subscriptionsError && <>
                        <FinancialPulse
                            data={burnData}
                            currentMonth={currentMonthLabel}
                            annualSavings={annualSavings}
                            subscriptions={subscriptions}
                        />
                        <SubscriptionTable
                            subscriptions={filteredSubscriptions}
                            isLoading={isLoading}
                            error={subscriptionsError}
                            onRetry={retrySubscriptions}
                            onAdd={handleOpenNewModal}
                            searchTerm={searchTerm}
                            onSearchChange={setSearchTerm}
                            filterCategory={filterCategory}
                            onCategoryChange={setFilterCategory}
                            onEdit={handleEdit}
                            onDelete={handleDelete}
                            onVerify={handleVerify}
                            isCompact={true}
                        />
                    </>}
                </div>
                <div className="min-w-0 space-y-5 lg:col-span-4 lg:space-y-6">
                    <QuickSyncCard
                        userId={user?.uid ?? ''}
                        accounts={gmailAccounts}
                        onConnectGmail={handleConnectGmail}
                        isConnectingGmail={isConnectingGmail}
                        onAccountsChanged={() => { setAutoSyncError(false); void fetchGmailStatus(); }}
                        isLoading={gmailStatusLoading}
                        error={gmailStatusError}
                        onRetry={fetchGmailStatus}
                        autoSyncError={autoSyncError}
                        onRetryAutoSync={runAutoSync}
                    />
                    {!subscriptionsError && <KillListCard insights={insights} isLoading={isAIAnalysisLoading} error={insightsError} onRetry={retryInsights} hasSubscriptions={subscriptions.length > 0} />}
                    <UpcomingRenewals subscriptions={subscriptions} isLoading={isLoading} error={subscriptionsError} onRetry={retrySubscriptions} />
                </div>
            </div>

            <AddSubscriptionModal
                open={modalOpen}
                onOpenChange={setModalOpen}
                onSubmit={onFormSubmit}
                editingSubscription={editingSubscription}
            />
        </div>
    );
}
