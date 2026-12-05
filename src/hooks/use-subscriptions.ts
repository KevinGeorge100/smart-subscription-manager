'use client';

import { useMemo, useState, useCallback } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import type { Subscription, SubscriptionFormData } from '@/types';
import { toINR } from '@/lib/finance-utils';
import { useToast } from '@/hooks/use-toast';
import { addSubscription, deleteSubscription, updateSubscription, verifySubscription } from '@/actions/subscriptions';

export function useSubscriptions() {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();

    const subscriptionsQuery = useMemoFirebase(
        () => (user && firestore ? collection(firestore, 'users', user.uid, 'subscriptions') : null),
        [user, firestore]
    );
    const { data: rawSubscriptions, isLoading, error, retry } = useCollection<Subscription>(subscriptionsQuery);
    const subscriptionsAreLoading = isLoading || Boolean(
        subscriptionsQuery && !error && rawSubscriptions === null
    );

    const processedSubscriptions: Subscription[] = useMemo(() => {
        if (!rawSubscriptions) return [];
        return rawSubscriptions
            .map((sub) => {
                let renewalDate: Date | null = null;
                if (sub.renewalDate && typeof (sub.renewalDate as any).toDate === 'function') {
                    renewalDate = (sub.renewalDate as any).toDate();
                } else if (sub.renewalDate instanceof Date && !isNaN(sub.renewalDate.getTime())) {
                    renewalDate = sub.renewalDate;
                }
                if (!renewalDate) return null;
                const amount = typeof sub.amount === 'number' && !isNaN(sub.amount) ? sub.amount : 0;
                const originalCurrency = sub.originalCurrency ?? 'INR';
                return {
                    ...sub,
                    id: sub.id || '',
                    amount,
                    originalCurrency,
                    amountInBaseCurrency: toINR(amount, originalCurrency),
                    verified: sub.verified ?? sub.source === 'manual',
                    renewalDate,
                    source: sub.source ?? 'manual',
                } as Subscription;
            })
            .filter((sub): sub is Subscription => sub !== null);
    }, [rawSubscriptions]);

    // Simple optimistic deletion set — IDs removed locally before Firestore confirms
    const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());

    // Merge: hide optimistically deleted items from the live list
    const optimisticSubs = useMemo(
        () => processedSubscriptions.filter((s) => !deletedIds.has(s.id)),
        [processedSubscriptions, deletedIds]
    );

    // Clear stale deletedIds once Firestore confirms removal (ID no longer in live list)
    useMemo(() => {
        if (deletedIds.size === 0) return;
        const liveIds = new Set(processedSubscriptions.map((s) => s.id));
        const stale = [...deletedIds].filter((id) => !liveIds.has(id));
        if (stale.length > 0) setDeletedIds((prev) => {
            const next = new Set(prev);
            stale.forEach((id) => next.delete(id));
            return next;
        });
    }, [processedSubscriptions, deletedIds]);


    const handleAdd = useCallback(
        async (data: SubscriptionFormData, editingSubscription: Subscription | null = null) => {
            if (!user) return false;
            try {
                const idToken = await user.getIdToken();
                const result = editingSubscription
                    ? await updateSubscription(user.uid, editingSubscription.id, data, idToken)
                    : await addSubscription(user.uid, data, 'manual', idToken);
                if (!result.success) throw new Error(result.error ?? 'Subscription could not be saved.');
                toast({
                    title: editingSubscription ? 'Updated' : 'Added',
                    description: editingSubscription ? `${data.name} has been updated.` : `${data.name} is now being tracked.`,
                });
                return true;
            } catch (error) {
                toast({
                    title: 'Could not save subscription',
                    description: error instanceof Error ? error.message : 'Please try again.',
                    variant: 'destructive',
                });
                return false;
            }
        },
        [user, toast]
    );

    const handleDelete = useCallback(
        async (id: string) => {
            if (!user) return;
            // Immediately hide from UI
            setDeletedIds((prev) => new Set(prev).add(id));
            try {
                const idToken = await user.getIdToken();
                const result = await deleteSubscription(user.uid, id, idToken);
                if (!result.success) throw new Error(result.error ?? 'Subscription could not be deleted.');
                toast({ title: 'Deleted', description: 'Subscription removed.' });
            } catch {
                // Rollback the optimistic removal
                setDeletedIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
                toast({ title: 'Error', description: 'Failed to delete subscription.', variant: 'destructive' });
            }
        },
        [user, toast]
    );

    const handleVerify = useCallback(
        async (id: string) => {
            if (!user) return;
            try {
                const idToken = await user.getIdToken();
                const result = await verifySubscription(user.uid, id, idToken);
                if (!result.success) throw new Error(result.error ?? 'Subscription could not be verified.');
                toast({ title: '✓ Verified', description: 'Subscription confirmed as accurate.' });
            } catch (error) {
                toast({ title: 'Could not verify subscription', description: error instanceof Error ? error.message : 'Please try again.', variant: 'destructive' });
            }
        },
        [user, toast]
    );

    return {
        subscriptions: optimisticSubs,
        isLoading: subscriptionsAreLoading,
        error,
        retry,
        handleAdd,
        handleDelete,
        handleVerify,
    };
}
