# Planorama Deployment

## Target

Planorama is configured for an SSR Cloudflare Worker using OpenNext, not static Cloudflare Pages.

Configuration is in `open-next.config.ts` and `wrangler.jsonc`; the Worker entry is `.open-next/worker.js` and assets are `.open-next/assets`.

## Commands

```bash
npm run preview
```

Only after explicit deployment approval, verify the target account and run `npm run deploy`. Wrangler requires login or a securely supplied API token.

## Required environment

Google OAuth client values, redirect URI, encryption/session secrets, public Firebase build-time values, and Firestore service-account credentials are required. See `README.md` and `docs/GOOGLE_CALENDAR_SETUP.md`; never place secret values in tracked files.

## Production safeguards

- Do not deploy without explicit approval.
- Confirm `NEXT_PUBLIC_*` values are present at build time.
- Confirm Firestore credentials are configured because Worker local filesystem storage is not durable.
- Verify OAuth callback URL and domain configuration.
- Run lint, typecheck, tests, build, and a non-production preview first.

## Rollback and verification

Before release, record the previous working Worker version and verify the rollback procedure with the account owner. After an approved release, check `/`, `/app`, sign-in, OAuth callback, task persistence and sync. If checks fail, pause rollout and obtain approval to restore the previous version, then repeat the checks. Account-specific rollback access and live URLs **Need Verification**.
