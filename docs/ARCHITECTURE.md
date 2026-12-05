# System Overview

## Productionization Status

Sprints 1–4 and the analytics ETL pipeline are merged to `main` and included in the current Vercel production deployment: verified Gmail OAuth state, notification Firestore rules and server write validation; accurate subscription run-rate and privacy/pricing copy; dashboard loading, empty and retry states; Zod validation of Gemini receipt candidates; privacy-safe PostHog/Sentry instrumentation; and the standalone Python/3NF SQL analytics pipeline.

SubZero is a Next.js 15 App Router application hosted primarily on Vercel. Firebase Auth identifies users, Firestore stores their subscription and account records, Gmail supplies receipt candidates, and Genkit/Gemini extracts subscription details. Next.js routes and server actions handle privileged operations. A standalone Docker image provides an alternate runtime.

# Components

| Component | Responsibility |
| --- | --- |
| Browser and Next.js UI | Authentication session, dashboard, analytics, sync controls, and assistant interface. |
| Next.js server routes and actions | Protected paths verify Firebase tokens and enforce UID ownership; server code orchestrates Gmail/AI operations and accesses Firebase Admin. |
| Firebase Auth and Firestore | User identity and persistent records for users, subscriptions, connected accounts, and notifications. |
| Gmail OAuth/API | Obtain authorized read-only Gmail access and scan candidate receipts. |
| Genkit/Gemini | Extract structured subscription fields and answer dashboard questions using selected subscription context. |
| SMTP and Vercel Cron | Send renewal reminders and monthly pulse emails on the schedules in `vercel.json`. |
| PostHog and Sentry | Privacy-limited product events and scrubbed client/server/edge error reporting; both are disabled when their DSN/project key is unset. |

# Request/Data Flow

```mermaid
flowchart LR
    User[User] --> Auth[Firebase Auth]
    Auth --> App[Next.js]
    App --> OAuth[Gmail OAuth and API]
    OAuth --> Extract[Genkit / Gemini extraction]
    Extract --> Store[Firestore]
    Store --> Dashboard[Dashboard]
```

The user can connect multiple Gmail accounts and initiate a sync. Gmail connection starts with a POST carrying the Firebase ID token; the server verifies it before creating a Google consent URL. The URL contains a random CSRF nonce, while a short-lived, HttpOnly, SameSite=Lax cookie stores the UID and nonce in an HMAC-signed payload. The callback validates the signature, expiry, cookie, and returned nonce, then consumes the cookie before saving tokens under that verified UID. On dashboard load, the client also requests a sync when the previous sync is at least 24 hours old. Daily `/api/cron/sync` calls the same server-only sync core after authenticating Bearer `CRON_SECRET`, with bounded cross-user concurrency, per-user error isolation, and aggregate-count responses only. The server reads Gmail messages with the granted scope, sends candidate content to extraction, deduplicates detected subscriptions, and saves records under the verified user's Firestore path. The UI reads those records for analytics and chat context.

The spend outlook is derived from the user's current subscription records, not transaction history. Five prior-month context points show today's tracked-subscription monthly run-rate as an estimate; they do not reconstruct subscriptions active in those months. The current month and eleven future months show an arithmetic estimate using monthly equivalents and annual renewal charges. It is a 12-month projected horizon, not a statistical or machine-learning forecast.

## Local Analytics ETL

`analytics-etl/` is an optional, standalone Python 3.12 utility adapted from the earlier transaction import work. It accepts explicitly supplied CSV or JSON receipt/transaction exports, normalizes dates to ISO-8601 and amounts to INR minor units using explicit exchange rates, deterministically deduplicates entries, and classifies likely recurring charges. `schema.sql` separates users, merchants, exchange rates, receipts, transactions, and recurring subscriptions with keys and uniqueness constraints. SQLite is the default; `DATABASE_URL` enables PostgreSQL. This ETL is not a hosted ingestion path and does not write to Firebase.

# Trust Boundaries

- **Browser:** Untrusted caller. Firebase client configuration is public; the browser presents an ID token or session token for protected server operations. Caller-supplied UIDs are not authorization evidence.
- **Next.js server:** Protected actions and AI routes verify Firebase identity and use the verified UID for privileged operations. Write actions validate subscription, profile, notification-preference, and identifier inputs with Zod before privileged writes. Gmail OAuth start verifies the Firebase ID token; its callback accepts only a valid, unexpired, one-time state bound to the initiating session. Runtime credentials stay server-side; logs accept only safe metadata.
- **Firebase Admin / Firestore:** Server credentials authorize privileged reads and writes. User records are partitioned by UID. Client subscription access is read-only; subscription writes use the validated server actions. Notification clients may read their own notifications and update only the boolean `read` field; only trusted server jobs can create or delete notification records.
- **Gmail:** OAuth grants read-only mailbox access. Refresh tokens are encrypted with AES-256-GCM before Firestore storage. Email bodies are processed for extraction and must not enter application logs.
- **Gemini:** Candidate email text or selected subscription context crosses to the external AI provider. Prompts and responses are excluded from structured application logs.

# Deployment Architecture

GitHub Actions checks pull requests and `main` with typecheck, lint, tests, application build, Docker build, and a container smoke test. CodeQL analyzes the repository. Vercel Git integration creates Preview deployments for branch work and Production deployments from `main`. A validated SemVer tag triggers a separate release workflow and GitHub Release; it does not redeploy Vercel. The Docker image runs Next.js standalone as a non-root user with runtime-injected secrets. See [deployment](DEPLOYMENT.md).

# Background Jobs

Vercel schedules `/api/cron/send-reminders` daily, `/api/cron/pulse` monthly, and `/api/cron/sync` daily. Each requires a Bearer token matching `CRON_SECRET`; the sync route also accepts authenticated POST for external schedulers. Gmail sync isolates per-user failures and returns aggregate counts only.

# Observability

`/api/health` checks process liveness and returns a timestamp plus non-sensitive boolean readiness indicators for Firebase Admin, Gmail OAuth, and Gemini configuration; it does not make network calls or expose credential values. `/api/ready` reports whether core Firebase Admin configuration names are present without contacting Firebase. Critical server paths emit structured JSON events with component, event, duration/count metadata, and request IDs where available. Vercel function logs or container stdout/stderr can be filtered by these fields.

PostHog tracks `user_signed_up`, `dashboard_viewed`, `gmail_connected`, `subscriptions_synced_gmail`, and `subscription_added_manual`. Browser capture, automatic page views, and session recording are disabled. Event properties are allow-listed; server events use a SHA-256 hash of the Firebase UID as a pseudonymous distinct ID. Email addresses, receipt contents, subscription names, and financial amounts are not sent.

Sentry is initialized for client, Node server, and edge runtimes. OAuth callback and malformed receipt extraction failures are explicitly captured with generic messages and static tags. The `beforeSend` hooks remove request data, user context, breadcrumbs, extras, and raw exception messages. Set `NEXT_PUBLIC_POSTHOG_KEY` to enable PostHog, optionally set `NEXT_PUBLIC_POSTHOG_HOST`, and set `SENTRY_DSN` (server/edge) and/or `NEXT_PUBLIC_SENTRY_DSN` (client) to enable Sentry. Without those values, both integrations safely no-op. See the [runbook](RUNBOOK.md).

# Security Controls

Firebase token verification and UID ownership checks protect privileged server operations. Cron routes use Bearer authentication. Gmail refresh tokens are encrypted at rest in application storage. The logger discards unapproved metadata and normalizes external error messages. CodeQL, Dependabot, and CI checks provide repository-level signals; npm audit is currently nonblocking because upstream dependency findings remain.

# Known Scaling Constraints

- The monthly pulse reads each user's subscriptions separately (an N+1 Firestore query pattern) and sends SMTP messages sequentially. Runtime grows with user count.
- Vercel API functions have a 30-second maximum duration in `vercel.json`; larger scans or email batches can exceed it.
- Gmail sync and AI extraction depend on third-party quotas and latency. Current health/readiness endpoints do not measure those providers.
- Structured logs, Sentry error capture, and PostHog product events are available when configured. No alert thresholds or activation/error-rate dashboards have been defined yet.
