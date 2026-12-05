import { NextResponse } from 'next/server';
import { verifyCronAuth } from '@/lib/cron-auth';
import { logger, newRequestId, safeError } from '@/lib/logger';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

async function handleSync(request: Request) {
  const requestId = newRequestId();
  const auth = verifyCronAuth(request);
  if (!auth.isAuthorized) return auth.errorResponse!;

  try {
    // Load privileged integrations only after the shared secret is verified.
    const [{ getFirestoreAdmin }, { syncSubscriptionsForUser }] = await Promise.all([
      import('@/lib/firebase-admin'), import('@/lib/gmail-sync'),
    ]);
    const users = await getFirestoreAdmin().collection('users').get();
    let usersSynced = 0;
    let usersSkipped = 0;
    let usersFailed = 0;
    let added = 0;
    let scanned = 0;
    let accountsScanned = 0;
    let cursor = 0;
    const worker = async () => {
      while (cursor < users.docs.length) {
        const index = cursor++;
        try {
          const result = await syncSubscriptionsForUser(users.docs[index].id, '30d');
          if (!result.success) { usersFailed++; continue; }
          if (result.skipped) usersSkipped++;
          else usersSynced++;
          added += result.added;
          scanned += result.scanned;
          accountsScanned += result.accountsScanned;
          if ((result.failedAccounts ?? 0) > 0) usersFailed++;
        } catch {
          usersFailed++;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, users.docs.length) }, worker));
    const counts = { usersVisited: users.size, usersSynced, usersSkipped, usersFailed, accountsScanned, emailsScanned: scanned, subscriptionsAdded: added };
    logger.info('cron', 'gmail_sync_job_completed', requestId, counts);
    return NextResponse.json({ success: usersFailed === 0, ...counts }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    logger.error('cron', 'gmail_sync_job_failed', requestId, safeError(error));
    return NextResponse.json({ success: false, error: 'Scheduled sync failed.', usersVisited: 0, usersSynced: 0, usersSkipped: 0, usersFailed: 0, accountsScanned: 0, emailsScanned: 0, subscriptionsAdded: 0 }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

/** Vercel Cron invokes scheduled endpoints with GET. */
export const GET = handleSync;
/** External schedulers may use POST with the same bearer authentication. */
export const POST = handleSync;
