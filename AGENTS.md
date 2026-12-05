# Project Engineering & Product Rules (Codex Guardrails)

You are acting as a Senior Product Engineer. Before writing, modifying, or deleting any code, read `docs/PRD.md`, `docs/ARCHITECTURE.md`, and `docs/DESIGN_SYSTEM.md` (if present).

## 1. Workflow Rules

- **Plan Before Coding:** For any new feature or refactor, first output a brief implementation plan listing the exact files to create/modify and any database/API changes. Wait for confirmation if the change touches more than 3 files or modifies database schemas.
- **Scoped Changes Only:** Only modify files directly required for the current user story. Do not refactor unrelated components or rename existing files unless explicitly instructed.
- **No Feature Bloat:** Never add features, sidebar items, or settings not explicitly defined in `docs/PRD.md` or the current prompt.

## 2. Data, Backend & Security Rules

- **Zero Dummy Data:** Never hardcode mock arrays, fake user profiles, or placeholder metrics in production components. Every view must query real data from the database.
- **Strict Secret Hygiene:** Never expose API keys, tokens, or private credentials in client-side code (`NEXT_PUBLIC_*` is only for public client keys). All LLM, payment, and third-party API calls must execute on the server.
- **Database & Auth Security:** Enforce authentication checks on all protected routes/actions and ensure Row-Level Security (RLS) / security rules restrict users to their own data.
- **Input Validation:** Validate all user inputs and API payloads on the server (e.g., using Zod) before writing to the database.

## 3. UI/UX & Error Handling Standards

- **Design Consistency:** Use the established component library (e.g., Tailwind + shadcn/ui) and existing design tokens. Do not introduce ad-hoc inline styles or competing UI libraries.
- **Mandatory UI States:** Every screen or component that fetches or mutates data must implement four states:
  1. **Loading state** (skeleton loader or spinner)
  2. **Empty state** (clear message + primary call-to-action button)
  3. **Error state** (user-friendly error message or toast with retry option)
  4. **Success state** (cleanly rendered data + confirmation feedback on actions)
- **Mobile Responsiveness:** Ensure all layouts work cleanly on both desktop and mobile viewports.

## 4. Analytics & Observability

- Whenever implementing a core user action (signup, onboarding completion, primary feature execution), include a placeholder or real call to the analytics tracker (`trackEvent('event_name', { metadata })`) and ensure errors are caught and logged cleanly.
