import { createHash } from 'node:crypto';
import { PostHog } from 'posthog-node';
import { logger, safeError } from '@/lib/logger';
import type { AnalyticsEvent, AnalyticsProperties } from '@/lib/analytics';

let serverClient: PostHog | null | undefined;

function getPostHogServer(): PostHog | null {
    if (serverClient !== undefined) return serverClient;
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key) {
        serverClient = null;
        return serverClient;
    }
    serverClient = new PostHog(key, {
        host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
        flushAt: 1,
        flushInterval: 0,
        requestTimeout: 1000,
    });
    return serverClient;
}

/** Server event tracking is best-effort and uses a one-way hash instead of a raw UID. */
export async function trackServerEvent<TEvent extends AnalyticsEvent>(
    userId: string,
    event: TEvent,
    properties: AnalyticsProperties[TEvent],
): Promise<void> {
    const client = getPostHogServer();
    if (!client) return;

    try {
        const distinctId = createHash('sha256').update(userId).digest('hex');
        await client.captureImmediate({
            distinctId,
            event,
            properties: { ...properties, $process_person_profile: false },
        });
    } catch (error) {
        logger.warn('analytics', 'event_delivery_failed', undefined, safeError(error));
    }
}
