import * as Sentry from '@sentry/nextjs';

Sentry.init({
    dsn: process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN,
    enabled: Boolean(process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN),
    tracesSampleRate: 0,
    beforeSend(event) {
        event.user = undefined;
        event.request = undefined;
        event.extra = undefined;
        event.breadcrumbs = undefined;
        if (event.message) event.message = 'Application error';
        event.exception?.values?.forEach((exception) => {
            exception.value = 'Application error';
        });
        return event;
    },
});
