import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { z } from 'zod';
import { getFirestoreAdmin } from '@/lib/firebase-admin';
import { encrypt } from '@/lib/encryption';
import { GMAIL_OAUTH_STATE_COOKIE, verifyGmailOAuthState } from '@/lib/gmail-oauth-state';
import { logger, requestIdFor, safeError } from '@/lib/logger';
import * as Sentry from '@sentry/nextjs';
import { trackServerEvent } from '@/lib/analytics-server';

const callbackQuerySchema = z.object({
    code: z.string().min(1).max(4096).optional(),
    state: z.string().min(32).max(128).optional(),
    error: z.string().max(256).optional(),
});

function getRedirectUri(request: NextRequest): string {
    const envUri = process.env.GOOGLE_REDIRECT_URI;
    if (envUri && !envUri.includes('localhost')) return envUri;
    const { host } = new URL(request.url);
    const actualProtocol = host.includes('localhost') ? 'http:' : 'https:';
    return `${actualProtocol}//${host}/api/gmail/callback`;
}

function getOAuth2Client(redirectUri: string) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) throw new Error('Google OAuth is not configured.');
    return new google.auth.OAuth2(clientId, clientSecret, redirectUri);
}

export async function GET(request: NextRequest) {
    const requestId = requestIdFor(request);
    const redirect = (path: string) => {
        const response = NextResponse.redirect(new URL(path, request.url));
        response.headers.set('X-Request-ID', requestId);
        response.cookies.set(GMAIL_OAUTH_STATE_COOKIE, '', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/api/gmail/callback',
            maxAge: 0,
        });
        return response;
    };

    const params = new URL(request.url).searchParams;
    const parsed = callbackQuerySchema.safeParse({
        code: params.get('code') ?? undefined,
        state: params.get('state') ?? undefined,
        error: params.get('error') ?? undefined,
    });
    const cookieState = request.cookies.get(GMAIL_OAUTH_STATE_COOKIE)?.value ?? null;
    const verifiedState = parsed.success
        ? verifyGmailOAuthState(parsed.data.state ?? null, cookieState)
        : null;

    if (!parsed.success || !verifiedState) {
        logger.warn('gmail', 'gmail_oauth_state_rejected', requestId);
        return redirect('/dashboard?sync=error');
    }

    if (parsed.data.error) {
        logger.warn('gmail', 'gmail_oauth_denied', requestId);
        return redirect('/dashboard?sync=denied');
    }

    if (!parsed.data.code) return redirect('/dashboard?sync=error');

    try {
        const oauth2Client = getOAuth2Client(getRedirectUri(request));
        const { tokens } = await oauth2Client.getToken(parsed.data.code);
        oauth2Client.setCredentials(tokens);

        const oauth2Api = google.oauth2({ version: 'v2', auth: oauth2Client });
        const { data: userInfo } = await oauth2Api.userinfo.get();
        const gmailAddress = z.string().email().safeParse(userInfo.email);
        if (!gmailAddress.success) throw new Error('Google did not return a valid account email.');

        const encryptedTokens = encrypt(JSON.stringify({
            access_token: tokens.access_token,
            refresh_token: tokens.refresh_token,
            expiry_date: tokens.expiry_date,
            token_type: tokens.token_type,
            scope: tokens.scope,
        }));

        const db = getFirestoreAdmin();
        const emailsRef = db.collection('users').doc(verifiedState.uid).collection('connectedEmails');
        const existing = await emailsRef.where('email', '==', gmailAddress.data).limit(1).get();
        if (!existing.empty) {
            await existing.docs[0].ref.update({ encryptedTokens, updatedAt: new Date().toISOString() });
        } else {
            await emailsRef.add({
                email: gmailAddress.data,
                encryptedTokens,
                connectedAt: new Date().toISOString(),
                lastSyncedAt: null,
                lastSyncCount: 0,
            });
        }

        await trackServerEvent(verifiedState.uid, 'gmail_connected', {});

        return redirect('/dashboard?sync=connected');
    } catch (error) {
        logger.error('gmail', 'gmail_oauth_failed', requestId, { operation: 'callback', ...safeError(error) });
        Sentry.captureException(new Error('Gmail OAuth callback failed'), {
            tags: { component: 'gmail_oauth', reason: 'callback_failed' },
        });
        return redirect('/dashboard?sync=error');
    }
}
