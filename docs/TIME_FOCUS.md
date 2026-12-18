# Time & Focus Center

Local-first clock and productivity page at `?view=timeFocus` (sub-tab via `&tab=overview|clock|world|alarms|stopwatch|timers|focus`). A stand-alone window lives at `/time-focus-window?mode=clock|timers|stopwatch`.

## Architecture
- `lib/time-focus/` — pure, tested logic: `logic.ts` (alarm/timer classification, stopwatch reducer, sound-lease policy), `engine.ts` (`processDue`), `sanitize.ts` (validates all stored data), `store.ts` (atomic read-modify-write + Web Locks), `sound-store.ts` (IndexedDB custom sound), `audio.ts` (WebAudio), city catalog.
- `app/components/time-focus/` — `TimeFocusProvider`, the page view and sections, the header `ActiveTimersChip`.
- Pomodoro is **not** reimplemented: the Focus tab and Overview use `usePomodoro()` and the existing `planorama.pomodoro.*` storage.

## Persistence (`planorama.timefocus.*`)
`prefs`, `cities`, `alarms`, `timers`, `stopwatch`, `rings`, `soundLease`, `tab`. State syncs across tabs/windows via `storage` events. No Firebase or server involvement.
- **Corrupt data is never trusted.** Every load, cross-tab event and mutation goes through the sanitizers: invalid records are dropped, bad fields repaired, duplicates removed, list sizes capped.
- **Concurrent edits** are atomic read-modify-write on the latest stored data (inside a Web Lock where available). Conflict rule: last writer wins per record; other records are preserved.
- **Custom alarm sound** is a Blob in IndexedDB (`planorama-time-focus/sounds`), max 2 MB. The legacy base64 localStorage sound is migrated and removed; legacy `rang.*` keys are deleted.

## Ringing
- Active rings are persisted (`rings`) and shown in **every** open window until dismissed, so a reload or an inactive pop-out cannot lose an alert. Ring ids are deterministic, so recovery never duplicates.
- **Sound** is played by one window at a time via a short-lived lease (`soundLease`), preferring the window with running audio, then visible, then focused. Every window still shows the visual alert. One notification per ring (unique tag).
- Sound stops after 60 s; the visual alert stays until dismissed.
- **Missed alarms** (noticed more than the grace window late) do not ring. They appear in Alarms and on the Overview; a one-time alarm turns off and can be rescheduled for tomorrow or dismissed.
- **Stale timers** (expired more than 10 minutes ago) finish silently and show "Finished X ago".
- Stopwatch actions are pure reducer steps applied to the latest stored state, so rapid laps are never lost.

## Browser limits (be honest in UI and docs)
- Alarms and timers ring only while a Planorama tab (or the pop-out window) is open. They cannot wake a closed browser or sleeping device. A background tab can be delayed by about a minute.
- Browsers block audio until a user gesture. If none has happened, the UI shows "No sound yet" with an Enable sound button; the visual alert and notification still work. Notifications need permission (requested from the Alarms tab).

## Theme
Light Planorama tokens only. The app has no app-wide dark theme; the clock offers its own dark stage.
