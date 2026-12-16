# Planorama Product Requirements

## Product

Planorama is a personal and multi-calendar planning application with a colorful year/month/day calendar, flexible tasks, habits, recurrence, and optional Google Calendar synchronization.

## Users

- Individuals planning tasks, habits, appointments, and events.
- Virtual assistants managing personal and authorized client calendars. Account isolation and read-only calendar behavior are important requirements.

## Verified capabilities

- Dashboard, day, week, work-week, month, year, yearline, agenda, and Kanban views.
- Tasks with dates, times, priorities, labels, status, pinning, recurrence, deletion, and completion.
- Habits, check-ins, project management in Settings, labels, template storage, themes, backups and preferences.
- Google Calendar OAuth, multi-account calendar selection, two-way sync, conflict handling, and read-only protection.
- Local-first guest mode and optional Firebase authentication/configuration.

## Known gaps / Needs Verification

- The earlier feature audit predates the Projects controls in Settings. Verify project changes persist after reload.
- `lib/schedule/recurrence.ts` implements year increments. Leap-day behavior across creation and editing needs verification.
- Appointment schedules calculate internal availability but do not provide a public booking page or guest booking API.
- Browser push notifications and subtasks/checklists are not implemented according to the audit.

## Product constraints

Preserve the Planorama visual identity, existing Next.js architecture, local-first behavior, Google Calendar safeguards, and responsive calendar interactions.
