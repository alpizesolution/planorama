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

## Pomodoro validation (Phase 0)

Unit coverage in `lib/pomodoro`: Web Locks rejecting before and after the callback, the coordinator failing after the operation ran, lease fallback, legacy cycle reconstruction (including equivalence with the old total-count rule for thresholds 1-6), and revision checks. Validation snapshot: 49 test files / 721 tests passing. The retry path for an operation that throws before returning a result is not covered by a dedicated test.

Real-browser smoke test, run on a production build with an isolated Chrome profile and a 6-second timer (23/23 passed): start, pause, resume, completion, reload with history persisted, two tabs staying in sync, exactly one history entry when two tabs are live at completion, and a stubbed `navigator.locks.request` that rejects (one application per action, one history entry, fallback warning logged). The Pomodoro widget is opt-in, so enable it first through dashboard customization or `planorama-preferences`. The smoke script was a throwaway and is not in the repository, so the run is not automated.

Remaining browser gaps: only Chrome was exercised; Safari, Firefox and mobile browsers are untested. Web Locks failure was simulated by stubbing, not reproduced in a real sandboxed iframe. The rapid double-click on Start was not asserted in the browser.

## Limitations

The exact current local type/build status must be rerun after dependency installation and environment setup. Do not claim deployment verification from a local build alone.
