import { describe, expect, it, vi } from "vitest";
import { DEFAULT_POMODORO_SETTINGS, type PomodoroHistoryEntry, type PomodoroSession, type PomodoroSettings } from "./types";
import { adoptStoredHistory, commitCompletion, flushUnsavedHistory, isCompletionDue, persistSession, persistSessionDetailed, planCompletion, runCompletion, type Coordinate } from "./completion";
import { withPomodoroCoordination } from "./coordination";
import { notifyCompletion } from "./alerts";
import { POMODORO_HISTORY_KEY, POMODORO_NOTIFIED_PREFIX, POMODORO_STATE_KEY, notificationKey } from "./storage";
import { readStoredHistory, readStoredSession } from "./validation";
import { MemoryStorage, createSerialLocks } from "./test-utils";

const NOW = 1_700_000_000_000;

function runningFocus(overrides: Partial<PomodoroSession> = {}): PomodoroSession {
  return {
    id: "focus-1",
    mode: "focus",
    status: "running",
    durationSeconds: 1500,
    startedAt: NOW - 1_500_000,
    endAt: NOW,
    pausedAt: null,
    remainingSeconds: 1500,
    taskId: "task-1",
    revision: 3,
    ...overrides,
  };
}

function storageWith(session: PomodoroSession, history: PomodoroHistoryEntry[] = []) {
  const storage = new MemoryStorage();
  storage.setItem(POMODORO_STATE_KEY, JSON.stringify(session));
  storage.setItem(POMODORO_HISTORY_KEY, JSON.stringify(history));
  return storage;
}

const direct: Coordinate = (operation) => operation();
const ids = () => {
  let next = 0;
  return () => `new-${(next += 1)}`;
};

describe("Completion decision", () => {
  it("is due only for a running session whose end time has passed", () => {
    expect(isCompletionDue(runningFocus(), NOW)).toBe(true);
    expect(isCompletionDue(runningFocus(), NOW - 1)).toBe(false);
    expect(isCompletionDue(runningFocus({ status: "paused", endAt: null }), NOW)).toBe(false);
  });

  it("records a focus session with its task and moves to a short break first (fix 2)", () => {
    const plan = planCompletion(runningFocus(), DEFAULT_POMODORO_SETTINGS, NOW);
    expect(plan.entry).toEqual({ id: "focus-1", mode: "focus", completedAt: NOW, durationMinutes: 25, taskId: "task-1" });
    expect(plan.session).toMatchObject({ mode: "shortBreak", status: "idle", durationSeconds: 300, remainingSeconds: 300, taskId: "task-1", revision: 4, cycleFocusCount: 1 });
  });

  it("does not record breaks in history (D4)", () => {
    const plan = planCompletion(runningFocus({ mode: "shortBreak", durationSeconds: 300 }), DEFAULT_POMODORO_SETTINGS, NOW);
    expect(plan.entry).toBeNull();
    expect(plan.session.mode).toBe("focus");
  });

  it("starts the next session with a new id when automatic transitions are on", () => {
    const settings: PomodoroSettings = { ...DEFAULT_POMODORO_SETTINGS, autoStartBreaks: true };
    const plan = planCompletion(runningFocus({ cycleFocusCount: 3 }), settings, NOW, () => "auto-1");
    expect(plan.session).toMatchObject({ id: "auto-1", mode: "longBreak", status: "running", endAt: NOW + 900_000, cycleFocusCount: 0, taskId: "task-1" });
  });

  it("dates a session that finished while the app was closed at its real end time", () => {
    const endedYesterday = NOW - 86_400_000;
    const plan = planCompletion(runningFocus({ endAt: endedYesterday }), DEFAULT_POMODORO_SETTINGS, NOW);
    expect(plan.entry?.completedAt).toBe(endedYesterday);
  });
});

describe("Long-break threshold end to end (fix 2)", () => {
  async function cycle(settings: PomodoroSettings, focusSessions: number) {
    const storage = new MemoryStorage();
    const newId = ids();
    let session: PomodoroSession = runningFocus({ id: newId(), taskId: undefined, revision: 0 });
    storage.setItem(POMODORO_STATE_KEY, JSON.stringify(session));
    let history: PomodoroHistoryEntry[] = [];
    const breaks: string[] = [];
    for (let index = 0; index < focusSessions; index += 1) {
      const afterFocus = await commitCompletion({ observed: session, settings, memoryHistory: history, now: NOW, storage, coordinate: direct, newId });
      breaks.push(afterFocus.session.mode);
      history = afterFocus.history;
      // Run the break, then start the next focus session the way start() does.
      const breakRunning: PomodoroSession = { ...afterFocus.session, id: newId(), status: "running", endAt: NOW };
      storage.setItem(POMODORO_STATE_KEY, JSON.stringify(breakRunning));
      const afterBreak = await commitCompletion({ observed: breakRunning, settings, memoryHistory: history, now: NOW, storage, coordinate: direct, newId });
      expect(afterBreak.session.mode).toBe("focus");
      session = { ...afterBreak.session, id: newId(), status: "running", endAt: NOW };
      storage.setItem(POMODORO_STATE_KEY, JSON.stringify(session));
    }
    return { breaks, history };
  }

  it("default threshold: long break after the 4th and 8th focus sessions only", async () => {
    const { breaks, history } = await cycle(DEFAULT_POMODORO_SETTINGS, 8);
    expect(breaks).toEqual(["shortBreak", "shortBreak", "shortBreak", "longBreak", "shortBreak", "shortBreak", "shortBreak", "longBreak"]);
    expect(history).toHaveLength(8);
  });

  it("custom threshold of 2", async () => {
    const { breaks } = await cycle({ ...DEFAULT_POMODORO_SETTINGS, sessionsBeforeLongBreak: 2 }, 4);
    expect(breaks).toEqual(["shortBreak", "longBreak", "shortBreak", "longBreak"]);
  });

  it("does not depend on how much older history exists", async () => {
    const storage = storageWith(runningFocus(), Array.from({ length: 4 }, (_, index) => ({ id: `old-${index}`, mode: "focus" as const, completedAt: index, durationMinutes: 25 })));
    const result = await commitCompletion({ observed: runningFocus(), settings: DEFAULT_POMODORO_SETTINGS, memoryHistory: [], now: NOW, storage, coordinate: direct });
    expect(result.session.mode).toBe("shortBreak");
  });
});

describe("Completion when notifications or sound fail (fix 1)", () => {
  const loud: PomodoroSettings = { ...DEFAULT_POMODORO_SETTINGS, notificationsEnabled: true, soundEnabled: true };

  it("completes, saves and records history even when the notification throws", async () => {
    const storage = storageWith(runningFocus());
    const warn = vi.fn();
    const result = await runCompletion({
      observed: runningFocus(),
      settings: loud,
      memoryHistory: [],
      now: NOW,
      storage,
      coordinate: direct,
      warn,
      alerts: {
        notify: () => {
          throw new TypeError("Failed to construct 'Notification': Illegal constructor.");
        },
        playSound: () => {
          throw new Error("audio blocked");
        },
      },
    });
    expect(result.session).toMatchObject({ mode: "shortBreak", status: "idle" });
    expect(readStoredSession(storage)).toMatchObject({ mode: "shortBreak", status: "idle", revision: 4 });
    expect(readStoredHistory(storage).map((entry) => entry.id)).toEqual(["focus-1"]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("completes with the real notification helper and an Android-style constructor", async () => {
    const storage = storageWith(runningFocus());
    const Android = Object.assign(function Android() {
      throw new TypeError("Illegal constructor");
    }, { permission: "granted" }) as unknown as Parameters<typeof notifyCompletion>[1];
    const result = await runCompletion({
      observed: runningFocus(),
      settings: loud,
      memoryHistory: [],
      now: NOW,
      storage,
      coordinate: direct,
      warn: () => undefined,
      alerts: { notify: (mode) => notifyCompletion(mode, Android, () => undefined), playSound: () => false },
    });
    expect(result.session.mode).toBe("shortBreak");
    expect(readStoredSession(storage)?.mode).toBe("shortBreak");
  });

  it("still completes in this tab when coordination itself fails", async () => {
    const failing: Coordinate = async () => {
      throw new Error("lock manager unavailable");
    };
    const notify = vi.fn();
    const result = await runCompletion({
      observed: runningFocus(),
      settings: loud,
      memoryHistory: [],
      now: NOW,
      storage: new MemoryStorage(),
      coordinate: failing,
      warn: () => undefined,
      alerts: { notify, playSound: () => true },
    });
    expect(result).toMatchObject({ won: true, persisted: false });
    expect(result.session.mode).toBe("shortBreak");
    expect(result.history.map((entry) => entry.id)).toEqual(["focus-1"]);
    expect(notify).toHaveBeenCalledOnce();
  });

  it("does not notify or play sound when they are turned off", async () => {
    const notify = vi.fn();
    const playSound = vi.fn();
    await runCompletion({ observed: runningFocus(), settings: DEFAULT_POMODORO_SETTINGS, memoryHistory: [], now: NOW, storage: storageWith(runningFocus()), coordinate: direct, alerts: { notify, playSound } });
    expect(notify).not.toHaveBeenCalled();
    expect(playSound).not.toHaveBeenCalled();
  });
});

describe("Cross-tab completion (fix 4)", () => {
  const loud: PomodoroSettings = { ...DEFAULT_POMODORO_SETTINGS, notificationsEnabled: true, soundEnabled: true, autoStartBreaks: true };

  async function twoTabs(makeCoordinate: (storage: MemoryStorage) => Coordinate) {
    const storage = storageWith(runningFocus());
    const coordinate = makeCoordinate(storage);
    const notify = vi.fn();
    const playSound = vi.fn();
    const newId = ids();
    const tab = () => runCompletion({ observed: runningFocus(), settings: loud, memoryHistory: [], now: NOW, storage, coordinate, newId, alerts: { notify, playSound } });
    const [first, second] = await Promise.all([tab(), tab()]);
    return { storage, notify, playSound, first, second };
  }

  it("with Web Locks: one tab completes and alerts, the other adopts its session", async () => {
    const locks = createSerialLocks();
    const { storage, notify, playSound, first, second } = await twoTabs(() => (operation) => withPomodoroCoordination(operation, { locks }));
    expect([first.won, second.won].sort()).toEqual([false, true]);
    expect(notify).toHaveBeenCalledOnce();
    expect(playSound).toHaveBeenCalledOnce();
    expect(first.session).toEqual(second.session);
    expect(readStoredSession(storage)).toEqual(first.session);
    expect(readStoredHistory(storage)).toHaveLength(1);
  });

  it("with the localStorage fallback: still one alert and one history entry", async () => {
    const { storage, notify, playSound, first, second } = await twoTabs((storage) => (operation) =>
      withPomodoroCoordination(operation, { locks: null, storage, pollMs: 1 }));
    expect(notify).toHaveBeenCalledOnce();
    expect(playSound).toHaveBeenCalledOnce();
    expect(first.session).toEqual(second.session);
    expect(readStoredHistory(storage)).toHaveLength(1);
  });

  it("a tab that wakes up after another tab finished adopts the stored session without alerting", async () => {
    const storage = storageWith(runningFocus());
    const firstTab = await commitCompletion({ observed: runningFocus(), settings: loud, memoryHistory: [], now: NOW, storage, coordinate: direct, newId: () => "next" });
    const lateTab = await commitCompletion({ observed: runningFocus(), settings: loud, memoryHistory: [], now: NOW + 5000, storage, coordinate: direct, newId: () => "other" });
    expect(firstTab.won).toBe(true);
    expect(lateTab).toMatchObject({ won: false, shouldAlert: false });
    expect(lateTab.session.id).toBe("next");
    expect(lateTab.history.map((entry) => entry.id)).toEqual(["focus-1"]);
  });

  it("alerts at most once for a completion that is retried", async () => {
    const storage = storageWith(runningFocus());
    storage.setItem(notificationKey("focus-1", 3), "1");
    const result = await commitCompletion({ observed: runningFocus(), settings: loud, memoryHistory: [], now: NOW, storage, coordinate: direct });
    expect(result.shouldAlert).toBe(false);
  });
});

describe("History and notification records over time (fix 6)", () => {
  it("never trims valid history and keeps one notification record", async () => {
    const existing = Array.from({ length: 500 }, (_, index) => ({ id: `h${index}`, mode: "focus" as const, completedAt: index, durationMinutes: 25 }));
    const storage = storageWith(runningFocus(), existing);
    for (let index = 0; index < 20; index += 1) storage.setItem(`${POMODORO_NOTIFIED_PREFIX}old-${index}`, "1");
    const result = await commitCompletion({ observed: runningFocus(), settings: DEFAULT_POMODORO_SETTINGS, memoryHistory: [], now: NOW, storage, coordinate: direct });
    expect(result.history).toHaveLength(501);
    expect(readStoredHistory(storage)).toHaveLength(501);
    expect(storage.keys().filter((key) => key.startsWith(POMODORO_NOTIFIED_PREFIX))).toEqual([notificationKey("focus-1", 3)]);
  });

  it("keeps the completion in memory and does not crash when storage is full", async () => {
    const storage = storageWith(runningFocus());
    storage.failWrites = true;
    const result = await runCompletion({ observed: runningFocus(), settings: DEFAULT_POMODORO_SETTINGS, memoryHistory: [], now: NOW, storage, coordinate: direct, warn: () => undefined });
    expect(result).toMatchObject({ won: true, persisted: false });
    expect(result.history.map((entry) => entry.id)).toEqual(["focus-1"]);
  });

  it("puts back history that only this tab still holds", async () => {
    const memoryOnly = [{ id: "kept", mode: "focus" as const, completedAt: 1, durationMinutes: 25 }];
    const storage = storageWith(runningFocus(), []);
    const result = await commitCompletion({ observed: runningFocus(), settings: DEFAULT_POMODORO_SETTINGS, memoryHistory: memoryOnly, now: NOW, storage, coordinate: direct });
    expect(readStoredHistory(storage).map((entry) => entry.id)).toEqual(["kept", "focus-1"]);
    expect(result.history).toHaveLength(2);
  });

  it("repairs corrupted stored history while keeping its readable entries", async () => {
    const storage = storageWith(runningFocus());
    storage.setItem(POMODORO_HISTORY_KEY, JSON.stringify([{ id: "good", mode: "focus", completedAt: 1, durationMinutes: 25 }, "junk"]));
    await commitCompletion({ observed: runningFocus(), settings: DEFAULT_POMODORO_SETTINGS, memoryHistory: [], now: NOW, storage, coordinate: direct });
    expect(readStoredHistory(storage).map((entry) => entry.id)).toEqual(["good", "focus-1"]);
  });
});

describe("User actions are never dropped (fix 3)", () => {
  const paused: PomodoroSession = { ...runningFocus(), status: "paused", endAt: null, pausedAt: NOW, remainingSeconds: 600 };

  it("saves the action with the next revision", async () => {
    const storage = storageWith(runningFocus({ revision: 7 }));
    const committed = await persistSession({ next: { ...paused, revision: 3 }, storage, coordinate: direct });
    expect(committed.revision).toBe(8);
    expect(readStoredSession(storage)).toMatchObject({ status: "paused", revision: 8, taskId: "task-1" });
  });

  it("applies the action when coordination fails", async () => {
    const storage = storageWith(runningFocus());
    const warn = vi.fn();
    const committed = await persistSession({
      next: paused,
      storage,
      coordinate: async () => {
        throw new Error("Another Planorama tab currently owns the Pomodoro session.");
      },
      warn,
    });
    expect(committed.status).toBe("paused");
    expect(readStoredSession(storage)?.status).toBe("paused");
    expect(warn).toHaveBeenCalled();
  });

  it("returns the action for this tab when storage is full", async () => {
    const storage = storageWith(runningFocus());
    storage.failWrites = true;
    const warn = vi.fn();
    const committed = await persistSession({ next: paused, storage, coordinate: direct, warn });
    expect(committed.status).toBe("paused");
    expect(warn).toHaveBeenCalledOnce();
  });

  it("applies the action when the fallback lease is stuck in another tab", async () => {
    const storage = storageWith(runningFocus());
    storage.setItem("planorama.pomodoro.lease", JSON.stringify({ owner: "other", expiresAt: Date.now() + 60_000 }));
    const committed = await persistSession({
      next: paused,
      storage,
      coordinate: (operation) => withPomodoroCoordination(operation, { locks: null, storage, waitMs: 20, pollMs: 5, warn: () => undefined }),
    });
    expect(committed.status).toBe("paused");
    expect(readStoredSession(storage)?.status).toBe("paused");
  });
});

describe("Storage that can be read but not written", () => {
  const settings: PomodoroSettings = { ...DEFAULT_POMODORO_SETTINGS, notificationsEnabled: true, soundEnabled: true };
  const earlier: PomodoroHistoryEntry[] = [
    { id: "old-1", mode: "focus", completedAt: 1, durationMinutes: 25 },
    { id: "old-2", mode: "focus", completedAt: 2, durationMinutes: 25 },
  ];
  /** What storage still holds after earlier writes failed: older than the session this tab is running. */
  const staleStored = () => runningFocus({ id: "previous", status: "idle", endAt: null, revision: 3 });
  const inTabSession = (overrides: Partial<PomodoroSession> = {}) => runningFocus({ id: "focus-1", revision: 4, ...overrides });

  function staleStorage() {
    const storage = storageWith(staleStored(), earlier);
    storage.failWrites = true;
    return storage;
  }

  it("still completes the focus session and moves to the break instead of adopting the stale stored session", async () => {
    const result = await runCompletion({ observed: inTabSession(), settings, memoryHistory: earlier, now: NOW, storage: staleStorage(), coordinate: direct, warn: () => undefined });
    expect(result).toMatchObject({ won: true, persisted: false });
    expect(result.session).toMatchObject({ mode: "shortBreak", status: "idle", taskId: "task-1", revision: 5, cycleFocusCount: 1 });
    expect(result.session.id).not.toBe("previous");
  });

  it("keeps the completed session, its task and all earlier history in memory", async () => {
    const result = await runCompletion({ observed: inTabSession(), settings, memoryHistory: earlier, now: NOW, storage: staleStorage(), coordinate: direct, warn: () => undefined });
    expect(result.history.map((entry) => entry.id)).toEqual(["old-1", "old-2", "focus-1"]);
    expect(result.history[2]).toMatchObject({ taskId: "task-1", mode: "focus" });
  });

  it("follows the long-break threshold while storage is unwritable", async () => {
    const result = await runCompletion({ observed: inTabSession({ cycleFocusCount: 3 }), settings, memoryHistory: [], now: NOW, storage: staleStorage(), coordinate: direct, warn: () => undefined });
    expect(result.session).toMatchObject({ mode: "longBreak", cycleFocusCount: 0 });
  });

  it("does not overwrite or delete what storage already holds", async () => {
    const storage = staleStorage();
    await runCompletion({ observed: inTabSession(), settings, memoryHistory: earlier, now: NOW, storage, coordinate: direct, warn: () => undefined });
    expect(readStoredHistory(storage).map((entry) => entry.id)).toEqual(["old-1", "old-2"]);
    expect(readStoredSession(storage)?.id).toBe("previous");
  });

  it("warns that the completed session could not be saved", async () => {
    const warn = vi.fn();
    await runCompletion({ observed: inTabSession(), settings, memoryHistory: [], now: NOW, storage: staleStorage(), coordinate: direct, warn });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("could not be saved"));
  });

  it("still alerts once even though nothing could be saved", async () => {
    const notify = vi.fn();
    const playSound = vi.fn();
    await runCompletion({ observed: inTabSession({ id: "alert-1" }), settings, memoryHistory: [], now: NOW, storage: staleStorage(), coordinate: direct, warn: () => undefined, alerts: { notify, playSound } });
    expect(notify).toHaveBeenCalledOnce();
    expect(playSound).toHaveBeenCalledOnce();
  });

  it("is idempotent: retrying the same completion adds one history entry and alerts once", async () => {
    const storage = staleStorage();
    const notify = vi.fn();
    const playSound = vi.fn();
    const attempt = (memoryHistory: PomodoroHistoryEntry[]) =>
      runCompletion({ observed: inTabSession({ id: "retry-1" }), settings, memoryHistory, now: NOW, storage, coordinate: direct, warn: () => undefined, alerts: { notify, playSound } });
    const first = await attempt(earlier);
    const second = await attempt(first.history);
    expect(second.history.filter((entry) => entry.id === "retry-1")).toHaveLength(1);
    expect(second.history).toHaveLength(3);
    expect(notify).toHaveBeenCalledOnce();
    expect(playSound).toHaveBeenCalledOnce();
  });

  it("a stored session newer than this tab's is still another tab's win, even when writes fail", async () => {
    const storage = storageWith(runningFocus({ id: "other-tab", status: "idle", endAt: null, revision: 9 }), earlier);
    storage.failWrites = true;
    const result = await commitCompletion({ observed: inTabSession(), settings, memoryHistory: earlier, now: NOW, storage, coordinate: direct });
    expect(result).toMatchObject({ won: false, shouldAlert: false });
    expect(result.session.id).toBe("other-tab");
  });

  it("treats the same revision with a different session id as another tab's win", async () => {
    const storage = storageWith(runningFocus({ id: "other-tab", revision: 4 }), earlier);
    const result = await commitCompletion({ observed: inTabSession(), settings, memoryHistory: earlier, now: NOW, storage, coordinate: direct });
    expect(result.won).toBe(false);
  });

  it("partial write: the next session saves but history does not, and both stay available", async () => {
    const storage = storageWith(inTabSession(), earlier);
    storage.failKeys.add(POMODORO_HISTORY_KEY);
    const result = await runCompletion({ observed: inTabSession(), settings, memoryHistory: earlier, now: NOW, storage, coordinate: direct, warn: () => undefined });
    expect(result).toMatchObject({ won: true, persisted: false });
    expect(readStoredSession(storage)?.mode).toBe("shortBreak");
    expect(readStoredHistory(storage).map((entry) => entry.id)).toEqual(["old-1", "old-2"]);
    expect(result.history.map((entry) => entry.id)).toEqual(["old-1", "old-2", "focus-1"]);
  });

  it("partial write: the history saves but the next session does not, and the tab still moves on", async () => {
    const storage = storageWith(staleStored(), earlier);
    storage.failKeys.add(POMODORO_STATE_KEY);
    const result = await runCompletion({ observed: inTabSession(), settings, memoryHistory: earlier, now: NOW, storage, coordinate: direct, warn: () => undefined });
    expect(result).toMatchObject({ won: true, persisted: false });
    expect(result.session.mode).toBe("shortBreak");
    expect(readStoredHistory(storage).map((entry) => entry.id)).toEqual(["old-1", "old-2", "focus-1"]);
  });

  it("recovery: unsaved history is written once storage works, keeping stored entries first", async () => {
    const storage = staleStorage();
    const failed = await runCompletion({ observed: inTabSession(), settings, memoryHistory: earlier, now: NOW, storage, coordinate: direct, warn: () => undefined });
    storage.failWrites = false;
    const flushed = flushUnsavedHistory(storage, failed.history);
    expect(flushed.saved).toBe(true);
    expect(readStoredHistory(storage).map((entry) => entry.id)).toEqual(["old-1", "old-2", "focus-1"]);
    expect(flushUnsavedHistory(storage, flushed.history)).toMatchObject({ saved: true });
  });

  it("recovery: a flush that still cannot write reports it and removes nothing", () => {
    const storage = storageWith(staleStored(), earlier);
    storage.failWrites = true;
    const result = flushUnsavedHistory(storage, [...earlier, { id: "kept", mode: "focus", completedAt: 3, durationMinutes: 25 }]);
    expect(result.saved).toBe(false);
    expect(result.history).toHaveLength(3);
    expect(readStoredHistory(storage)).toHaveLength(2);
  });

  it("recovery: the next user action saves normally and replaces the stale stored session", async () => {
    const storage = staleStorage();
    const failed = await persistSessionDetailed({ next: inTabSession({ status: "paused", endAt: null }), storage, coordinate: direct, warn: () => undefined });
    expect(failed.persisted).toBe(false);
    expect(failed.session.revision).toBe(5);
    storage.failWrites = false;
    const saved = await persistSessionDetailed({ next: failed.session, storage, coordinate: direct });
    expect(saved.persisted).toBe(true);
    expect(readStoredSession(storage)).toMatchObject({ id: "focus-1", status: "paused", revision: 6 });
  });

  it("a user action is never dropped when its write fails", async () => {
    const warn = vi.fn();
    const result = await persistSessionDetailed({ next: inTabSession(), storage: staleStorage(), coordinate: direct, warn });
    expect(result.session).toMatchObject({ id: "focus-1", taskId: "task-1" });
    expect(result.persisted).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("persistSession still resolves with the session alone", async () => {
    const session = await persistSession({ next: inTabSession(), storage: new MemoryStorage(), coordinate: direct });
    expect(session.revision).toBe(5);
  });

  it("with Web Locks, two tabs on unwritable storage still alert once and never lose the entry", async () => {
    const storage = staleStorage();
    const locks = createSerialLocks();
    const notify = vi.fn();
    const coordinate: Coordinate = (operation) => withPomodoroCoordination(operation, { locks });
    const tab = () => runCompletion({ observed: inTabSession({ id: "shared-1" }), settings, memoryHistory: earlier, now: NOW, storage, coordinate, warn: () => undefined, alerts: { notify, playSound: () => true } });
    const [first, second] = await Promise.all([tab(), tab()]);
    for (const result of [first, second]) {
      expect(result.history.filter((entry) => entry.id === "shared-1")).toHaveLength(1);
    }
    expect(notify).toHaveBeenCalledOnce();
  });
});

describe("Stale actions and unsaved history across tabs (review M1, M2)", () => {
  const entry = (id: string, completedAt = 1): PomodoroHistoryEntry => ({ id, mode: "focus", completedAt, durationMinutes: 25 });
  const expiredPause = (observed: PomodoroSession): PomodoroSession => ({ ...observed, status: "paused", endAt: null, pausedAt: NOW, remainingSeconds: 0 });

  it("M2: a pause built from an expired session cannot overwrite the completion that already committed", async () => {
    const observed = runningFocus();
    const storage = storageWith(observed);
    const done = await commitCompletion({ observed, settings: DEFAULT_POMODORO_SETTINGS, memoryHistory: [], now: NOW, storage, coordinate: direct, newId: ids() });
    const late = await persistSessionDetailed({ next: expiredPause(observed), base: observed, storage, coordinate: direct });
    expect(late.stale).toBe(true);
    expect(late.persisted).toBe(true);
    expect(late.session).toMatchObject({ mode: "shortBreak", status: "idle", revision: done.session.revision });
    expect(readStoredSession(storage)).toMatchObject({ mode: "shortBreak", status: "idle", revision: done.session.revision, taskId: "task-1" });
    expect(readStoredHistory(storage).map((item) => item.id)).toEqual(["focus-1"]);
  });

  it("M2: reset, skip and task changes built from the old session are rejected the same way", async () => {
    const observed = runningFocus();
    const storage = storageWith(observed);
    await commitCompletion({ observed, settings: DEFAULT_POMODORO_SETTINGS, memoryHistory: [], now: NOW, storage, coordinate: direct, newId: ids() });
    const before = storage.getItem(POMODORO_STATE_KEY);
    for (const next of [{ ...observed, status: "idle" as const, endAt: null, remainingSeconds: 1500 }, { ...observed, taskId: "other-task" }]) {
      expect((await persistSessionDetailed({ next, base: observed, storage, coordinate: direct })).stale).toBe(true);
    }
    expect(storage.getItem(POMODORO_STATE_KEY)).toBe(before);
  });

  it("M2: a session another tab replaced (same revision, different id) is also stale", async () => {
    const observed = runningFocus();
    const storage = storageWith(runningFocus({ id: "other-tab-session" }));
    const result = await persistSessionDetailed({ next: expiredPause(observed), base: observed, storage, coordinate: direct });
    expect(result.stale).toBe(true);
    expect(readStoredSession(storage)).toMatchObject({ id: "other-tab-session", status: "running" });
  });

  it("M2: an action on the session storage still holds is applied normally", async () => {
    const observed = runningFocus({ endAt: NOW + 60_000 });
    const storage = storageWith(observed);
    const result = await persistSessionDetailed({ next: { ...observed, status: "paused", endAt: null, pausedAt: NOW, remainingSeconds: 60 }, base: observed, storage, coordinate: direct });
    expect(result.stale).toBeUndefined();
    expect(readStoredSession(storage)).toMatchObject({ id: "focus-1", status: "paused", remainingSeconds: 60, revision: 4 });
  });

  it("M2: an in-tab session newer than a stale stored one (earlier failed write) is not treated as stale", async () => {
    const storage = storageWith(runningFocus({ revision: 3 }));
    const inTab = runningFocus({ revision: 5, endAt: NOW + 60_000 });
    const result = await persistSessionDetailed({ next: { ...inTab, status: "paused", endAt: null, remainingSeconds: 60 }, base: inTab, storage, coordinate: direct });
    expect(result.stale).toBeUndefined();
    expect(readStoredSession(storage)).toMatchObject({ status: "paused", revision: 6 });
  });

  it("M1: another tab's history update keeps an entry this tab could not save", () => {
    const held = entry("held");
    const fromOtherTab = [entry("old-1"), entry("other-tab")];
    const adopted = adoptStoredHistory(fromOtherTab, [entry("old-1"), held], true);
    expect(adopted.map((item) => item.id)).toEqual(["old-1", "other-tab", "held"]);
  });

  it("M1: entries are not duplicated when the other tab already saved the same one", () => {
    const adopted = adoptStoredHistory([entry("old-1"), entry("held")], [entry("old-1"), entry("held")], true);
    expect(adopted.map((item) => item.id)).toEqual(["old-1", "held"]);
  });

  it("M1: with nothing unsaved, the stored history is used as is", () => {
    expect(adoptStoredHistory([entry("a")], [entry("gone")], false).map((item) => item.id)).toEqual(["a"]);
  });

  it("M1: the held entry is still reported unsaved until it is written, then saved without loss", () => {
    const held = entry("held");
    const storage = storageWith(runningFocus(), [entry("old-1"), entry("other-tab")]);
    const adopted = adoptStoredHistory(readStoredHistory(storage), [entry("old-1"), held], true);
    storage.failWrites = true;
    expect(flushUnsavedHistory(storage, adopted).saved).toBe(false);
    expect(readStoredHistory(storage).map((item) => item.id)).toEqual(["old-1", "other-tab"]);
    storage.failWrites = false;
    expect(flushUnsavedHistory(storage, adopted).saved).toBe(true);
    expect(readStoredHistory(storage).map((item) => item.id)).toEqual(["old-1", "other-tab", "held"]);
  });
});

describe("A coordinator that fails after the operation ran (hardening L3)", () => {
  /** Runs the operation, then reports a lock error, like a lock release that fails. */
  const failsAfterRunning: Coordinate = async (operation) => {
    await operation();
    throw new Error("lock release failed");
  };
  const failsBeforeRunning: Coordinate = async () => {
    throw new Error("lock request denied");
  };

  it("applies a timer action once, not twice", async () => {
    const observed = runningFocus({ endAt: NOW + 60_000 });
    const storage = storageWith(observed);
    const warn = vi.fn();
    const result = await persistSessionDetailed({ next: { ...observed, status: "paused", endAt: null, remainingSeconds: 60 }, base: observed, storage, coordinate: failsAfterRunning, warn });
    expect(result).toMatchObject({ persisted: true, session: { status: "paused", revision: 4 } });
    expect(readStoredSession(storage)).toMatchObject({ status: "paused", revision: 4 });
    expect(warn).not.toHaveBeenCalled();
  });

  it("still applies a timer action in this tab when the coordinator fails before running", async () => {
    const observed = runningFocus({ endAt: NOW + 60_000 });
    const storage = storageWith(observed);
    const warn = vi.fn();
    const result = await persistSessionDetailed({ next: { ...observed, status: "paused", endAt: null, remainingSeconds: 60 }, base: observed, storage, coordinate: failsBeforeRunning, warn });
    expect(result).toMatchObject({ persisted: true, session: { status: "paused", revision: 4 } });
    expect(warn).toHaveBeenCalledOnce();
  });

  it("keeps a committed completion instead of redoing it in this tab only", async () => {
    const observed = runningFocus();
    const storage = storageWith(observed);
    const notify = vi.fn();
    const warn = vi.fn();
    const result = await runCompletion({ observed, settings: DEFAULT_POMODORO_SETTINGS, memoryHistory: [], now: NOW, storage, coordinate: failsAfterRunning, warn, newId: ids(), alerts: { notify, playSound: () => true } });
    expect(result).toMatchObject({ won: true, persisted: true });
    expect(warn).not.toHaveBeenCalled();
    expect(readStoredHistory(storage).map((item) => item.id)).toEqual(["focus-1"]);
    expect(readStoredSession(storage)).toMatchObject({ mode: "shortBreak", revision: 4 });
    expect(notify).not.toHaveBeenCalled();
  });

  it("still completes in this tab when the coordinator fails before running", async () => {
    const observed = runningFocus();
    const storage = storageWith(observed);
    const warn = vi.fn();
    const result = await runCompletion({ observed, settings: DEFAULT_POMODORO_SETTINGS, memoryHistory: [], now: NOW, storage, coordinate: failsBeforeRunning, warn, newId: ids() });
    expect(result).toMatchObject({ won: true, persisted: false });
    expect(result.history.map((item) => item.id)).toEqual(["focus-1"]);
    expect(warn).toHaveBeenCalled();
  });
});
