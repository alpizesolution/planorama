# Planorama Agent Instructions

## Source of truth

Planorama is an existing Next.js 15 application. Preserve its architecture; do not migrate it to Vite or replace working features. `AGENTS.md` is the shared source of truth for Codex and compatible coding agents. `CLAUDE.md` and `GEMINI.md` add only tool-specific guidance.

## Verified stack

- Next.js 15 App Router, React 19, TypeScript
- Firebase client authentication/configuration
- IndexedDB with localStorage fallback for local planner data
- Google Calendar OAuth and two-way synchronization through server API routes
- Firestore-backed encrypted Google credential storage with a documented local filesystem fallback
- Vitest, ESLint, TypeScript checks, GitHub Actions CI
- OpenNext Cloudflare Workers deployment configuration

## Development workflow

1. Inspect the relevant components, services, tests, configuration, and documentation before coding.
2. State the smallest scoped plan and identify behavior that must remain unchanged.
3. Make focused changes; avoid unrelated refactors, migrations, or dependency changes.
4. Preserve responsive behavior, Planorama visual language, accessibility, and existing persistence contracts.
5. Run relevant tests plus `npm run lint`, `npm run typecheck`, and `npm run build` when feasible.
6. Report files changed, validation results, known limitations, and unverified assumptions.

## Architecture rules

- Keep routing and view behavior compatible with the existing App Router/client application shell.
- Treat IndexedDB/localStorage as the primary local-first planner persistence mechanism; Firebase is not the primary task database.
- Follow existing TypeScript types and component boundaries. Keep server secrets out of client modules and update affected documentation with behavior changes.
- Reuse existing task, recurrence, calendar, sync, and preference services instead of creating duplicate state systems.
- Do not change Google Calendar synchronization, OAuth state validation, token encryption, or Firestore authorization without explicit scope and tests.
- Do not expose credentials, access tokens, refresh tokens, service-account keys, or secrets in code, logs, tests, or documentation.

## UI and mobile standards

- Reuse existing components, colors, typography, borders, and shadows.
- Keep desktop, tablet, and mobile layouts usable; do not solve desktop layout by breaking touch controls.
- Preserve keyboard access, labels, focus states, event propagation rules, and drag-and-drop behavior.

## Design-system governance

- Read [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md), [`docs/UI_COMPONENT_STANDARDS.md`](docs/UI_COMPONENT_STANDARDS.md), and [`docs/ACCESSIBILITY.md`](docs/ACCESSIBILITY.md) before making UI changes.
- Reuse existing design tokens, Bricolage Grotesque and Lexend typography, and the warm cream, pink, yellow, and neo-brutalist visual identity.
- Use the documented Dopamine Dashboard palette only for appropriate expressive dashboard features.
- Avoid unnecessary hardcoded colors and preserve responsive, keyboard-accessible behavior.
- Do not redesign unrelated components. Obtain approval before introducing major design-system changes.

## Security and production boundaries

- Never modify production Firebase data, Firestore rules, Cloudflare settings, OAuth credentials, or authentication behavior without explicit authorization.
- Never deploy, commit, push, merge, rotate secrets, or delete data unless the user explicitly authorizes that action.
- Treat local filesystem token storage as non-durable on Workers; production Google sync requires Firestore credentials.
- Review authorization and tenant/account isolation when changing server routes.

## Git and completion reporting

- Preserve unrelated user work and inspect the worktree before editing.
- Prefer dedicated branches for scoped work.
- Do not use destructive reset/checkout commands without explicit approval.
- Completion reports must distinguish verified, implemented, ongoing, planned, blocked, and Needs Verification items.
