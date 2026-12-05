'use server';

/**
 * Server Actions for Subscription CRUD.
 * These run on the server and are called directly from client components.
 * They use Firebase Admin SDK for secure, privileged Firestore access.
 *
 * NOTE: revalidatePath is intentionally NOT called here.
 * The client uses Firestore realtime listeners (useCollection) which update
 * the UI instantly without needing a full RSC cache invalidation.
 * Calling revalidatePath caused a brief "Failed to load dashboard" crash.
 */

import { subscriptionFormSchema, SOURCES, type SubscriptionFormData, type SubscriptionSource } from '@/types';
import { z } from 'zod';
import { verifyAuth } from '@/lib/auth';
import { logger, safeError } from '@/lib/logger';
import { trackServerEvent } from '@/lib/analytics-server';

// ──────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────

async function getAdminFirestore() {
    const { getFirestoreAdmin } = await import('@/lib/firebase-admin');
    return getFirestoreAdmin();
}

const uidSchema = z.string().min(1).max(128);
const subscriptionIdSchema = z.string().min(1).max(128).refine((value) => !value.includes('/'));
const sourceSchema = z.enum(SOURCES);
const validatedSubscriptionSchema = subscriptionFormSchema.extend({
    sourceEmailId: z.string().max(512).optional(),
});
const updateSubscriptionSchema = validatedSubscriptionSchema.partial().refine(
    (value) => Object.keys(value).length > 0,
    'At least one subscription field is required.'
);

// ──────────────────────────────────────────────
// Add Subscription
// ──────────────────────────────────────────────

export async function addSubscription(
    userId: string,
    data: SubscriptionFormData,
    source: SubscriptionSource = 'manual',
    idToken?: string
) {
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const uidResult = uidSchema.safeParse(userId);
        if (!uidResult.success || uidResult.data !== authUid) {
            return { success: false, error: 'Forbidden: Cannot modify another user subscriptions' };
        }
        const subscriptionResult = validatedSubscriptionSchema.safeParse(data);
        const sourceResult = sourceSchema.safeParse(source);
        if (!subscriptionResult.success || !sourceResult.success) {
            return { success: false, error: subscriptionResult.error?.issues[0]?.message ?? 'Invalid subscription source.' };
        }

        const db = await getAdminFirestore();
        const ref = db.collection('users').doc(authUid).collection('subscriptions').doc();

        await ref.set({
            ...subscriptionResult.data,
            id: ref.id,
            userId: authUid,
            source: sourceResult.data,
            verified: sourceResult.data === 'manual',
            originalCurrency: 'INR',
            amountInBaseCurrency: subscriptionResult.data.amount,
            renewalDate: subscriptionResult.data.renewalDate,
            createdAt: new Date(),
            updatedAt: new Date(),
        });

        if (sourceResult.data === 'manual') {
            await trackServerEvent(authUid, 'subscription_added_manual', {});
        }

        return { success: true, id: ref.id };
    } catch (error: any) {
        logger.error('subscriptions', 'server_action_failed', undefined, { operation: 'add_subscription', ...safeError(error) });
        return { success: false, error: error?.message || 'Failed to add subscription' };
    }
}

export async function verifySubscription(userId: string, subscriptionId: string, idToken?: string) {
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const uidResult = uidSchema.safeParse(userId);
        const idResult = subscriptionIdSchema.safeParse(subscriptionId);
        if (!uidResult.success || uidResult.data !== authUid) {
            return { success: false, error: 'Forbidden: Cannot verify another user subscription' };
        }
        if (!idResult.success) return { success: false, error: 'Invalid subscription ID.' };

        const db = await getAdminFirestore();
        await db.collection('users').doc(authUid).collection('subscriptions').doc(idResult.data).update({
            verified: true,
            updatedAt: new Date(),
        });
        return { success: true };
    } catch (error: any) {
        logger.error('subscriptions', 'server_action_failed', undefined, { operation: 'verify_subscription', ...safeError(error) });
        return { success: false, error: error?.message || 'Failed to verify subscription' };
    }
}

// ──────────────────────────────────────────────
// Update Subscription
// ──────────────────────────────────────────────

export async function updateSubscription(
    userId: string,
    subscriptionId: string,
    data: Partial<SubscriptionFormData>,
    idToken?: string
) {
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const uidResult = uidSchema.safeParse(userId);
        const idResult = subscriptionIdSchema.safeParse(subscriptionId);
        const dataResult = updateSubscriptionSchema.safeParse(data);
        if (!uidResult.success || uidResult.data !== authUid) {
            return { success: false, error: 'Forbidden: Cannot modify another user subscriptions' };
        }
        if (!idResult.success || !dataResult.success) {
            return { success: false, error: dataResult.error?.issues[0]?.message ?? 'Invalid subscription update.' };
        }

        const db = await getAdminFirestore();
        const ref = db
            .collection('users')
            .doc(authUid)
            .collection('subscriptions')
            .doc(idResult.data);

        await ref.update({
            ...dataResult.data,
            updatedAt: new Date(),
        });

        return { success: true };
    } catch (error: any) {
        logger.error('subscriptions', 'server_action_failed', undefined, { operation: 'update_subscription', ...safeError(error) });
        return { success: false, error: error?.message || 'Failed to update subscription' };
    }
}

// ──────────────────────────────────────────────
// Delete Subscription
// ──────────────────────────────────────────────

export async function deleteSubscription(userId: string, subscriptionId: string, idToken?: string) {
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const uidResult = uidSchema.safeParse(userId);
        const idResult = subscriptionIdSchema.safeParse(subscriptionId);
        if (!uidResult.success || uidResult.data !== authUid) {
            return { success: false, error: 'Forbidden: Cannot delete another user subscription' };
        }
        if (!idResult.success) return { success: false, error: 'Invalid subscription ID.' };

        const db = await getAdminFirestore();
        await db
            .collection('users')
            .doc(authUid)
            .collection('subscriptions')
            .doc(idResult.data)
            .delete();

        return { success: true };
    } catch (error: any) {
        logger.error('subscriptions', 'server_action_failed', undefined, { operation: 'delete_subscription', ...safeError(error) });
        return { success: false, error: error?.message || 'Failed to delete subscription' };
    }
}

