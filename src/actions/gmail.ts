'use server';

/**
 * Gmail Server Actions — Multi-Account Support
 *
 * getGmailConnectionStatus — returns all connected Gmail accounts for a user.
 * syncSubscriptions        — scans ALL connected Gmail inboxes and aggregates results.
 * disconnectGmail          — removes a specific connected Gmail account.
 */

import { getFirestoreAdmin } from '@/lib/firebase-admin';
import { revalidatePath } from 'next/cache';
import { verifyAuth } from '@/lib/auth';
import { logger, newRequestId, safeError } from '@/lib/logger';
import { z } from 'zod';

// ── Types ─────────────────────────────────────────────────────────────────────

const userIdSchema = z.string().min(1).max(128);
const accountIdSchema = z.string().min(1).max(128).refine((value) => !value.includes('/'));
const syncTimeframeSchema = z.enum(['30d', '730d']);

export interface ConnectedEmail {
    id: string;
    email: string;
    connectedAt: string;
    lastSyncedAt: string | null;
    lastSyncCount: number;
}

// ── Exported Server Actions ───────────────────────────────────────────────────

/**
 * Returns all Gmail accounts connected by this user.
 */
export async function getGmailConnectionStatus(userId: string, idToken?: string): Promise<{
    connected: boolean;
    accounts: ConnectedEmail[];
    error?: string;
}> {
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const userIdResult = userIdSchema.safeParse(userId);
        if (!userIdResult.success || userIdResult.data !== authUid) {
            return { connected: false, accounts: [], error: 'Forbidden: Cannot access another user Gmail status' };
        }

        const db = getFirestoreAdmin();
        const snapshot = await db
            .collection('users').doc(authUid)
            .collection('connectedEmails')
            .orderBy('connectedAt', 'asc')
            .get();

        if (snapshot.empty) return { connected: false, accounts: [] };

        const accounts: ConnectedEmail[] = snapshot.docs.map((doc) => ({
            id: doc.id,
            email: doc.data().email as string,
            connectedAt: doc.data().connectedAt as string,
            lastSyncedAt: doc.data().lastSyncedAt as string | null,
            lastSyncCount: (doc.data().lastSyncCount as number) ?? 0,
        }));

        return { connected: true, accounts };
    } catch (error: any) {
        logger.error('gmail', 'gmail_status_failed', undefined, safeError(error));
        return { connected: false, accounts: [], error: error?.message };
    }
}

/**
 * Syncs ALL connected Gmail accounts for the user.
 * Scans each inbox, batches emails through Gemini AI, saves detected subscriptions.
 */
export async function syncSubscriptions(
    userId: string,
    timeframe: string = '30d',
    idToken?: string
): Promise<{
    success: boolean;
    added?: number;
    scanned?: number;
    accountsScanned?: number;
    error?: string;
}> {
    const requestId = newRequestId();
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const userIdResult = userIdSchema.safeParse(userId);
        const timeframeResult = syncTimeframeSchema.safeParse(timeframe);
        if (!userIdResult.success || userIdResult.data !== authUid) {
            logger.warn('gmail', 'authorization_denied', requestId, { operation: 'sync' });
            return { success: false, error: 'Forbidden: Cannot sync another user subscriptions' };
        }
        if (!timeframeResult.success) return { success: false, error: 'Unsupported Gmail scan timeframe.' };
        const { syncSubscriptionsForUser } = await import('@/lib/gmail-sync');
        const result = await syncSubscriptionsForUser(authUid, timeframeResult.data);
        if (!result.success) return { success: false, error: 'Gmail sync failed. Please retry.' };
        if (result.skipped) return { success: false, error: 'No Gmail accounts connected.' };
        revalidatePath('/dashboard');
        return { success: true, added: result.added, scanned: result.scanned, accountsScanned: result.accountsScanned };
    } catch (error) {
        logger.error('gmail', 'gmail_sync_failed', requestId, safeError(error));
        return { success: false, error: 'Gmail sync failed. Please retry.' };
    }
}

/**
 * Removes a specific connected Gmail account for this user.
 */
export async function disconnectGmail(
    userId: string,
    accountId: string,
    idToken?: string
): Promise<{ success: boolean; error?: string }> {
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const userIdResult = userIdSchema.safeParse(userId);
        const accountIdResult = accountIdSchema.safeParse(accountId);
        if (!userIdResult.success || userIdResult.data !== authUid) {
            return { success: false, error: 'Forbidden: Cannot disconnect another user account' };
        }
        if (!accountIdResult.success) return { success: false, error: 'Invalid Gmail account ID.' };

        const db = getFirestoreAdmin();
        await db
            .collection('users').doc(authUid)
            .collection('connectedEmails').doc(accountIdResult.data)
            .delete();

        revalidatePath('/dashboard');
        return { success: true };
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        logger.error('gmail', 'gmail_disconnect_failed', undefined, safeError(error));
        return { success: false, error: message };
    }
}
