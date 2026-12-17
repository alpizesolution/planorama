import { describe, expect, it } from "vitest";
import { advanceFocusCycle, dailyFocusMinutes, longBreakThreshold, nextPomodoroMode, pomodoroDurationSeconds } from "./logic";
import { DEFAULT_POMODORO_SETTINGS } from "./types";

describe("Pomodoro transition logic", () => {
  it("selects a short break after a focus session", () => {
    expect(nextPomodoroMode(1, 4, "focus")).toBe("shortBreak");
  });
  it("selects a long break at the configured threshold", () => {
    expect(nextPomodoroMode(4, 4, "focus")).toBe("longBreak");
    expect(nextPomodoroMode(6, 3, "focus")).toBe("longBreak");
  });
  it("returns focus after either break", () => {
    expect(nextPomodoroMode(4, 4, "shortBreak")).toBe("focus");
    expect(nextPomodoroMode(4, 4, "longBreak")).toBe("focus");
  });
  it("calculates daily focus minutes", () => {
    const today = new Date().toLocaleDateString("en-CA");
    expect(dailyFocusMinutes([
      { id: "a", mode: "focus", completedAt: Date.now(), durationMinutes: 25 },
      { id: "b", mode: "focus", completedAt: Date.now(), durationMinutes: 10 },
    ], today)).toBe(35);
  });
});

/** Run `focusSessions` focus sessions, each followed by its break, and list the breaks given. */
function breaksFor(focusSessions: number, sessionsBeforeLongBreak: number, start = 0) {
  let count: number | undefined = start;
  const breaks: string[] = [];
  for (let index = 0; index < focusSessions; index += 1) {
    const afterFocus = advanceFocusCycle(count, sessionsBeforeLongBreak, "focus");
    breaks.push(afterFocus.nextMode);
    const afterBreak = advanceFocusCycle(afterFocus.cycleFocusCount, sessionsBeforeLongBreak, afterFocus.nextMode);
    expect(afterBreak.nextMode).toBe("focus");
    count = afterBreak.cycleFocusCount;
  }
  return breaks;
}

describe("Long-break cycle (fix 2)", () => {
  it("gives a short break after the very first focus session (default threshold of 4)", () => {
    expect(advanceFocusCycle(0, DEFAULT_POMODORO_SETTINGS.sessionsBeforeLongBreak, "focus").nextMode).toBe("shortBreak");
  });

  it("gives the long break after the 4th, 8th and 12th focus sessions by default", () => {
    expect(breaksFor(12, 4)).toEqual([
      "shortBreak", "shortBreak", "shortBreak", "longBreak",
      "shortBreak", "shortBreak", "shortBreak", "longBreak",
      "shortBreak", "shortBreak", "shortBreak", "longBreak",
    ]);
  });

  it("honours custom thresholds", () => {
    expect(breaksFor(4, 2)).toEqual(["shortBreak", "longBreak", "shortBreak", "longBreak"]);
    expect(breaksFor(3, 1)).toEqual(["longBreak", "longBreak", "longBreak"]);
    expect(breaksFor(6, 3)).toEqual(["shortBreak", "shortBreak", "longBreak", "shortBreak", "shortBreak", "longBreak"]);
    const twelve = breaksFor(12, 12);
    expect(twelve.slice(0, 11).every((mode) => mode === "shortBreak")).toBe(true);
    expect(twelve[11]).toBe("longBreak");
  });

  it("treats a session saved before the cycle field existed as the start of a cycle", () => {
    expect(advanceFocusCycle(undefined, 4, "focus")).toEqual({ nextMode: "shortBreak", cycleFocusCount: 1 });
  });

  it("does not move the cycle when a break completes", () => {
    expect(advanceFocusCycle(2, 4, "shortBreak")).toEqual({ nextMode: "focus", cycleFocusCount: 2 });
    expect(advanceFocusCycle(0, 4, "longBreak")).toEqual({ nextMode: "focus", cycleFocusCount: 0 });
  });

  it("uses the new threshold right away when it is lowered mid-cycle", () => {
    expect(advanceFocusCycle(3, 2, "focus")).toEqual({ nextMode: "longBreak", cycleFocusCount: 0 });
  });

  it("falls back to a threshold of 1 for invalid values", () => {
    expect(longBreakThreshold(0)).toBe(1);
    expect(longBreakThreshold(Number.NaN)).toBe(1);
    expect(longBreakThreshold(2.7)).toBe(2);
  });

  it("computes durations from settings", () => {
    expect(pomodoroDurationSeconds("focus", DEFAULT_POMODORO_SETTINGS)).toBe(1500);
    expect(pomodoroDurationSeconds("shortBreak", DEFAULT_POMODORO_SETTINGS)).toBe(300);
    expect(pomodoroDurationSeconds("longBreak", DEFAULT_POMODORO_SETTINGS)).toBe(900);
  });
});
