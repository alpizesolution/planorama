import { describe, expect, it } from "vitest";
import { DEFAULT_POMODORO_SETTINGS, type PomodoroSession } from "./types";
import { loadPomodoroState, mergeHistory, sanitizeHistory, sanitizeSession, sanitizeSettings } from "./validation";
import { POMODORO_HISTORY_KEY, POMODORO_SETTINGS_KEY, POMODORO_STATE_KEY } from "./storage";
import { MemoryStorage } from "./test-utils";

const FALLBACK: PomodoroSession = {
  id: "",
  mode: "focus",
  status: "idle",
  durationSeconds: 1500,
  startedAt: null,
  endAt: null,
  pausedAt: null,
  remainingSeconds: 1500,
  revision: 0,
};

describe("Malformed saved data (fix 5): settings", () => {
  it("keeps valid custom settings exactly", () => {
    const custom = { ...DEFAULT_POMODORO_SETTINGS, focusMinutes: 50, sessionsBeforeLongBreak: 3, soundEnabled: true };
    expect(sanitizeSettings(custom)).toEqual(custom);
  });

  it("replaces only invalid values with defaults", () => {
    const repaired = sanitizeSettings({
      focusMinutes: 0,
      shortBreakMinutes: "5",
      longBreakMinutes: Number.NaN,
      sessionsBeforeLongBreak: -2,
      dailyFocusGoalMinutes: 30,
      autoStartBreaks: "yes",
      soundEnabled: true,
    });
    expect(repaired).toEqual({
      ...DEFAULT_POMODORO_SETTINGS,
      dailyFocusGoalMinutes: 30,
      soundEnabled: true,
    });
  });

  it("uses defaults for non-object values", () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_POMODORO_SETTINGS);
    expect(sanitizeSettings([1, 2])).toEqual(DEFAULT_POMODORO_SETTINGS);
    expect(sanitizeSettings("x")).toEqual(DEFAULT_POMODORO_SETTINGS);
  });
});

describe("Malformed saved data (fix 5): session", () => {
  it("keeps a valid running session, its task and its cycle count", () => {
    const running: PomodoroSession = {
      id: "s1",
      mode: "focus",
      status: "running",
      durationSeconds: 1500,
      startedAt: 1000,
      endAt: 1_501_000,
      pausedAt: null,
      remainingSeconds: 1500,
      taskId: "task-7",
      revision: 3,
      cycleFocusCount: 2,
    };
    expect(sanitizeSession(running, FALLBACK)).toEqual(running);
  });

  it("returns the fallback for values that are not sessions", () => {
    expect(sanitizeSession("broken", FALLBACK)).toBe(FALLBACK);
    expect(sanitizeSession(null, FALLBACK)).toBe(FALLBACK);
    expect(sanitizeSession([], null)).toBeNull();
  });

  it("repairs bad fields so the timer cannot get stuck", () => {
    const repaired = sanitizeSession({
      id: 42,
      mode: "nap",
      status: "running",
      durationSeconds: -5,
      endAt: "soon",
      remainingSeconds: Number.NaN,
      revision: "two",
      cycleFocusCount: -1,
    }, FALLBACK);
    expect(repaired).toMatchObject({
      id: "",
      mode: "focus",
      status: "idle",
      durationSeconds: 1500,
      endAt: null,
      remainingSeconds: 1500,
      revision: 0,
    });
    expect(repaired?.cycleFocusCount).toBeUndefined();
  });

  it("turns a paused session with no time left into an idle one", () => {
    const repaired = sanitizeSession({ ...FALLBACK, id: "p", status: "paused", remainingSeconds: 0, pausedAt: 5 }, FALLBACK);
    expect(repaired).toMatchObject({ status: "idle", remainingSeconds: 1500, pausedAt: null });
  });
});

describe("Malformed saved data (fix 5): history", () => {
  it("returns an empty list for anything that is not a list", () => {
    expect(sanitizeHistory({})).toEqual([]);
    expect(sanitizeHistory("x")).toEqual([]);
    expect(sanitizeHistory(undefined)).toEqual([]);
  });

  it("keeps every readable entry with its task, in order, and drops unreadable ones and repeats", () => {
    const history = sanitizeHistory([
      { id: "a", mode: "focus", completedAt: 10, durationMinutes: 25, taskId: "t1" },
      null,
      { id: "", completedAt: 11, durationMinutes: 25 },
      { id: "b", mode: "focus", completedAt: "x", durationMinutes: 25 },
      { id: "c", mode: "focus", completedAt: 12, durationMinutes: 50 },
      { id: "a", mode: "focus", completedAt: 13, durationMinutes: 25 },
      { id: "d", mode: "shortBreak", completedAt: 14, durationMinutes: 5 },
    ]);
    expect(history).toEqual([
      { id: "a", mode: "focus", completedAt: 10, durationMinutes: 25, taskId: "t1" },
      { id: "c", mode: "focus", completedAt: 12, durationMinutes: 50 },
    ]);
  });

  it("merges two lists by id without losing entries", () => {
    const one = [{ id: "a", mode: "focus" as const, completedAt: 1, durationMinutes: 25 }];
    const two = [
      { id: "a", mode: "focus" as const, completedAt: 1, durationMinutes: 25 },
      { id: "b", mode: "focus" as const, completedAt: 2, durationMinutes: 25 },
    ];
    expect(mergeHistory(one, two).map((entry) => entry.id)).toEqual(["a", "b"]);
  });
});

describe("Refresh restoration", () => {
  it("restores the running session, custom settings and history after a refresh", () => {
    const storage = new MemoryStorage();
    const settings = { ...DEFAULT_POMODORO_SETTINGS, focusMinutes: 40, sessionsBeforeLongBreak: 2 };
    const session: PomodoroSession = { ...FALLBACK, id: "r1", status: "running", startedAt: 1, endAt: 2_400_001, durationSeconds: 2400, remainingSeconds: 2400, taskId: "t9", revision: 5, cycleFocusCount: 1 };
    const history = [{ id: "h1", mode: "focus", completedAt: 100, durationMinutes: 40, taskId: "t9" }];
    storage.setItem(POMODORO_SETTINGS_KEY, JSON.stringify(settings));
    storage.setItem(POMODORO_STATE_KEY, JSON.stringify(session));
    storage.setItem(POMODORO_HISTORY_KEY, JSON.stringify(history));
    const loaded = loadPomodoroState(storage, FALLBACK);
    expect(loaded.settings).toEqual(settings);
    expect(loaded.session).toEqual(session);
    expect(loaded.history).toEqual(history);
  });

  it("loads defaults from corrupted storage without throwing and without rewriting it", () => {
    const storage = new MemoryStorage();
    storage.setItem(POMODORO_SETTINGS_KEY, "{bad");
    storage.setItem(POMODORO_STATE_KEY, "\"oops\"");
    storage.setItem(POMODORO_HISTORY_KEY, "{}");
    const loaded = loadPomodoroState(storage, FALLBACK);
    expect(loaded).toEqual({ settings: DEFAULT_POMODORO_SETTINGS, session: FALLBACK, history: [] });
    expect(storage.getItem(POMODORO_SETTINGS_KEY)).toBe("{bad");
    expect(storage.getItem(POMODORO_HISTORY_KEY)).toBe("{}");
  });

  it("loads defaults when storage is unavailable", () => {
    expect(loadPomodoroState(null, FALLBACK)).toEqual({ settings: DEFAULT_POMODORO_SETTINGS, session: FALLBACK, history: [] });
  });
});
