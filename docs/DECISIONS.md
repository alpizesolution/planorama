# Planorama Architecture Decisions

## Preserve Next.js

Planorama already uses Next.js 15 App Router. The master workflow may use Vite for new projects, but Planorama must not be migrated.

## Local-first planner data

Tasks and calendar items remain locally persisted through IndexedDB with localStorage fallback. This supports guest mode and avoids treating Firebase as the primary application database.

## Server-side Google credentials

Google Calendar credentials are handled server-side, encrypted at rest and scoped by owner and account. Keep Calendar access and refresh tokens out of planner storage.

## OpenNext Cloudflare deployment

OpenNext targets an SSR Worker to support API routes, OAuth callbacks and server-side crypto. Live deployment status **Needs Verification**.

## Focused changes

Feature work should reuse existing state/services and avoid broad refactors. Calendar synchronization, recurrence, and persistence require regression tests when changed.

## Pomodoro cross-tab coordination

Timer actions and completions run under the Web Lock `planorama-pomodoro-owner` when `navigator.locks` is available, so tabs on one origin take turns. Without Web Locks, or when `locks.request` rejects before it runs the operation (for example in a sandboxed frame), a best-effort localStorage lease is used instead. The lease is **not atomic**: two tabs can both believe they hold it, and after a short wait the operation runs anyway so a user action is never dropped.

Correctness therefore rests on revision checks, not on the lock. Every session write carries a `revision`; a tab acting on a stale session is rejected, and completion is only recorded by the tab whose observed revision still matches. This keeps history and alerts from being duplicated, but it does not make cross-tab writes atomic. Rare lost updates in the lease path are accepted.

## Pomodoro lock errors: no rerun of a completed operation

A lock error **before** the operation starts falls back to the lease, and the operation then runs once. A lock error **after** the operation has completed and returned a result (for example a failed release) is not retried: callers keep the committed result instead of re-applying a timer action or redoing a completion in one tab only. Consequence: a late lock fault is invisible to the user.

This is not a general "at most once" guarantee. `withPomodoroCoordination` never starts the operation again after it has begun, and rethrows the operation's own error. However, `persistSessionDetailed` records a result only when the operation returns; if the timer change throws before returning a result, its catch path treats the failure as a coordination error and applies the change once more through the fallback. Revision checks are what keep such a retry from double-applying stale state. This path has no dedicated test.

## Legacy Pomodoro cycle reconstruction

Sessions saved before `cycleFocusCount` existed get the count derived on load as `focus history length % long-break threshold`, matching the old total-count rule. A valid stored count (including 0) is never overwritten, and storage is not rewritten on load. Assumptions: history holds only completed focus sessions; it has not been cleared or capped; and the long-break threshold has not changed since those sessions were completed. If any assumption fails, the next long break may arrive one cycle early or late. This is accepted.

## Pomodoro dashboard widget is opt-in

The Pomodoro widget is not in the default dashboard layout. Users add it from dashboard customization ("Add Pomodoro Focus Timer"), which stores it in `planorama-preferences`. The floating timer appears whenever a session is not idle.
