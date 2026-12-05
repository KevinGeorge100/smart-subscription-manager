'use server';

/**
 * Gmail Server Actions — Multi-Account Support
 *
 * getGmailConnectionStatus — returns all connected Gmail accounts for a user.
 * syncSubscriptions        — scans ALL connected Gmail inboxes and aggregates results.
 * disconnectGmail          — removes a specific connected Gmail account.
 */

import { getFirestoreAdmin } from '@/lib/firebase-admin';
import { decrypt } from '@/lib/encryption';
import { google } from 'googleapis';
import { detectSubscriptions } from '@/lib/genkit/flows/detect-subscriptions';
import { addSubscription } from './subscriptions';
import { revalidatePath } from 'next/cache';
import { verifyAuth } from '@/lib/auth';
import { durationMs, logger, newRequestId, safeError } from '@/lib/logger';
import { z } from 'zod';
import { trackServerEvent } from '@/lib/analytics-server';

// ── Types ─────────────────────────────────────────────────────────────────────

interface StoredTokens {
    access_token: string | null;
    refresh_token: string | null;
    expiry_date: number | null;
    token_type: string | null;
    scope: string | null;
}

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

// ── Helper: build a Gmail client from a token document ────────────────────────

async function buildGmailClientFromDoc(
    userId: string,
    docId: string,
    encryptedTokens: string
) {
    const tokens: StoredTokens = JSON.parse(decrypt(encryptedTokens));

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    // redirectUri is not needed for token refresh — use env var or a safe fallback
    const redirectUri = process.env.GOOGLE_REDIRECT_URI ?? 'https://smart-subscription-manager.vercel.app/api/gmail/callback';

    if (!clientId || !clientSecret) {
        throw new Error('Missing Google OAuth environment variables on the server (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET).');
    }

    const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);
    oauth2Client.setCredentials({
        access_token: tokens.access_token ?? undefined,
        refresh_token: tokens.refresh_token ?? undefined,
        expiry_date: tokens.expiry_date ?? undefined,
        token_type: tokens.token_type ?? undefined,
        scope: tokens.scope ?? undefined,
    });

    // Auto-refresh and persist new tokens when access_token expires
    oauth2Client.on('tokens', async (newTokens) => {
        const updated: StoredTokens = {
            ...tokens,
            access_token: newTokens.access_token ?? tokens.access_token,
            expiry_date: newTokens.expiry_date ?? tokens.expiry_date,
            refresh_token: newTokens.refresh_token ?? tokens.refresh_token,
        };
        const { encrypt } = await import('@/lib/encryption');
        const db = getFirestoreAdmin();
        await db
            .collection('users').doc(userId)
            .collection('connectedEmails').doc(docId)
            .update({ encryptedTokens: encrypt(JSON.stringify(updated)) });
    });

    return google.gmail({ version: 'v1', auth: oauth2Client });
}

// ── Helper: decode Gmail base64url payload ────────────────────────────────────

function decodeBase64(encoded: string): string {
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
    return Buffer.from(normalized, 'base64').toString('utf-8');
}

// ── Helper: extract plain text from MIME parts ────────────────────────────────

function extractTextFromPayload(payload: any): string {
    if (!payload) return '';

    let plainText = '';
    let htmlText = '';

    const traverse = (part: any) => {
        if (!part) return;

        // Sometimes data is at the top level
        if (part.mimeType === 'text/plain' && part.body?.data) {
            plainText += decodeBase64(part.body.data) + '\n';
        } else if (part.mimeType === 'text/html' && part.body?.data) {
            htmlText += decodeBase64(part.body.data) + '\n';
        }

        // Traverse nested parts (multipart/alternative, multipart/mixed)
        if (part.parts && Array.isArray(part.parts)) {
            for (const nested of part.parts) {
                traverse(nested);
            }
        }
    };

    traverse(payload);

    if (plainText.trim()) {
        return plainText.trim();
    }

    // Fallback to HTML, strip basic tags to reduce token payload
    if (htmlText.trim()) {
        return htmlText
            .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
            .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
            .replace(/<[^>]+>/g, ' ')  // Strip HTML tags
            .replace(/\s+/g, ' ')      // Normalize whitespace
            .replace(/&nbsp;/ig, ' ')  // Strip common HTML entities
            .trim();
    }

    // Last resort block: checking top level `body.data` for unknown mimes
    if (payload.body?.data) {
        return decodeBase64(payload.body.data)
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    return '';
}

// ── Helper: scan one Gmail inbox ──────────────────────────────────────────────

async function scanGmailAccount(
    gmail: ReturnType<typeof google.gmail>,
    accountLabel: string,
    timeframe: string = '30d'
): Promise<{ text: string; messageId: string }[]> {
    const query =
        `(invoice OR receipt OR subscription OR billed OR "payment confirmation") newer_than:${timeframe}`;

    const listResponse = await gmail.users.messages.list({
        userId: 'me',
        q: query,
        maxResults: timeframe === '30d' ? 50 : 200, // Increase results for historical scans
    });

    const messages = listResponse.data.messages ?? [];
    if (messages.length === 0) return [];

    const emailTexts: { text: string; messageId: string }[] = [];

    await Promise.allSettled(
        messages.map(async (msg) => {
            if (!msg.id) return;

            const fullMsg = await gmail.users.messages.get({
                userId: 'me',
                id: msg.id,
                format: 'full',
            });

            const payload = fullMsg.data.payload;
            const text = extractTextFromPayload(payload);

            const subject =
                payload?.headers?.find((h) => h.name?.toLowerCase() === 'subject')?.value ?? '';

            if (text.trim()) {
                // Prefix with account so AI knows which inbox this came from
                emailTexts.push({
                    text: `[Account: ${accountLabel}]\nSubject: ${subject}\n\n${text}`,
                    messageId: msg.id,
                });
            }
        })
    );

    return emailTexts;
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
    const startedAt = performance.now();
    logger.info('gmail', 'gmail_sync_started', requestId);
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const userIdResult = userIdSchema.safeParse(userId);
        const timeframeResult = syncTimeframeSchema.safeParse(timeframe);
        if (!userIdResult.success || userIdResult.data !== authUid) {
            logger.warn('gmail', 'authorization_denied', requestId, { operation: 'sync' });
            return { success: false, error: 'Forbidden: Cannot sync another user subscriptions' };
        }
        if (!timeframeResult.success) return { success: false, error: 'Unsupported Gmail scan timeframe.' };

        const db = getFirestoreAdmin();
        const snapshot = await db
            .collection('users').doc(authUid)
            .collection('connectedEmails')
            .get();

        if (snapshot.empty) {
            logger.info('gmail', 'gmail_sync_completed', requestId, { status: 'no_accounts', durationMs: durationMs(startedAt), accountsProcessed: 0, emailsScanned: 0, subscriptionsDetected: 0 });
            return { success: false, error: 'No Gmail accounts connected.' };
        }

        // ── Scan each account and collect all email texts ──────────────────────
        const allEmailTexts: { text: string; messageId: string }[] = [];

        const scanResults = await Promise.allSettled(
            snapshot.docs.map(async (doc) => {
                const { email, encryptedTokens } = doc.data() as {
                    email: string;
                    encryptedTokens: string;
                };

                const gmail = await buildGmailClientFromDoc(authUid, doc.id, encryptedTokens);
                const texts = await scanGmailAccount(gmail, email, timeframeResult.data);
                allEmailTexts.push(...texts);
            })
        );
        if (scanResults.some((result) => result.status === 'rejected')) {
            logger.warn('gmail', 'gmail_sync_failed', requestId, { operation: 'account_scan', durationMs: durationMs(startedAt) });
        }

        if (allEmailTexts.length === 0) {
            const now = new Date().toISOString();
            await Promise.allSettled(
                snapshot.docs.map((doc) =>
                    doc.ref.update({ lastSyncedAt: now, lastSyncCount: 0 })
                )
            );
            logger.info('gmail', 'gmail_sync_completed', requestId, { durationMs: durationMs(startedAt), accountsProcessed: snapshot.size, emailsScanned: 0, subscriptionsDetected: 0 });
            await trackServerEvent(authUid, 'subscriptions_synced_gmail', { outcome: 'success' });
            return {
                success: true,
                added: 0,
                scanned: 0,
                accountsScanned: snapshot.size,
            };
        }

        // ── Run Genkit AI extraction across all emails ─────────────────────────
        const { data: detected, debug } = await detectSubscriptions(allEmailTexts);

        // ── Save each detected subscription (with deduplication) ───────────────
        // Fetch existing subscription names to avoid adding duplicates
        const existingSnap = await db
            .collection('users').doc(authUid)
            .collection('subscriptions')
            .get();

        const existingNames = new Set(
            existingSnap.docs.map((d) =>
                (d.data().name as string || '').toLowerCase().trim()
            )
        );

        const existingEmailIds = new Set(
            existingSnap.docs
                .map((d) => d.data().sourceEmailId as string | undefined)
                .filter(Boolean) as string[]
        );

        let added = 0;
        // Process sequentially so existingNames/existingEmailIds stay consistent
        for (const sub of detected) {
            const normalizedName = (sub.name || '').toLowerCase().trim();
            // Skip if same name already tracked
            if (existingNames.has(normalizedName)) continue;
            // Skip if this exact email was already the source of a saved subscription
            if (sub.sourceEmailId && existingEmailIds.has(sub.sourceEmailId)) continue;

            const result = await addSubscription(
                authUid,
                {
                    name: sub.name,
                    amount: sub.amount,
                    billingCycle: sub.billingCycle,
                    category: sub.category,
                    renewalDate: sub.renewalDate,
                    sourceEmailId: sub.sourceEmailId,
                },
                'ai-detected',
                idToken
            );
            if (result.success) {
                added++;
                existingNames.add(normalizedName);
                if (sub.sourceEmailId) existingEmailIds.add(sub.sourceEmailId);
            }
        }

        // ── Update lastSyncedAt on each connected email doc ────────────────────
        const now = new Date().toISOString();
        await Promise.allSettled(
            snapshot.docs.map((doc) =>
                doc.ref.update({ lastSyncedAt: now, lastSyncCount: added })
            )
        );



        logger.info('gmail', 'gmail_sync_completed', requestId, { durationMs: durationMs(startedAt), accountsProcessed: snapshot.size, emailsScanned: allEmailTexts.length, subscriptionsDetected: detected.length });
        await trackServerEvent(authUid, 'subscriptions_synced_gmail', { outcome: 'success' });
        return {
            success: true,
            added,
            scanned: allEmailTexts.length,
            accountsScanned: snapshot.size,
        };
    } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        logger.error('gmail', 'gmail_sync_failed', requestId, { durationMs: durationMs(startedAt), ...safeError(error) });
        return { success: false, error: message };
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
