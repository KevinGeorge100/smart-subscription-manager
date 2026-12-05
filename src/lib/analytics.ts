'use client';

import posthog from 'posthog-js';

export type AnalyticsEvent =
    | 'user_signed_up'
    | 'dashboard_viewed'
    | 'gmail_connected'
    | 'subscriptions_synced_gmail'
    | 'subscription_added_manual';

export type AnalyticsProperties = {
    user_signed_up: { method: 'email' | 'google' };
    dashboard_viewed: Record<string, never>;
    gmail_connected: Record<string, never>;
    subscriptions_synced_gmail: { outcome: 'success' };
    subscription_added_manual: Record<string, never>;
};

const allowedProperties: Record<AnalyticsEvent, readonly string[]> = {
    user_signed_up: ['method'],
    dashboard_viewed: [],
    gmail_connected: [],
    subscriptions_synced_gmail: ['outcome'],
    subscription_added_manual: [],
};

export function initializeAnalytics(): void {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY;
    if (!key || posthog.__loaded) return;

    posthog.init(key, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://us.i.posthog.com',
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        disable_session_recording: true,
        person_profiles: 'never',
        persistence: 'memory',
    });
}

/** Capture only explicitly allow-listed, non-sensitive event properties. */
export function trackEvent<TEvent extends AnalyticsEvent>(
    event: TEvent,
    properties: AnalyticsProperties[TEvent],
): void {
    initializeAnalytics();
    if (!process.env.NEXT_PUBLIC_POSTHOG_KEY || !posthog.__loaded) return;

    const safeProperties = Object.fromEntries(
        Object.entries(properties).filter(([key]) => allowedProperties[event].includes(key)),
    );
    posthog.capture(event, safeProperties);
}
