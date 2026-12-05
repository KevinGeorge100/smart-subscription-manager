import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { verifyRequestAuth } from '@/lib/auth';
import { createGmailOAuthState, GMAIL_OAUTH_STATE_COOKIE } from '@/lib/gmail-oauth-state';
import { logger, requestIdFor, safeError } from '@/lib/logger';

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

export async function POST(request: NextRequest) {
    const requestId = requestIdFor(request);

    try {
        const { uid } = await verifyRequestAuth(request);
        const { state, cookieValue } = createGmailOAuthState(uid);
        const oauth2Client = getOAuth2Client(getRedirectUri(request));
        const authUrl = oauth2Client.generateAuthUrl({
            access_type: 'offline',
            prompt: 'consent',
            scope: [
                'https://www.googleapis.com/auth/gmail.readonly',
                'https://www.googleapis.com/auth/userinfo.email',
                'https://www.googleapis.com/auth/userinfo.profile',
            ],
            state,
        });

        const response = NextResponse.json({ url: authUrl }, {
            headers: { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' },
        });
        response.cookies.set(GMAIL_OAUTH_STATE_COOKIE, cookieValue, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/api/gmail/callback',
            maxAge: 10 * 60,
        });
        return response;
    } catch (error) {
        const message = error instanceof Error ? error.message : '';
        const status = message.startsWith('Unauthorized:') ? 401 : 500;
        logger.error('gmail', 'gmail_oauth_failed', requestId, { operation: 'connect', ...safeError(error) });
        return NextResponse.json(
            { error: status === 401 ? 'Please sign in again before connecting Gmail.' : 'Could not start Gmail connection. Please try again.' },
            { status, headers: { 'X-Request-ID': requestId, 'Cache-Control': 'no-store' } }
        );
    }
}
