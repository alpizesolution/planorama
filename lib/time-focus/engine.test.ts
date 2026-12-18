import { describe, expect, it } from "vitest";
import { processDue } from "./engine";
import { mergeRings, sanitizeRings } from "./sanitize";
import { TIMER_STALE_MS } from "./logic";
import type { Alarm, CountdownTimer } from "./types";

const at = (d: number, h: number, m: number, s = 0) => new Date(2026, 5, d, h, m, s).getTime();
const alarm = (o: Partial<Alarm> = {}): Alarm => ({ id: "a", label: "Wake", time: "07:30", days: [], enabled: true, sound: "chime", snoozeMinutes: 5, lastFiredOccurrence: at(10, 0, 0), ...o });
const timer = (o: Partial<CountdownTimer> = {}): CountdownTimer => ({ id: "t", name: "Tea", durationMs: 5000, status: "running", endAt: 10_000, remainingMs: 5000, sound: "chime", ...o });

describe("processDue — alarms", () => {
  it("rings a due one-time alarm once and switches it off", () => {
    const now = at(10, 7, 30, 10);
    const r = processDue([alarm()], [], now);
    expect(r.created).toHaveLength(1);
    expect(r.created[0]).toMatchObject({ kind: "alarm", title: "Wake", id: `alarm-a-${at(10, 7, 30)}` });
    expect(r.alarms[0]).toMatchObject({ enabled: false, lastFiredOccurrence: at(10, 7, 30) });
    expect(processDue(r.alarms, [], now + 1000).created).toHaveLength(0); // no duplicate on the next tick
  });
  it("keeps a recurring alarm armed after ringing", () => {
    const r = processDue([alarm({ days: [0, 1, 2, 3, 4, 5, 6] })], [], at(10, 7, 30, 5));
    expect(r.created).toHaveLength(1);
    expect(r.alarms[0].enabled).toBe(true);
  });
  it("M1: a one-time alarm found hours late is recorded as missed, switched off and NOT rescheduled", () => {
    const r = processDue([alarm()], [], at(10, 11, 0));
    expect(r.created).toHaveLength(0);
    expect(r.alarms[0]).toMatchObject({ enabled: false, missedOccurrence: at(10, 7, 30) });
    expect(processDue(r.alarms, [], at(11, 7, 30, 5)).created).toHaveLength(0); // disabled: tomorrow does not ring
  });
  it("M1: a recurring alarm missed today records it but stays armed for the next occurrence", () => {
    const r = processDue([alarm({ days: [0, 1, 2, 3, 4, 5, 6] })], [], at(10, 11, 0));
    expect(r.alarms[0]).toMatchObject({ enabled: true, missedOccurrence: at(10, 7, 30) });
    expect(processDue(r.alarms, [], at(11, 7, 30, 5)).created).toHaveLength(1);
  });
  it("snooze → rings again → one-time alarm ends disabled", () => {
    const snoozed = alarm({ enabled: true, snoozeUntil: at(10, 7, 35), lastFiredOccurrence: at(10, 7, 30) });
    const r = processDue([snoozed], [], at(10, 7, 35, 2));
    expect(r.created[0].id).toBe(`alarm-a-${at(10, 7, 35)}`);
    expect(r.alarms[0]).toMatchObject({ enabled: false, snoozeUntil: undefined, lastFiredOccurrence: at(10, 7, 30) });
  });
  it("one bad alarm among several does not affect the others", () => {
    const r = processDue([alarm({ id: "x", time: "99:99" }), alarm({ id: "y" })], [], at(10, 7, 30, 5));
    expect(r.created.map((c) => c.sourceId)).toEqual(["y"]);
  });
});

describe("processDue — timers", () => {
  it("rings a timer that just expired and marks it done with a finish time", () => {
    const r = processDue([], [timer()], 11_000);
    expect(r.created[0]).toMatchObject({ kind: "timer", id: "timer-t-10000" });
    expect(r.timers[0]).toMatchObject({ status: "done", finishedAt: 10_000, remainingMs: 0 });
  });
  it("M2: a timer that expired long ago finishes silently (no ring) but keeps its finish time", () => {
    const r = processDue([], [timer({ endAt: 10_000 })], 10_000 + TIMER_STALE_MS + 1);
    expect(r.created).toHaveLength(0);
    expect(r.timers[0]).toMatchObject({ status: "done", finishedAt: 10_000 });
  });
  it("independent timers: only the expired one changes", () => {
    const r = processDue([], [timer({ id: "a", endAt: 5_000 }), timer({ id: "b", endAt: 900_000 })], 6_000);
    expect(r.timers.map((t) => t.status)).toEqual(["done", "running"]);
  });
});

describe("H4 recovery without duplicates", () => {
  it("two windows (or a reload) processing the same moment yield one persisted ring", () => {
    const now = at(10, 7, 30, 5);
    const a = processDue([alarm()], [], now);
    const stored = mergeRings([], a.created).rings;
    // another window raced with a stale copy of the alarm and recomputes the same event
    const b = processDue([alarm()], [], now + 400);
    const merged = mergeRings(sanitizeRings(JSON.parse(JSON.stringify(stored))), b.created);
    expect(merged.added).toHaveLength(0);
    expect(merged.rings).toHaveLength(1);
  });
});
