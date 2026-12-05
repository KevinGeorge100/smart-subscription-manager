# Product Requirements Document: SubZero

**Status:** Baseline product scope, grounded in the current repository  
**Product:** Personal subscription intelligence

## 1. Product Overview & USP

- **Problem statement:** People lose track of recurring charges when subscription receipts are spread across email accounts. They manually search inboxes, reconstruct prices and renewal dates, and keep that list up to date themselves.
- **Target persona:** An individual consumer who pays for several digital or household subscriptions and receives renewal or payment emails across one or more Gmail inboxes.
- **Unique selling proposition:** SubZero turns likely Gmail receipt messages into a reviewable subscription list with upcoming renewals and recurring-spend context.
- **North star metric:** Percentage of newly registered users who have at least one user-confirmed subscription in their dashboard within seven days of signup. This is a proposed product metric; it is not currently instrumented.

## 2. Core MVP User Flow

1. **Landing and value proposition:** The visitor learns that SubZero finds likely subscriptions in Gmail receipts and clicks **Get started**.
2. **Authentication:** The user registers or signs in with email/password or Google through Firebase Authentication.
3. **First input:** The user connects Gmail with read-only access, or adds a subscription manually. The product should avoid requiring profile details unrelated to tracking subscriptions. A target of under 60 seconds to reach the first action excludes Google consent and provider/network latency; this is not yet measured.
4. **Core value:** The user starts a scan. Candidate message text is processed for subscription details; likely matches are saved to the user's Firestore records for review. The user can confirm or dismiss detections and correct details.
5. **Retention:** The user returns to review subscriptions, edit or remove records, check upcoming renewals and spending views, and manage connected accounts and reminder preferences.

## 3. Functional Requirements (In Scope)

Status describes the current implementation; requirements without current support are explicit gaps.

- [x] **Authentication:** Email/password and Google signup/sign-in use Firebase Authentication. Sign-out is available in account settings. Server actions verify Firebase identity and derive the authoritative UID.
- [x] **Gmail connection:** Connect multiple Gmail accounts with read-only permission; encrypted refresh-token data is stored under `users/{uid}/connectedEmails/{accountId}` in Firestore.
- [x] **Core feature 1 — Receipt discovery:** Search connected inboxes for likely invoice/receipt messages; extract service name, amount, billing cycle, category, and renewal date with Gemini; filter low-confidence detections. Candidate results are not considered user-confirmed until reviewed.
- [x] **Core feature 2 — Subscription workspace:** Store user-owned records at `users/{uid}/subscriptions/{subscriptionId}`. Users can add, review/confirm, edit, dismiss, and delete subscriptions. Firestore rules and server-side ownership checks must prevent cross-user access.
- [x] **Dashboard and analytics:** Show tracked-subscription totals, upcoming renewals, category/spending views, and estimated projections. Forecasts and savings scenarios must be labeled as estimates and their assumptions disclosed; they are arithmetic models, not historical transaction predictions.
- [x] **Retention communications:** Provide configured renewal reminders, a monthly financial-pulse email, and daily Gmail receipt synchronization through authenticated scheduled jobs. Users can manage available reminder preferences.
- [x] **Assistant:** Answer questions using only the signed-in user's selected subscription context. Keep provider credentials server-side.
- [x] **Product analytics:** PostHog tracks `user_signed_up`, `dashboard_viewed`, `gmail_connected`, `subscriptions_synced_gmail`, and `subscription_added_manual`. Browser autocapture and session recording are disabled; server identities are pseudonymous hashes. Events exclude email addresses, receipt contents, service names, raw user IDs, and financial amounts. `core_action_completed` and `item_exported` are not currently emitted.
- [ ] **Export analytics:** If a user export capability is approved and built later, emit `item_exported`; no export feature is currently in scope or present.
- [x] **Input and interaction quality:** Server write actions and Gmail receipt extraction validate data with Zod. Dashboard data views and Gmail sync provide loading, empty, success, and recoverable error feedback. Continue to review mobile journeys as part of release QA.

### Data ownership

Production user records are partitioned by Firebase UID in Firestore. The optional `analytics-etl/` Python/SQLite analysis is a local operator tool, not part of the hosted user workspace and not an ingestion path into Firestore. It accepts explicit JSON/CSV exports and supports PostgreSQL through `DATABASE_URL`.

## 4. Strictly Out of Scope

- Team workspaces and multi-user roles.
- Admin analytics dashboards.
- Billing plans or paid tiers until retention is validated with users.
- A hosted bank-transaction import or CSV upload interface. The existing CSV/SQLite utility remains local and opt-in.
- Automatic subscription cancellation or actions that modify a user's Gmail messages.
- Dark-mode/theme settings as new work; a theme toggle already exists.
- Treating the rule-based spend insights or fixed-discount projection as machine-learning predictions.

## 5. Success & Guardrail Metrics

Targets below are proposed acceptance goals, not reported production results. Instrumentation and a baseline are prerequisites to claiming that they are met.

- **Activation rate:** More than 40% of signups complete the core action within 24 hours.
- **North star:** Track the seven-day confirmed-subscription metric defined above; establish a baseline before setting a numeric target.
- **Core action success:** Track successful manual saves and syncs that add at least one candidate separately from attempts and failures.
- **Error rate:** Fewer than 1% of production core-action API/server-action and database operations fail, measured over a rolling 30-day window. Exclude expected validation and authorization rejections, but report them separately.
- **Privacy guardrail:** Product analytics must not contain receipt text, email addresses, subscription names, or spending amounts.
- **Quality guardrail:** New functionality must pass relevant automated checks and be manually reviewed on desktop and mobile before release.

## 6. Product and Data Assumptions

- Gmail sync can be user-initiated, triggered when the dashboard determines the last sync is at least 24 hours old, or run daily by an authenticated cron route.
- Gemini extracts subscription candidates, while the separate spending-insights function currently applies local heuristics. Do not describe all spending insights as Gemini-generated.
- The spend outlook shows five historical context points followed by the current month and eleven future months (12 projected months total). Historical points repeat today's tracked-subscription monthly run-rate as an estimate; they do not reconstruct subscriptions active in those months. Forecast points use monthly equivalents and add annual renewal charges. This is arithmetic, not a statistical/ML forecast, and it does not use actual transaction history.
- Any metric about personal transactions or savings requires a real, authorized dataset and a reproducible analysis. Never seed production screens or analytics with invented user data.
