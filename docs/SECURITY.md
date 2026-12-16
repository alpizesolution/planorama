# Planorama Security Notes

## Protections present in source

- OAuth state is signed, session-bound, time-limited, and tested for tampering/replay behavior.
- Google credentials are encrypted at rest with AES-256-GCM.
- The planner distinguishes local changes from remote writes on read-only calendars. Verify server enforcement with authorized test accounts.
- Server routes use session/account context and account-scoped Google metadata.
- Security-focused Google integration and pre-merge tests exist.

## Sensitive data

Never commit `.env*` secrets, Google client secrets, encryption keys, session secrets, Firebase service-account credentials, access tokens, or refresh tokens. Public Firebase configuration values are not substitutes for server secrets.

## Storage risks

Scripts running on the same origin can access localStorage and IndexedDB. Keep Google Calendar tokens and service credentials out of planner data and exports. `lib/server/google-token-store.ts` selects filesystem storage when Firestore is unconfigured. Never rely on that path for durable Worker storage or assume it provides failover during a Firestore outage.

## Verification gaps

- Review Firestore rules and service-account permissions in the deployed environment.
- Confirm Cloudflare secrets are configured without exposing them in build logs.
- Validate session cookie settings, OAuth redirect allowlists, and account isolation in production.
- Run dependency vulnerability review before production deployment.
