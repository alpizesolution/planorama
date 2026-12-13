# Planorama Testing

## Commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Cloudflare-specific local checks:

```bash
npm run preview
```

## Existing coverage

Vitest covers dashboard behavior, calendar views, recurrence, task service, habits, storage remediation, Google Calendar mapping/security, session crypto and pre-merge validation. See [Progress](PROGRESS.md) for the local baseline.

## Quality gates

`.github/workflows/ci.yml` runs on pull requests and pushes to `main` and `feat/**`. It uses Node 20 and `npm install`, followed by the four checks above. Add focused regressions for changes to OAuth, sync, recurrence, persistence or calendar layout.

## Manual verification

For UI changes, verify desktop, tablet, and mobile layouts; keyboard and touch interactions; refresh persistence; calendar navigation; and Google read-only/sync behavior where applicable.

## Limitations

The exact current local type/build status must be rerun after dependency installation and environment setup. Do not claim deployment verification from a local build alone.
