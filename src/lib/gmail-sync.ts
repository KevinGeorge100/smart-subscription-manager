import 'server-only';

import { google } from 'googleapis';
import { getFirestoreAdmin } from '@/lib/firebase-admin';
import { decrypt, encrypt } from '@/lib/encryption';
import { detectSubscriptions } from '@/lib/genkit/flows/detect-subscriptions';
import { addSubscriptionForVerifiedUser } from '@/lib/subscription-service';
import { durationMs, logger, newRequestId, safeError } from '@/lib/logger';
import { trackServerEvent } from '@/lib/analytics-server';

interface StoredTokens { access_token: string | null; refresh_token: string | null; expiry_date: number | null; token_type: string | null; scope: string | null }

function extractText(payload: any): string {
  const plain: string[] = [];
  const html: string[] = [];
  const walk = (part: any) => {
    if (!part) return;
    if (part.body?.data) {
      const text = Buffer.from(part.body.data.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
      if (part.mimeType === 'text/plain') plain.push(text);
      else if (part.mimeType === 'text/html') html.push(text);
    }
    if (Array.isArray(part.parts)) part.parts.forEach(walk);
  };
  walk(payload);
  if (plain.length) return plain.join('\n').trim();
  if (html.length) return html.join('\n').replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();
  return '';
}

async function readAccountEmails(uid: string, accountId: string, encrypted: string, label: string, timeframe: '30d' | '730d') {
  const tokens: StoredTokens = JSON.parse(decrypt(encrypted));
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) throw new Error('Gmail OAuth is not configured');
  const auth = new google.auth.OAuth2(clientId, clientSecret, process.env.GOOGLE_REDIRECT_URI);
  auth.setCredentials({
    access_token: tokens.access_token ?? undefined,
    refresh_token: tokens.refresh_token ?? undefined,
    expiry_date: tokens.expiry_date ?? undefined,
    token_type: tokens.token_type ?? undefined,
    scope: tokens.scope ?? undefined,
  });
  auth.on('tokens', async (next) => {
    const updated = { ...tokens, ...next };
    await getFirestoreAdmin().collection('users').doc(uid).collection('connectedEmails').doc(accountId)
      .update({ encryptedTokens: encrypt(JSON.stringify(updated)) });
  });
  const gmail = google.gmail({ version: 'v1', auth });
  const listed = await gmail.users.messages.list({ userId: 'me', q: `(invoice OR receipt OR subscription OR billed OR "payment confirmation") newer_than:${timeframe}`, maxResults: timeframe === '30d' ? 50 : 200 });
  const messages = listed.data.messages ?? [];
  const results = await Promise.allSettled(messages.filter((m) => m.id).map(async (message) => {
    const response = await gmail.users.messages.get({ userId: 'me', id: message.id!, format: 'full' });
    const text = extractText(response.data.payload);
    const subject = response.data.payload?.headers?.find((header) => header.name?.toLowerCase() === 'subject')?.value ?? '';
    return text ? { text: `[Account: ${label}]\nSubject: ${subject}\n\n${text}`, messageId: message.id! } : null;
  }));
  return { messages: results.flatMap((result) => result.status === 'fulfilled' && result.value ? [result.value] : []), scanned: messages.length };
}

/** Sync one verified UID. Call only after Firebase auth or CRON_SECRET validation. */
export async function syncSubscriptionsForUser(uid: string, timeframe: '30d' | '730d' = '30d') {
  const requestId = newRequestId();
  const startedAt = performance.now();
  const db = getFirestoreAdmin();
  try {
    const accounts = await db.collection('users').doc(uid).collection('connectedEmails').get();
    if (accounts.empty) return { success: true, skipped: true, added: 0, scanned: 0, accountsScanned: 0 };
    const results = await Promise.allSettled(accounts.docs.map(async (doc) => {
      const account = doc.data();
      return readAccountEmails(uid, doc.id, String(account.encryptedTokens ?? ''), String(account.email ?? ''), timeframe);
    }));
    const emails = results.flatMap((r) => r.status === 'fulfilled' ? r.value.messages : []);
    const scanned = results.reduce((sum, r) => sum + (r.status === 'fulfilled' ? r.value.scanned : 0), 0);
    const failedAccounts = results.filter((result) => result.status === 'rejected').length;
    if (emails.length === 0) {
      const now = new Date().toISOString();
      await Promise.allSettled(accounts.docs.map((doc) => doc.ref.update({ lastSyncedAt: now, lastSyncCount: 0 })));
      await trackServerEvent(uid, 'subscriptions_synced_gmail', { outcome: 'success' });
      return { success: true, skipped: false, added: 0, scanned, accountsScanned: accounts.size, failedAccounts };
    }
    const { data: detected } = await detectSubscriptions(emails);
    const existing = await db.collection('users').doc(uid).collection('subscriptions').get();
    const names = new Set(existing.docs.map((doc) => String(doc.data().name ?? '').toLowerCase().trim()));
    const sourceIds = new Set(existing.docs.map((doc) => doc.data().sourceEmailId).filter((id): id is string => typeof id === 'string'));
    let added = 0;
    for (const item of detected) {
      const name = item.name.toLowerCase().trim();
      if (!name || names.has(name) || (item.sourceEmailId && sourceIds.has(item.sourceEmailId))) continue;
      const result = await addSubscriptionForVerifiedUser(uid, {
        name: item.name, amount: item.amount, billingCycle: item.billingCycle, category: item.category,
        renewalDate: item.renewalDate, sourceEmailId: item.sourceEmailId,
      }, 'ai-detected');
      if (result.success) { added++; names.add(name); if (item.sourceEmailId) sourceIds.add(item.sourceEmailId); }
    }
    const now = new Date().toISOString();
    await Promise.allSettled(accounts.docs.map((doc) => doc.ref.update({ lastSyncedAt: now, lastSyncCount: added })));
    await trackServerEvent(uid, 'subscriptions_synced_gmail', { outcome: 'success' });
    logger.info('gmail', 'gmail_sync_completed', requestId, { durationMs: durationMs(startedAt), accountsProcessed: accounts.size, emailsScanned: scanned, subscriptionsDetected: detected.length });
    return { success: true, skipped: false, added, scanned, accountsScanned: accounts.size, failedAccounts };
  } catch (error) {
    logger.error('gmail', 'gmail_sync_failed', requestId, { durationMs: durationMs(startedAt), ...safeError(error) });
    return { success: false, skipped: false, added: 0, scanned: 0, accountsScanned: 0 };
  }
}
