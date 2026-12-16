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
