import type { Alarm, CountdownTimer, RingEvent } from "./types";
import { classifyAlarm, classifyTimerExpiry } from "./logic";

export interface DueResult { alarms: Alarm[]; timers: CountdownTimer[]; created: RingEvent[] }

/**
 * Pure "what happened since the last tick" step, applied to the LATEST stored alarms/timers.
 * - Alarm due → ring event; one-time alarms switch off; recurring alarms stay armed.
 * - Alarm noticed too late → recorded as missed (one-time alarms switch off, never moved to tomorrow).
 * - Timer expired recently → ring; expired long ago → finished silently (kept as history).
 * Ring ids are deterministic, so re-running after a crash or in another window cannot create duplicates.
 */
export function processDue(alarms: Alarm[], timers: CountdownTimer[], now: number): DueResult {
  const created: RingEvent[] = [];
  const nextAlarms = alarms.map((a) => {
    const v = classifyAlarm(a, now);
    if (!v) return a;
    const oneTime = a.days.length === 0;
    if (v.type === "missed") {
      return { ...a, missedOccurrence: v.key, lastFiredOccurrence: a.snoozeUntil != null ? a.lastFiredOccurrence : v.key, snoozeUntil: undefined, enabled: oneTime ? false : a.enabled };
    }
    created.push({ id: `alarm-${a.id}-${v.key}`, kind: "alarm", title: a.label || "Alarm", detail: a.time, sound: a.sound, sourceId: a.id, snoozeMinutes: a.snoozeMinutes, createdAt: now });
    const fired = { ...a, lastFiredOccurrence: v.fromSnooze ? a.lastFiredOccurrence : v.key, snoozeUntil: undefined };
    return oneTime ? { ...fired, enabled: false } : fired;
  });
  const nextTimers = timers.map((t) => {
    const v = classifyTimerExpiry(t, now);
    if (!v) return t;
    if (v === "ring") created.push({ id: `timer-${t.id}-${t.endAt}`, kind: "timer", title: t.name || "Timer", detail: "Time is up", sound: t.sound, sourceId: t.id, createdAt: now });
    return { ...t, status: "done" as const, endAt: null, remainingMs: 0, finishedAt: t.endAt ?? now };
  });
  return { alarms: nextAlarms, timers: nextTimers, created };
}
