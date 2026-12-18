import { describe, expect, it } from "vitest";
import { mergeRings, sanitizeAlarms, sanitizeCityIds, sanitizePrefs, sanitizeRings, sanitizeStopwatch, sanitizeTimers } from "./sanitize";
import { mutateStored, readStored, withStoreLock, type KeyValueStorage } from "./store";
import { validateSoundFile, MAX_CUSTOM_SOUND_BYTES } from "./sound-store";
import { stopwatchApply } from "./logic";
import { DEFAULT_STOPWATCH } from "./types";

const env = { now: 1_000_000, newId: () => "generated" };
const mem = (): KeyValueStorage & { data: Record<string, string> } => {
  const data: Record<string, string> = {};
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
};

describe("H1 corrupt storage", () => {
  const good = { id: "ok", label: "Wake", time: "07:30", days: [1, 2], enabled: true, sound: "bell", snoozeMinutes: 10, lastFiredOccurrence: 5 };
  it("drops null, strings, numbers and objects without a valid time — keeps valid entries", () => {
    const out = sanitizeAlarms([null, "x", 7, {}, { id: "bad", time: "99:99" }, good, [], { time: 5 }], env);
    expect(out.map((a) => a.id)).toEqual(["ok"]);
    expect(out[0]).toMatchObject({ label: "Wake", days: [1, 2], sound: "bell", snoozeMinutes: 10 });
  });
  it("repairs missing ids and out-of-range fields instead of crashing", () => {
    const [a] = sanitizeAlarms([{ time: "06:00", days: [9, -1, "x", 3, 3], sound: "nope", snoozeMinutes: 9999, label: 12 }], env);
    expect(a).toMatchObject({ id: "generated", days: [3], sound: "chime", snoozeMinutes: 5, label: "", enabled: true, lastFiredOccurrence: 1_000_000 });
  });
  it("dedupes duplicate ids (first wins)", () => {
    expect(sanitizeAlarms([{ ...good, label: "A" }, { ...good, label: "B" }], env)).toHaveLength(1);
  });
  it("non-array storage values become empty lists", () => {
    expect(sanitizeAlarms({ a: 1 }, env)).toEqual([]);
    expect(sanitizeTimers("oops", env)).toEqual([]);
    expect(sanitizeRings(42, env)).toEqual([]);
  });
  it("sanitizes timers: bad durations dropped, inconsistent running state repaired", () => {
    const out = sanitizeTimers([null, { id: "a", durationMs: 5 }, { id: "b" }, { id: "c", durationMs: 60_000, status: "running" }, { id: "d", durationMs: 60_000, status: "running", endAt: 9_000_000, remainingMs: 1e12 }, { id: "e", durationMs: 1e15 }], env);
    expect(out.map((t) => t.id)).toEqual(["c", "d"]);
    expect(out[0]).toMatchObject({ status: "paused", endAt: null });
    expect(out[1]).toMatchObject({ status: "running", endAt: 9_000_000, remainingMs: 60_000 });
  });
  it("sanitizes the stopwatch", () => {
    expect(sanitizeStopwatch(null)).toEqual(DEFAULT_STOPWATCH);
    expect(sanitizeStopwatch({ status: "running" })).toMatchObject({ status: "paused", startedAt: null });
    expect(sanitizeStopwatch({ status: "paused", elapsedMs: -5, laps: [100, "x", 50, NaN, 300] })).toMatchObject({ elapsedMs: 0, laps: [100, 300] });
  });
  it("sanitizes prefs and city ids", () => {
    expect(sanitizePrefs({ hour12: "yes", face: "comic", accent: "blue" })).toMatchObject({ hour12: true, face: "bold", accent: "blue" });
    expect(sanitizeCityIds(["tokyo", "atlantis", 5, "tokyo", "paris"])).toEqual(["tokyo", "paris"]);
    expect(sanitizeCityIds("x")).toEqual(["new-york", "london", "tokyo"]);
  });
  it("one corrupt stored record is removed on the next write while valid records survive", () => {
    const st = mem();
    st.setItem("k", JSON.stringify([{ id: "ok", time: "07:00", days: [], enabled: true, lastFiredOccurrence: 1 }, null, { id: "bad" }]));
    const out = mutateStored("k", (r) => sanitizeAlarms(r, env), (c) => c, st);
    expect(out.map((a) => a.id)).toEqual(["ok"]);
    expect(JSON.parse(st.data.k)).toHaveLength(1);
  });
  it("invalid JSON in storage reads as empty rather than throwing", () => {
    const st = mem(); st.setItem("k", "{not json");
    expect(readStored("k", (r) => sanitizeAlarms(r, env), st)).toEqual([]);
  });
});

describe("H3 + M7 store-level concurrency", () => {
  it("three rapid Laps through the store keep every lap", () => {
    const st = mem();
    const act = (a: Parameters<typeof stopwatchApply>[1], now: number) => mutateStored("sw", sanitizeStopwatch, (c) => stopwatchApply(c, a, now), st);
    act({ type: "start" }, 1000); act({ type: "lap" }, 1400); act({ type: "lap" }, 1400); act({ type: "lap" }, 1401);
    expect(sanitizeStopwatch(JSON.parse(st.data.sw)).laps).toEqual([400, 400, 401]);
  });
  it("two windows editing different alarms do not overwrite each other, even from stale copies", () => {
    const st = mem();
    const san = (r: unknown) => sanitizeAlarms(r, env);
    const base = [{ id: "a", time: "06:00", days: [], enabled: true, label: "A", lastFiredOccurrence: 1 }, { id: "b", time: "08:00", days: [], enabled: true, label: "B", lastFiredOccurrence: 1 }];
    st.setItem("al", JSON.stringify(base));
    // Window 1 and window 2 both loaded `base` earlier (stale). Each applies only its own change to the LATEST data:
    mutateStored("al", san, (c) => c.map((x) => (x.id === "a" ? { ...x, label: "A edited by window 1" } : x)), st);
    mutateStored("al", san, (c) => c.map((x) => (x.id === "b" ? { ...x, enabled: false } : x)), st);
    const final = sanitizeAlarms(JSON.parse(st.data.al), env);
    expect(final.find((x) => x.id === "a")?.label).toBe("A edited by window 1");
    expect(final.find((x) => x.id === "b")?.enabled).toBe(false);
  });
  it("two windows adding timers at once keeps both", () => {
    const st = mem();
    const san = (r: unknown) => sanitizeTimers(r, env);
    const t = (id: string) => ({ id, name: id, durationMs: 5000, status: "idle" as const, endAt: null, remainingMs: 5000, sound: "chime" as const });
    mutateStored("t", san, (c) => [...c, t("one")], st);
    mutateStored("t", san, (c) => [...c, t("two")], st);
    expect(sanitizeTimers(JSON.parse(st.data.t), env).map((x) => x.id)).toEqual(["one", "two"]);
  });
  it("withStoreLock runs queued operations in order and surfaces errors", async () => {
    const order: number[] = [];
    await Promise.all([withStoreLock(() => order.push(1)), withStoreLock(() => order.push(2)), withStoreLock(() => order.push(3))]);
    expect(order).toEqual([1, 2, 3]);
    await expect(withStoreLock(() => { throw new Error("boom"); })).rejects.toThrow("boom");
  });
});

describe("H4 persisted rings", () => {
  const ring = (id: string) => ({ id, kind: "alarm" as const, title: "T", detail: "07:00", sound: "chime" as const, sourceId: "a", createdAt: 10 });
  it("round-trips through sanitize and drops invalid records", () => {
    const out = sanitizeRings([ring("r1"), null, { id: "x", kind: "nope", sourceId: "a" }, { kind: "alarm", sourceId: "a" }, ring("r1")], env);
    expect(out.map((r) => r.id)).toEqual(["r1"]);
  });
  it("recovery never duplicates a ring that already exists", () => {
    const first = mergeRings([], [ring("r1")]);
    const second = mergeRings(first.rings, [ring("r1"), ring("r2")]);
    expect(first.added).toHaveLength(1);
    expect(second.added.map((r) => r.id)).toEqual(["r2"]);
    expect(second.rings.map((r) => r.id)).toEqual(["r1", "r2"]);
  });
  it("dismissing removes the ring from the persisted list", () => {
    const st = mem();
    mutateStored("r", (r) => sanitizeRings(r, env), (c) => mergeRings(c, [ring("a"), ring("b")]).rings, st);
    mutateStored("r", (r) => sanitizeRings(r, env), (c) => c.filter((x) => x.id !== "a"), st);
    expect(sanitizeRings(JSON.parse(st.data.r), env).map((r) => r.id)).toEqual(["b"]);
  });
});

describe("M4 custom sound validation", () => {
  it("accepts small audio, rejects non-audio, empty and oversized files", () => {
    expect(validateSoundFile({ type: "audio/mpeg", size: 1000 }).ok).toBe(true);
    expect(validateSoundFile({ type: "image/png", size: 1000 }).ok).toBe(false);
    expect(validateSoundFile({ type: "audio/wav", size: 0 }).ok).toBe(false);
    expect(validateSoundFile({ type: "audio/wav", size: MAX_CUSTOM_SOUND_BYTES + 1 }).ok).toBe(false);
  });
});
