'use client';

import { useMemo, useCallback } from 'react';
import { useUser, useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, updateDoc, query, orderBy, limit, Timestamp } from 'firebase/firestore';
import type { Notification } from '@/types';
import { useToast } from '@/hooks/use-toast';

export function useNotifications() {
    const { user, isUserLoading } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();

    const notificationsQuery = useMemoFirebase(
        () => (user && firestore
            ? query(
                collection(firestore, 'users', user.uid, 'notifications'),
                orderBy('createdAt', 'desc'),
                limit(20)
            )
            : null),
        [user, firestore]
    );

    const { data: notifications, isLoading, error, retry } = useCollection<Notification>(notificationsQuery);

    const unreadCount = useMemo(() => {
        if (!notifications) return 0;
        return notifications.filter(n => !n.read).length;
    }, [notifications]);

    const markAsRead = useCallback(async (id: string) => {
        if (!user || !firestore) return;
        try {
            const ref = doc(firestore, 'users', user.uid, 'notifications', id);
            await updateDoc(ref, { read: true });
        } catch (error) {
            console.error('Failed to mark notification as read:', error);
            toast({ title: 'Could not update notification', description: 'Please try again.', variant: 'destructive' });
        }
    }, [user, firestore, toast]);

    const markAllAsRead = useCallback(async () => {
        if (!user || !firestore || !notifications) return;
        const unread = notifications.filter(n => !n.read);
        try {
            await Promise.all(unread.map(n => {
                const ref = doc(firestore, 'users', user.uid, 'notifications', n.id);
                return updateDoc(ref, { read: true });
            }));
        } catch (error) {
            console.error('Failed to mark all as read:', error);
            toast({ title: 'Could not update notifications', description: 'Please try again.', variant: 'destructive' });
        }
    }, [user, firestore, notifications, toast]);

    return {
        notifications,
        isLoading: isUserLoading || isLoading,
        error,
        retry,
        unreadCount,
        markAsRead,
        markAllAsRead
    };
}
