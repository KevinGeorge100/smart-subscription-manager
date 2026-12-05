import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const GMAIL_OAUTH_STATE_COOKIE = 'subzero_gmail_oauth_state';
const STATE_TTL_MS = 10 * 60 * 1000;

interface StateCookiePayload {
    uid: string;
    nonce: string;
    expiresAt: number;
}

function getSigningSecret(): string {
    const secret = process.env.GOOGLE_CLIENT_SECRET;
    if (!secret) throw new Error('Google OAuth is not configured.');
    return secret;
}

function sign(payload: string): string {
    return createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
}

export function createGmailOAuthState(uid: string): { state: string; cookieValue: string } {
    const nonce = randomBytes(32).toString('base64url');
    const payload: StateCookiePayload = {
        uid,
        nonce,
        expiresAt: Date.now() + STATE_TTL_MS,
    };
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const cookieValue = `${encodedPayload}.${sign(encodedPayload)}`;

    return { state: nonce, cookieValue };
}

export function verifyGmailOAuthState(
    state: string | null,
    cookieValue: string | null
): { uid: string } | null {
    if (!state || !cookieValue) return null;

    const [encodedPayload, suppliedSignature, ...extra] = cookieValue.split('.');
    if (!encodedPayload || !suppliedSignature || extra.length > 0) return null;

    try {
        const expectedSignature = sign(encodedPayload);
        const supplied = Buffer.from(suppliedSignature, 'base64url');
        const expected = Buffer.from(expectedSignature, 'base64url');
        if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;

        const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as StateCookiePayload;
        if (
            typeof payload.uid !== 'string' || payload.uid.length === 0 ||
            typeof payload.nonce !== 'string' || typeof payload.expiresAt !== 'number' ||
            payload.expiresAt < Date.now()
        ) return null;

        const stateBuffer = Buffer.from(state);
        const nonceBuffer = Buffer.from(payload.nonce);
        if (stateBuffer.length !== nonceBuffer.length || !timingSafeEqual(stateBuffer, nonceBuffer)) return null;

        return { uid: payload.uid };
    } catch {
        return null;
    }
}
