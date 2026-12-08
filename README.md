# Planorama

**Your whole year, in view.**

Planorama is a personal planning app combining a colorful year/month/day calendar with flexible tasks and optional Google Calendar synchronization.

## Phase 1

- Establish the Next.js + React + TypeScript foundation.
- Preserve the ALpize apptracker visual language: Bricolage Grotesque headings, Lexend body text, cream surfaces, bold dark outlines, hard offset shadows, and bright accent colors.
- Keep apptracker read-only; this repository is independent.
- Build and validate on a feature branch before any production deployment.

## Features

- **Year, Month, Week & Day Views**: Colorful, neo-brutalist yearline, mini grids, weekly 7-day timeline, and Kanban status views.
- **Tasks, Projects, Labels & Habits**: Full task lifecycle with priorities, pinned items, personal categories, time/date preferences, and recurrence (daily, weekly, monthly, yearly).
- **Two-Way Google Calendar Synchronization**:
  - Secure, server-side OAuth 2.0 with AES-256-GCM encrypted token storage.
  - Multi-account connection for Virtual Assistants to manage both personal and authorized client calendars.
  - Granular calendar selection, custom color preservation, and default calendar assignment for new events.
  - Durable offline sync queue with automatic action coalescing and tombstone resurrection prevention.
  - Timestamp and ETag conflict resolution engine with retry exponential backoff.
- **Local-first guest mode** with optional Firebase synchronization and validated JSON backup/restore.

## Documentation

- [Google Calendar Integration & Virtual Assistant Setup Guide](docs/GOOGLE_CALENDAR_SETUP.md)

## Development

```bash
# Run tests
npm test

# Typecheck
npm run typecheck

# Lint
npm run lint

# Build production bundle
npm run build
```

## Deploying to Cloudflare Workers

This app deploys as a full Next.js SSR app (API routes, OAuth callbacks, and server-side crypto all run server-side) via the [OpenNext Cloudflare adapter](https://opennext.js.org/cloudflare), not static Cloudflare Pages.

```bash
# Build the OpenNext/Cloudflare worker and preview it locally in the Workers runtime
npm run preview

# Build and deploy to Cloudflare
npm run deploy
```

The first deploy requires a Cloudflare account logged in via `npx wrangler login` (or a `CLOUDFLARE_API_TOKEN` env var in CI).

### Required environment variables / secrets

Set these as **Workers Builds variables & secrets** in the Cloudflare dashboard (Workers & Pages → your worker → Settings → Variables), or with `npx wrangler secret put <NAME>` for anything sensitive:

| Variable | Notes |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret (secret) |
| `GOOGLE_REDIRECT_URI` | `https://<your-domain>/api/auth/google/callback` |
| `GOOGLE_ENCRYPTION_SECRET` | 32+ byte hex secret for AES-256-GCM token encryption (secret) |
| `GOOGLE_ENCRYPTION_SECRET_FALLBACK` | Optional, for zero-downtime key rotation (secret) |
| `SESSION_SECRET` | 32+ char secret for HMAC session/OAuth-state signing (secret) |
| `SESSION_SECRET_FALLBACK` | Optional, for zero-downtime key rotation (secret) |
| `NEXT_PUBLIC_APP_URL` | `https://<your-domain>` |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | From Firebase console |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | From Firebase console |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | From Firebase console |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | From Firebase console |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | From Firebase console |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | From Firebase console |
| `FIREBASE_SERVICE_ACCOUNT_KEY` **or** (`FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` + `FIREBASE_PROJECT_ID`) | Firestore service account, used for server-side token storage (secret) |

These are the same values currently configured in Vercel's project settings — copy them over as-is.

**Important:** Cloudflare Workers have no writable/persistent local filesystem. If `FIREBASE_SERVICE_ACCOUNT_KEY` (or the client email/private key pair) isn't set, the server falls back to writing encrypted Google tokens to local disk (`lib/server/google-token-store.ts`), which will **not** persist between requests on Workers. Firestore credentials must be configured for Google Calendar sync to work in production.

`NEXT_PUBLIC_*` variables must also be available at **build time** (not just runtime), since Next.js inlines them during `next build`. Set them as Workers Builds variables so they're present during the OpenNext build step.
