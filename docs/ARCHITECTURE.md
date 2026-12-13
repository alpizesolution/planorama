# Planorama Architecture

## Application structure

The project uses Next.js 15 App Router with a client-heavy planner shell. The primary planner application is in `app/app/page.tsx`; the root page includes the landing experience and routing behavior. Shared calendar, dashboard, settings, and Kanban components live under `app/components`.

## Routing and views

View selection is state/query driven and includes dashboard, day, week, work week, month, year, yearline, agenda, Kanban, and settings. Calendar views share workspace/sidebar contracts but have view-specific rendering and layout components.

## Data and persistence

- `lib/schedule/local-store.ts` stores planner items in IndexedDB (`planorama-local`, `tasks`) with a localStorage fallback.
- Habits, check-ins, preferences, projects, labels, appointment schedule definitions and the Google sync queue use localStorage. Calendar entries for availability are separate from schedule definitions.
- Google credentials/sync metadata: server-side encrypted storage through Firestore REST, with a local filesystem fallback that is not durable on Cloudflare Workers.
- Firebase Auth supplies identity. `lib/firebase/auth-context.tsx` sends the ID token to `/api/auth/session`. Cross-device replication of local tasks through Firebase **Needs Verification**.

## Integrations

Google OAuth callbacks and sync routes are under `app/api`. Google tokens are encrypted with AES-256-GCM and OAuth state is signed and session-bound. Cloudflare deployment uses OpenNext with `wrangler.jsonc` and `open-next.config.ts`.

## Testing

Vitest tests cover calendar behavior, dashboard behavior, recurrence, storage, Google integration, security helpers, and server validation. GitHub Actions runs lint, typecheck, tests, and build.

## Needs Verification

Production Cloudflare environment bindings, Firestore production rules, and deployed route health require environment-specific verification.
