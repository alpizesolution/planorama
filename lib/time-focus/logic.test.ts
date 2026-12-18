import { describe, expect, it } from "vitest";
import {
  AUTO_SILENCE_MS, LEASE_STALE_MS, SNOOZE_GRACE_MS, TIMER_STALE_MS, classifyAlarm, classifyTimerExpiry, leaderScore, ringIsAudible, shouldHoldLease, parseLease, stopwatchApply, formatAgo, buildLapRows, describeRepeat, formatAlarmTime, formatClockTime, formatCountdown, formatStopwatch,
  lastOccurrence, nextOccurrence, relativeOffsetLabel, stopwatchElapsed, timerRemaining, tzOffsetMinutes,
} from "./logic";
import { searchCities, CITY_CATALOG } from "./cities";
import type { Alarm } from "./types";

const alarm = (over: Partial<Alarm> = {}): Alarm => ({ id: "a", label: "x", time: "07:30", days: [], enabled: true, sound: "chime", snoozeMinutes: 5, ...over });
const at = (y: number, mo: number, d: number, h: number, mi: number, s = 0) => new Date(y, mo - 1, d, h, mi, s).getTime();

describe("formatting", () => {
  it("formats countdowns, rounding up", () => {
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(400)).toBe("00:01");
    expect(formatCountdown(65_000)).toBe("01:05");
    expect(formatCountdown(3_723_000)).toBe("1:02:03");
  });
  it("formats stopwatch with centiseconds", () => {
    expect(formatStopwatch(0)).toBe("00:00.00");
    expect(formatStopwatch(61_230)).toBe("01:01.23");
    expect(formatStopwatch(3_661_990)).toBe("1:01:01.99");
  });
  it("formats clock in 12 and 24 hour", () => {
    const d = new Date("2026-03-01T15:04:05Z");
    expect(formatClockTime(d, "UTC", true, true)).toMatchObject({ hour: "3", minute: "04", second: "05", period: "PM" });
    expect(formatClockTime(d, "UTC", false, false)).toMatchObject({ hour: "15", minute: "04", second: "", period: "" });
  });
  it("formats alarm times", () => {
    expect(formatAlarmTime("00:05", true)).toBe("12:05 AM");
    expect(formatAlarmTime("13:00", true)).toBe("1:00 PM");
    expect(formatAlarmTime("13:00", false)).toBe("13:00");
  });
  it("describes repeats", () => {
    expect(describeRepeat([])).toBe("Once");
    expect(describeRepeat([1, 2, 3, 4, 5])).toBe("Weekdays");
    expect(describeRepeat([0, 6])).toBe("Weekends");
    expect(describeRepeat([0, 1, 2, 3, 4, 5, 6])).toBe("Every day");
    expect(describeRepeat([3, 1])).toBe("Mon, Wed");
  });
});

describe("stopwatch and timers", () => {
  it("accumulates while running only", () => {
    expect(stopwatchElapsed({ status: "running", startedAt: 1000, elapsedMs: 500, laps: [] }, 1800)).toBe(1300);
    expect(stopwatchElapsed({ status: "paused", startedAt: null, elapsedMs: 500, laps: [] }, 9999)).toBe(500);
  });
  it("derives timer remaining from endAt", () => {
    const base = { id: "t", name: "t", durationMs: 10_000, remainingMs: 10_000, sound: "chime" as const };
    expect(timerRemaining({ ...base, status: "running", endAt: 5000 }, 2000)).toBe(3000);
    expect(timerRemaining({ ...base, status: "running", endAt: 1000 }, 2000)).toBe(0);
    expect(timerRemaining({ ...base, status: "paused", endAt: null, remainingMs: 4200 }, 2000)).toBe(4200);
    expect(timerRemaining({ ...base, status: "done", endAt: null, remainingMs: 0 }, 2000)).toBe(0);
  });
  it("computes lap splits and marks fastest/slowest", () => {
    const { rows, fastest, slowest } = buildLapRows([1000, 3500, 4000]);
    expect(rows.map((r) => r.split)).toEqual([500, 2500, 1000]);
    expect(rows[0].number).toBe(3);
    expect(fastest).toBe(3);
    expect(slowest).toBe(2);
    expect(buildLapRows([1000]).fastest).toBe(-1);
  });
});

describe("alarm scheduling", () => {
  it("finds next one-time occurrence today or tomorrow", () => {
    expect(nextOccurrence(alarm(), at(2026, 6, 10, 6, 0))).toBe(at(2026, 6, 10, 7, 30));
    expect(nextOccurrence(alarm(), at(2026, 6, 10, 8, 0))).toBe(at(2026, 6, 11, 7, 30));
  });
  it("respects weekday recurrence", () => {
    // 2026-06-10 is a Wednesday (3). Monday-only alarm → next Monday 2026-06-15.
    expect(nextOccurrence(alarm({ days: [1] }), at(2026, 6, 10, 6, 0))).toBe(at(2026, 6, 15, 7, 30));
    expect(lastOccurrence(alarm({ days: [1] }), at(2026, 6, 10, 6, 0))).toBe(at(2026, 6, 8, 7, 30));
  });
  it("rings within grace, once", () => {
    const now = at(2026, 6, 10, 7, 30, 20);
    const v = classifyAlarm(alarm({ lastFiredOccurrence: 0 }), now);
    expect(v).toEqual({ type: "ring", key: at(2026, 6, 10, 7, 30), fromSnooze: false });
    expect(classifyAlarm(alarm({ lastFiredOccurrence: at(2026, 6, 10, 7, 30) }), now)).toBeNull();
  });
  it("does nothing before the time or when disabled", () => {
    expect(classifyAlarm(alarm({ lastFiredOccurrence: at(2026, 6, 10, 0, 0) }), at(2026, 6, 10, 7, 29, 59))).toBeNull();
    expect(classifyAlarm(alarm({ enabled: false, lastFiredOccurrence: at(2026, 6, 10, 0, 0) }), at(2026, 6, 10, 7, 30, 5))).toBeNull();
  });
  it("M1: a one-time alarm noticed long after its time is MISSED, not silently rescheduled", () => {
    const v = classifyAlarm(alarm({ lastFiredOccurrence: at(2026, 6, 9, 20, 0) }), at(2026, 6, 10, 9, 0));
    expect(v).toEqual({ type: "missed", key: at(2026, 6, 10, 7, 30) });
  });
  it("M1: a recorded missed occurrence is not reported again", () => {
    expect(classifyAlarm(alarm({ lastFiredOccurrence: 0, missedOccurrence: at(2026, 6, 10, 7, 30) }), at(2026, 6, 10, 9, 0))).toBeNull();
  });
  it("re-rings after snooze expires, within snooze grace", () => {
    const a = alarm({ snoozeUntil: at(2026, 6, 10, 7, 35), lastFiredOccurrence: at(2026, 6, 10, 7, 30) });
    expect(classifyAlarm(a, at(2026, 6, 10, 7, 34))).toBeNull();
    expect(classifyAlarm(a, at(2026, 6, 10, 7, 35, 1))).toMatchObject({ type: "ring", fromSnooze: true });
  });
  it("a snooze noticed far too late is missed", () => {
    const until = at(2026, 6, 10, 7, 35);
    expect(classifyAlarm(alarm({ snoozeUntil: until }), until + SNOOZE_GRACE_MS + 1000)).toEqual({ type: "missed", key: until });
  });
  it("rejects invalid times", () => {
    expect(nextOccurrence(alarm({ time: "25:00" }), 0)).toBeNull();
  });
  it("DST: a daily alarm stays at wall-clock time across the day changes", () => {
    // Using local-time construction means the same HH:MM is produced regardless of the zone's offset change.
    const a = alarm({ days: [] });
    const d1 = new Date(nextOccurrence(a, at(2026, 3, 7, 8, 0))!); // before a typical US spring-forward
    const d2 = new Date(nextOccurrence(a, at(2026, 3, 8, 8, 0))!);
    expect([d1.getHours(), d1.getMinutes(), d2.getHours(), d2.getMinutes()]).toEqual([7, 30, 7, 30]);
  });
});

describe("M2 stale timers", () => {
  const t = { id: "t", name: "t", durationMs: 1000, remainingMs: 1000, sound: "chime" as const, status: "running" as const };
  it("rings when it just expired", () => expect(classifyTimerExpiry({ ...t, endAt: 1000 }, 1000 + 60_000)).toBe("ring"));
  it("is recorded as stale (no ring) after the recovery window", () => expect(classifyTimerExpiry({ ...t, endAt: 1000 }, 1000 + TIMER_STALE_MS + 1)).toBe("stale"));
  it("ignores timers still running or not running", () => {
    expect(classifyTimerExpiry({ ...t, endAt: 5000 }, 1000)).toBeNull();
    expect(classifyTimerExpiry({ ...t, status: "paused", endAt: null }, 1000)).toBeNull();
  });
});

describe("H3 stopwatch reducer", () => {
  const idle = { status: "idle" as const, startedAt: null, elapsedMs: 0, laps: [] as number[] };
  it("applies three rapid laps in sequence without losing any", () => {
    let sw = stopwatchApply(idle, { type: "start" }, 1000);
    sw = stopwatchApply(sw, { type: "lap" }, 1500);
    sw = stopwatchApply(sw, { type: "lap" }, 1500); // same millisecond
    sw = stopwatchApply(sw, { type: "lap" }, 1501);
    expect(sw.laps).toEqual([500, 500, 501]);
  });
  it("ignores lap/pause when not running and double start", () => {
    expect(stopwatchApply(idle, { type: "lap" }, 5)).toBe(idle);
    const run = stopwatchApply(idle, { type: "start" }, 10);
    expect(stopwatchApply(run, { type: "start" }, 99)).toBe(run);
  });
  it("pause then resume accumulates and reset clears", () => {
    let sw = stopwatchApply(idle, { type: "start" }, 0);
    sw = stopwatchApply(sw, { type: "pause" }, 700);
    sw = stopwatchApply(sw, { type: "start" }, 5000);
    expect(stopwatchElapsed(sw, 5300)).toBe(1000);
    expect(stopwatchApply(sw, { type: "reset" }, 6000)).toEqual(idle);
  });
});

describe("sound policy (M3, H2)", () => {
  it("auto-silences after the timeout while the ring itself persists", () => {
    expect(ringIsAudible({ createdAt: 0 }, AUTO_SILENCE_MS - 1)).toBe(true);
    expect(ringIsAudible({ createdAt: 0 }, AUTO_SILENCE_MS)).toBe(false);
  });
  it("prefers focused, visible, unlocked windows", () => {
    const hidden = leaderScore({ focused: false, visible: false, audioRunning: false });
    const visibleBlocked = leaderScore({ focused: true, visible: true, audioRunning: false });
    const visibleReady = leaderScore({ focused: true, visible: true, audioRunning: true });
    expect(hidden < visibleBlocked && visibleBlocked < visibleReady).toBe(true);
  });
  it("a healthy window takes over from an inactive holder; a weaker one does not steal", () => {
    const hold = { id: "popout", score: 0, at: 1000 };
    expect(shouldHoldLease(hold, { id: "main", score: 7, at: 1500 }, 1500)).toBe(true);
    expect(shouldHoldLease({ id: "main", score: 7, at: 1000 }, { id: "popout", score: 0, at: 1500 }, 1500)).toBe(false);
  });
  it("a stale lease is taken over; the holder keeps its own lease", () => {
    expect(shouldHoldLease({ id: "gone", score: 7, at: 0 }, { id: "me", score: 0, at: 10_000 }, 10_000)).toBe(true);
    expect(shouldHoldLease({ id: "me", score: 0, at: 9_900 }, { id: "me", score: 0, at: 10_000 }, 10_000)).toBe(true);
    expect(shouldHoldLease(null, { id: "me", score: 0, at: 1 }, 1)).toBe(true);
  });
});

describe("sound lease validation", () => {
  const me = { id: "me", score: 0, at: 10_000 };
  const now = 10_000;
  const bad: [string, unknown][] = [
    ["null", null], ["undefined", undefined], ["string", "x"], ["number", 5], ["boolean", true], ["array", [1, 2]], ["empty object", {}],
    ["missing id", { at: now, score: 9 }], ["empty id", { id: "", at: now, score: 9 }], ["numeric id", { id: 3, at: now, score: 9 }],
    ["missing at", { id: "z", score: 9 }], ["string at", { id: "z", at: "10000", score: 9 }], ["NaN at", { id: "z", at: NaN, score: 9 }],
    ["Infinity at", { id: "z", at: Infinity, score: 9 }], ["missing score", { id: "z", at: now }], ["string score", { id: "z", at: now, score: "9" }],
    ["NaN score", { id: "z", at: now, score: NaN }], ["Infinity score", { id: "z", at: now, score: Infinity }],
  ];
  it.each(bad)("malformed lease (%s) is rejected and any valid window reclaims it", (_n, lease) => {
    expect(parseLease(lease)).toBeNull();
    expect(shouldHoldLease(lease, me, now)).toBe(true);
  });
  it("a far-future lease is stale and can be reclaimed", () => {
    expect(shouldHoldLease({ id: "z", at: now + 9e15, score: 99 }, me, now)).toBe(true);
    expect(shouldHoldLease({ id: "z", at: now + LEASE_STALE_MS + 1, score: 99 }, me, now)).toBe(true);
  });
  it("a lease slightly ahead (clock jitter) from a stronger window is still honored", () => {
    expect(shouldHoldLease({ id: "z", at: now + 500, score: 99 }, me, now)).toBe(false);
  });
  it("valid lease handoff is unchanged", () => {
    expect(parseLease({ id: "a", at: 1, score: 2 })).toEqual({ id: "a", at: 1, score: 2 });
    expect(shouldHoldLease({ id: "a", at: now - 100, score: 5 }, me, now)).toBe(false);
    expect(shouldHoldLease({ id: "a", at: now - 100, score: 5 }, { ...me, score: 6 }, now)).toBe(true);
    expect(shouldHoldLease({ id: "a", at: now - LEASE_STALE_MS - 1, score: 99 }, me, now)).toBe(true);
  });
});

describe("formatAgo", () => {
  it("formats", () => {
    expect(formatAgo(30_000)).toBe("just now");
    expect(formatAgo(5 * 60_000)).toBe("5 min ago");
    expect(formatAgo(3 * 3600_000)).toBe("3h ago");
    expect(formatAgo(3 * 86400_000)).toBe("3 days ago");
  });
});

describe("time zones", () => {
  const d = new Date("2026-01-15T12:00:00Z");
  it("computes offsets including half-hour zones", () => {
    expect(tzOffsetMinutes("UTC", d)).toBe(0);
    expect(tzOffsetMinutes("Asia/Tokyo", d)).toBe(540);
    expect(tzOffsetMinutes("Asia/Kolkata", d)).toBe(330);
    expect(tzOffsetMinutes("America/New_York", d)).toBe(-300);
  });
  it("handles DST differences", () => {
    expect(tzOffsetMinutes("America/New_York", new Date("2026-07-15T12:00:00Z"))).toBe(-240);
  });
  it("labels relative offsets", () => {
    expect(relativeOffsetLabel("Asia/Tokyo", "UTC", d)).toBe("9h ahead");
    expect(relativeOffsetLabel("America/New_York", "UTC", d)).toBe("5h behind");
    expect(relativeOffsetLabel("Asia/Kolkata", "UTC", d)).toBe("5h 30m ahead");
    expect(relativeOffsetLabel("UTC", "UTC", d)).toBe("Same time");
  });
  it("every catalog zone is valid", () => {
    for (const c of CITY_CATALOG) expect(() => tzOffsetMinutes(c.tz, d)).not.toThrow();
  });
  it("searches cities by name/country and excludes added ones", () => {
    expect(searchCities("tok").map((c) => c.id)).toEqual(["tokyo"]);
    expect(searchCities("japan")[0].id).toBe("tokyo");
    expect(searchCities("tok", ["tokyo"])).toEqual([]);
  });
});
