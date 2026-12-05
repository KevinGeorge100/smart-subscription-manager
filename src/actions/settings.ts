'use server';

import { getFirestoreAdmin, getAuthAdmin } from '@/lib/firebase-admin';
import { verifyAuth } from '@/lib/auth';
import { logger, safeError } from '@/lib/logger';
import { z } from 'zod';

const uidSchema = z.string().min(1).max(128);
const notificationSettingsSchema = z.object({
    email: z.boolean(),
    dashboard: z.boolean(),
}).strict();
const profileSchema = z.object({
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().max(80),
    photoURL: z.union([
        z.literal(''),
        z.string().url().max(2048).refine((value) => value.startsWith('https://'), 'Photo URL must use HTTPS.'),
    ]).optional(),
}).strict();

export async function updateNotificationSettings(
    userId: string,
    settings: { email: boolean; dashboard: boolean },
    idToken?: string
) {
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const uidResult = uidSchema.safeParse(userId);
        const settingsResult = notificationSettingsSchema.safeParse(settings);
        if (!uidResult.success || uidResult.data !== authUid) {
            return { success: false, error: 'Forbidden: Cannot modify another user settings' };
        }
        if (!settingsResult.success) return { success: false, error: 'Notification settings are invalid.' };

        const db = getFirestoreAdmin();
        await db.collection('users').doc(authUid).update({
            'settings.notifications': settingsResult.data
        });
        return { success: true };
    } catch (error: any) {
        logger.error('settings', 'server_action_failed', undefined, { operation: 'update_notifications', ...safeError(error) });
        return { success: false, error: error?.message || 'Failed to update settings' };
    }
}

export async function updateProfile(
    userId: string,
    data: { firstName: string; lastName: string; photoURL?: string },
    idToken?: string
) {
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const uidResult = uidSchema.safeParse(userId);
        const profileResult = profileSchema.safeParse(data);
        if (!uidResult.success || uidResult.data !== authUid) {
            return { success: false, error: 'Forbidden: Cannot update another user profile' };
        }
        if (!profileResult.success) {
            return { success: false, error: profileResult.error.issues[0]?.message ?? 'Profile details are invalid.' };
        }

        const profile = profileResult.data;

        const db = getFirestoreAdmin();
        const auth = getAuthAdmin();

        // Update Firestore user document
        await db.collection('users').doc(authUid).update({
            firstName: profile.firstName,
            lastName: profile.lastName,
            ...(profile.photoURL !== undefined ? { photoURL: profile.photoURL } : {}),
            updatedAt: new Date(),
        });

        // Also update Firebase Auth display name
        await auth.updateUser(authUid, {
            displayName: `${profile.firstName} ${profile.lastName}`.trim(),
            ...(profile.photoURL !== undefined ? { photoURL: profile.photoURL } : {}),
        });

        return { success: true };
    } catch (error: any) {
        logger.error('settings', 'server_action_failed', undefined, { operation: 'update_profile', ...safeError(error) });
        return { success: false, error: error?.message || 'Failed to update profile' };
    }
}

export async function deleteAccount(userId: string, idToken?: string) {
    try {
        const { uid: authUid } = await verifyAuth(idToken);
        const uidResult = uidSchema.safeParse(userId);
        if (!uidResult.success || uidResult.data !== authUid) {
            return { success: false, error: 'Forbidden: Cannot delete another user account' };
        }

        const db = getFirestoreAdmin();
        const auth = getAuthAdmin();

        // Delete all subcollections
        const batch = db.batch();

        const subsSnap = await db.collection('users').doc(authUid).collection('subscriptions').get();
        subsSnap.docs.forEach((d) => batch.delete(d.ref));

        const emailsSnap = await db.collection('users').doc(authUid).collection('connectedEmails').get();
        emailsSnap.docs.forEach((d) => batch.delete(d.ref));

        // Delete user document
        batch.delete(db.collection('users').doc(authUid));

        await batch.commit();

        // Delete Firebase Auth account
        await auth.deleteUser(authUid);

        return { success: true };
    } catch (error: any) {
        logger.error('settings', 'server_action_failed', undefined, { operation: 'delete_account', ...safeError(error) });
        return { success: false, error: error?.message || 'Failed to delete account' };
    }
}

