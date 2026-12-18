import type { PomodoroHistoryEntry, PomodoroSession, PomodoroSettings } from "./types";
import { advanceFocusCycle, pomodoroDurationSeconds } from "./logic";
import { mergeHistory, readStoredHistory, readStoredSession } from "./validation";
import {
  POMODORO_HISTORY_KEY,
  POMODORO_STATE_KEY,
  claimNotification,
  notificationKey,
  pruneNotificationKeys,
  writeStoredJson,
  type StorageLike,
} from "./storage";

export type Coordinate = <T>(operation: () => Promise<T>) => Promise<T>;

export function isCompletionDue(session: PomodoroSession, now: number): boolean {
  return session.status === "running" && session.endAt !== null && session.endAt <= now;
}

/**
 * True when what is stored was written after the session this tab is completing,
 * which means another tab already acted on it. A stored session with an older
 * revision is not that: it is what an earlier failed write left behind, so this
 * tab's own session is still the latest and must be completed.
 */
export function isStoredSessionNewer(stored: PomodoroSession, observed: PomodoroSession): boolean {
  return stored.revision > observed.revision || (stored.revision === observed.revision && stored.id !== observed.id);
}

export interface CompletionPlan {
  session: PomodoroSession;
  entry: PomodoroHistoryEntry | null;
}

/** Pure: what a running session becomes once its time is up. */
export function planCompletion(
  observed: PomodoroSession,
  settings: PomodoroSettings,
  now: number,
  newId: () => string = () => crypto.randomUUID()
): CompletionPlan {
  const completedAt = observed.endAt !== null && observed.endAt <= now ? observed.endAt : now;
  const entry: PomodoroHistoryEntry | null = observed.mode === "focus" && observed.id
    ? {
        id: observed.id,
        mode: "focus",
        completedAt,
        durationMinutes: Math.round(observed.durationSeconds / 60),
        ...(observed.taskId ? { taskId: observed.taskId } : {}),
      }
    : null;
  const cycle = advanceFocusCycle(observed.cycleFocusCount, settings.sessionsBeforeLongBreak, observed.mode);
  const durationSeconds = pomodoroDurationSeconds(cycle.nextMode, settings);
  const revision = observed.revision + 1;
  const session: PomodoroSession = settings.autoStartBreaks
    ? {
        id: newId(),
        mode: cycle.nextMode,
        status: "running",
        durationSeconds,
        startedAt: now,
        endAt: now + durationSeconds * 1000,
        pausedAt: null,
        remainingSeconds: durationSeconds,
        ...(observed.taskId ? { taskId: observed.taskId } : {}),
        revision,
        cycleFocusCount: cycle.cycleFocusCount,
      }
    : {
        ...observed,
        mode: cycle.nextMode,
        status: "idle",
        durationSeconds,
        endAt: null,
        pausedAt: null,
        remainingSeconds: durationSeconds,
        revision,
        cycleFocusCount: cycle.cycleFocusCount,
      };
  return { session, entry };
}

export interface CompletionResult {
  /** The session this tab should show next. */
  session: PomodoroSession;
  /** The history this tab should show next. */
  history: PomodoroHistoryEntry[];
  /** True when this tab performed the completion (and so may alert the user). */
  won: boolean;
  /** True when this tab should play sound and show the notification. */
  shouldAlert: boolean;
  /** False when the completion could not be written to storage and lives only in this tab. */
  persisted: boolean;
}

export interface CompletionInput {
  observed: PomodoroSession;
  settings: PomodoroSettings;
  memoryHistory: PomodoroHistoryEntry[];
  now: number;
  storage: StorageLike | null;
  coordinate: Coordinate;
  newId?: () => string;
}

/**
 * Commit a completion so that exactly one tab performs it. The winner writes the
 * next session and the history entry; any other tab adopts what is stored.
 */
export async function commitCompletion(input: CompletionInput): Promise<CompletionResult> {
  const { observed, settings, memoryHistory, now, storage, coordinate, newId } = input;
  const commit = async (): Promise<CompletionResult> => {
    const storedHistory = readStoredHistory(storage);
    const stored = readStoredSession(storage, settings);
    if (stored && isStoredSessionNewer(stored, observed)) {
      return {
        session: stored,
        history: mergeHistory(storedHistory, memoryHistory),
        won: false,
        shouldAlert: false,
        persisted: true,
      };
    }
    const plan = planCompletion(observed, settings, now, newId);
    let history = mergeHistory(storedHistory, memoryHistory);
    let historyChanged = history.length !== storedHistory.length;
    if (plan.entry && !history.some((entry) => entry.id === plan.entry?.id)) {
      history = [...history, plan.entry];
      historyChanged = true;
    }
    const sessionSaved = writeStoredJson(storage, POMODORO_STATE_KEY, plan.session);
    const historySaved = historyChanged ? writeStoredJson(storage, POMODORO_HISTORY_KEY, history) : true;
    const key = notificationKey(observed.id, observed.revision);
    const shouldAlert = claimNotification(storage, key);
    pruneNotificationKeys(storage, key);
    return {
      session: plan.session,
      history,
      won: true,
      shouldAlert,
      persisted: Boolean(storage) && sessionSaved && historySaved,
    };
  };
  const done: { result?: CompletionResult } = {};
  try {
    return await coordinate(async () => (done.result = await commit()));
  } catch (error) {
    // If the completion already ran under the lock, keep its result instead of redoing it in this tab only.
    if (done.result) return done.result;
    throw error;
  }
}

export interface CompletionAlerts {
  notify(completedMode: PomodoroSession["mode"]): unknown;
  playSound(): unknown;
}

/**
 * Complete a session, then alert. The completion never depends on alerts: a
 * failing notification or sound is caught after the next session is decided,
 * and a failing coordinator falls back to completing in this tab only.
 */
export async function runCompletion(
  input: CompletionInput & { alerts?: CompletionAlerts; warn?: (message: string, error?: unknown) => void }
): Promise<CompletionResult> {
  const warn = input.warn ?? ((message: string, error?: unknown) => console.warn(message, error));
  let result: CompletionResult;
  try {
    result = await commitCompletion(input);
  } catch (error) {
    warn("Planorama Pomodoro: could not coordinate the completion; completing in this tab only.", error);
    const plan = planCompletion(input.observed, input.settings, input.now, input.newId);
    const history = plan.entry && !input.memoryHistory.some((entry) => entry.id === plan.entry?.id)
      ? [...input.memoryHistory, plan.entry]
      : input.memoryHistory;
    result = { session: plan.session, history, won: true, shouldAlert: true, persisted: false };
  }
  if (!result.persisted) {
    warn("Planorama Pomodoro: the completed session could not be saved; it is kept in this tab.");
  }
  if (result.shouldAlert && input.alerts) {
    if (input.settings.notificationsEnabled) {
      try {
        input.alerts.notify(input.observed.mode);
      } catch (error) {
        warn("Planorama Pomodoro: completion notification failed.", error);
      }
    }
    if (input.settings.soundEnabled) {
      try {
        input.alerts.playSound();
      } catch (error) {
        warn("Planorama Pomodoro: completion sound failed.", error);
      }
    }
  }
  return result;
}

export interface PersistInput {
  next: PomodoroSession;
  storage: StorageLike | null;
  coordinate: Coordinate;
  warn?: (message: string, error?: unknown) => void;
  /**
   * The session this action was built from. When storage already holds a newer
   * one (a completion or another tab got there first), the action is stale: it
   * is not written, so it cannot undo what happened since.
   */
  base?: PomodoroSession;
}

export interface PersistResult {
  /** The session to show. Always present, so an action is never dropped. */
  session: PomodoroSession;
  /** False when the change lives only in this tab because storage rejected the write. */
  persisted: boolean;
  /** True when the action was not applied because storage held a newer session; `session` is that newer one. */
  stale?: boolean;
}

/**
 * Save a user action (start, pause, resume, reset, skip, task or mode change).
 * Always resolves with the session to show, so an action is never dropped: if
 * coordination or storage fails, the action still applies in this tab and
 * `persisted` is false so the caller can tell the user.
 */
export async function persistSessionDetailed(input: PersistInput): Promise<PersistResult> {
  const { next, storage, coordinate } = input;
  const warn = input.warn ?? ((message: string, error?: unknown) => console.warn(message, error));
  const apply = (): PersistResult => {
    const current = readStoredSession(storage);
    if (input.base && current && isStoredSessionNewer(current, input.base)) {
      return { session: current, persisted: true, stale: true };
    }
    const revision = Math.max(current?.revision ?? 0, next.revision ?? 0) + 1;
    const committed: PomodoroSession = { ...next, revision };
    const persisted = Boolean(storage) && writeStoredJson(storage, POMODORO_STATE_KEY, committed);
    if (storage && !persisted) {
      warn("Planorama Pomodoro: the timer change could not be saved; it is kept in this tab.");
    }
    return { session: committed, persisted };
  };
  const done: { result?: PersistResult } = {};
  try {
    return await coordinate(async () => (done.result = apply()));
  } catch (error) {
    // If the change already ran, a later coordinator error must not apply it a second time.
    if (done.result) return done.result;
    warn("Planorama Pomodoro: could not coordinate the timer change; applying it in this tab.", error);
    return apply();
  }
}

export async function persistSession(input: PersistInput): Promise<PomodoroSession> {
  return (await persistSessionDetailed(input)).session;
}

/**
 * History to show after another tab wrote to storage. Entries this tab still
 * holds only in memory are kept (stored entries first, duplicates by id removed)
 * so an update from another tab cannot silently drop them. With nothing unsaved,
 * what is stored is the truth.
 */
export function adoptStoredHistory(
  stored: PomodoroHistoryEntry[],
  memoryHistory: PomodoroHistoryEntry[],
  hasUnsaved: boolean
): PomodoroHistoryEntry[] {
  return hasUnsaved ? mergeHistory(stored, memoryHistory) : stored;
}

export interface HistoryFlushResult {
  history: PomodoroHistoryEntry[];
  /** True when every entry this tab holds is now in storage. */
  saved: boolean;
}

/**
 * Try again to save history that earlier failed writes left only in this tab.
 * Stored entries come first and are never removed; this tab's entries are added
 * after them. Writes nothing when storage already has everything.
 */
export function flushUnsavedHistory(storage: StorageLike | null, memoryHistory: PomodoroHistoryEntry[]): HistoryFlushResult {
  const storedHistory = readStoredHistory(storage);
  const history = mergeHistory(storedHistory, memoryHistory);
  if (history.length === storedHistory.length) return { history, saved: Boolean(storage) };
  return { history, saved: writeStoredJson(storage, POMODORO_HISTORY_KEY, history) };
}
