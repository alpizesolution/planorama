import {
  DEFAULT_POMODORO_SETTINGS,
  type PomodoroHistoryEntry,
  type PomodoroMode,
  type PomodoroSession,
  type PomodoroSettings,
  type PomodoroStatus,
} from "./types";
import { longBreakThreshold, pomodoroDurationSeconds } from "./logic";
import {
  POMODORO_HISTORY_KEY,
  POMODORO_SETTINGS_KEY,
  POMODORO_STATE_KEY,
  readStoredJson,
  type StorageLike,
} from "./storage";

const MODES: readonly PomodoroMode[] = ["focus", "shortBreak", "longBreak"];
const STATUSES: readonly PomodoroStatus[] = ["idle", "running", "paused"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function positiveNumber(value: unknown, fallback: number): number {
  return isFiniteNumber(value) && value > 0 ? value : fallback;
}

function booleanOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function optionalTimestamp(value: unknown): number | null {
  return isFiniteNumber(value) && value >= 0 ? value : null;
}

/** Keep valid settings as saved; replace only missing or invalid values with defaults. */
export function sanitizeSettings(value: unknown): PomodoroSettings {
  const raw = isRecord(value) ? value : {};
  const defaults = DEFAULT_POMODORO_SETTINGS;
  return {
    ...raw,
    focusMinutes: positiveNumber(raw.focusMinutes, defaults.focusMinutes),
    shortBreakMinutes: positiveNumber(raw.shortBreakMinutes, defaults.shortBreakMinutes),
    longBreakMinutes: positiveNumber(raw.longBreakMinutes, defaults.longBreakMinutes),
    autoStartBreaks: booleanOr(raw.autoStartBreaks, defaults.autoStartBreaks),
    soundEnabled: booleanOr(raw.soundEnabled, defaults.soundEnabled),
    notificationsEnabled: booleanOr(raw.notificationsEnabled, defaults.notificationsEnabled),
    sessionsBeforeLongBreak: isFiniteNumber(raw.sessionsBeforeLongBreak) && raw.sessionsBeforeLongBreak >= 1
      ? raw.sessionsBeforeLongBreak
      : defaults.sessionsBeforeLongBreak,
    dailyFocusGoalMinutes: positiveNumber(raw.dailyFocusGoalMinutes, defaults.dailyFocusGoalMinutes),
  };
}

/**
 * Turn a stored value into a usable session. Valid fields are kept, invalid ones
 * fall back to `fallback`. A running session without a valid end time, or a paused
 * one without time left, becomes idle so the timer can never get stuck.
 * Returns null when the value is not a session and there is no fallback.
 */
export function sanitizeSession(
  value: unknown,
  fallback: PomodoroSession | null,
  settings: PomodoroSettings = DEFAULT_POMODORO_SETTINGS
): PomodoroSession | null {
  if (!isRecord(value)) return fallback;
  const base = fallback ?? null;
  const mode = MODES.includes(value.mode as PomodoroMode) ? value.mode as PomodoroMode : base?.mode ?? "focus";
  let status = STATUSES.includes(value.status as PomodoroStatus) ? value.status as PomodoroStatus : base?.status ?? "idle";
  const durationSeconds = positiveNumber(value.durationSeconds, base?.durationSeconds ?? pomodoroDurationSeconds(mode, settings));
  let endAt = optionalTimestamp(value.endAt);
  const pausedAt = optionalTimestamp(value.pausedAt);
  const startedAt = optionalTimestamp(value.startedAt);
  let remainingSeconds = isFiniteNumber(value.remainingSeconds) && value.remainingSeconds >= 0
    ? Math.min(value.remainingSeconds, durationSeconds)
    : durationSeconds;
  if (status === "running" && endAt === null) {
    status = "idle";
    remainingSeconds = durationSeconds;
  }
  if (status === "paused" && remainingSeconds <= 0) {
    status = "idle";
    remainingSeconds = durationSeconds;
  }
  if (status !== "running") endAt = null;
  const cycle = value.cycleFocusCount;
  const session: PomodoroSession = {
    ...value,
    id: typeof value.id === "string" ? value.id : base?.id ?? "",
    mode,
    status,
    durationSeconds,
    startedAt,
    endAt,
    pausedAt: status === "paused" ? pausedAt : null,
    remainingSeconds,
    revision: isFiniteNumber(value.revision) && value.revision >= 0 ? Math.floor(value.revision) : base?.revision ?? 0,
  };
  if (typeof value.taskId === "string" && value.taskId) session.taskId = value.taskId;
  else delete session.taskId;
  if (isFiniteNumber(cycle) && cycle >= 0) session.cycleFocusCount = Math.floor(cycle);
  else delete session.cycleFocusCount;
  return session;
}

/** Read one history entry; null when it cannot be read. */
export function sanitizeHistoryEntry(value: unknown): PomodoroHistoryEntry | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || !value.id) return null;
  if (!isFiniteNumber(value.completedAt) || value.completedAt < 0) return null;
  if (!isFiniteNumber(value.durationMinutes) || value.durationMinutes < 0) return null;
  if (value.mode !== undefined && value.mode !== "focus") return null;
  const entry: PomodoroHistoryEntry = {
    ...value,
    id: value.id,
    mode: "focus",
    completedAt: value.completedAt,
    durationMinutes: value.durationMinutes,
  };
  if (typeof value.taskId === "string" && value.taskId) entry.taskId = value.taskId;
  else delete entry.taskId;
  return entry;
}

/**
 * Keep every readable history entry in its saved order. Entries that cannot be
 * read and repeated ids are left out. Nothing valid is trimmed.
 */
export function sanitizeHistory(value: unknown): PomodoroHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const entries: PomodoroHistoryEntry[] = [];
  for (const item of value) {
    const entry = sanitizeHistoryEntry(item);
    if (!entry || seen.has(entry.id)) continue;
    seen.add(entry.id);
    entries.push(entry);
  }
  return entries;
}

/** Combine two history lists by id, keeping the order of `primary` first. */
export function mergeHistory(primary: PomodoroHistoryEntry[], secondary: PomodoroHistoryEntry[]): PomodoroHistoryEntry[] {
  const seen = new Set(primary.map((entry) => entry.id));
  const merged = [...primary];
  for (const entry of secondary) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    merged.push(entry);
  }
  return merged;
}

export function readStoredSession(storage: StorageLike | null, settings?: PomodoroSettings): PomodoroSession | null {
  return sanitizeSession(readStoredJson(storage, POMODORO_STATE_KEY), null, settings);
}

export function readStoredHistory(storage: StorageLike | null): PomodoroHistoryEntry[] {
  return sanitizeHistory(readStoredJson(storage, POMODORO_HISTORY_KEY));
}

/**
 * Cycle count for a session saved before `cycleFocusCount` existed. The old
 * code chose a long break when the total number of completed focus sessions was
 * a multiple of the threshold, so the count within the current cycle is that
 * total modulo the threshold. Only focus history is ever stored.
 */
export function deriveLegacyCycleCount(history: PomodoroHistoryEntry[], sessionsBeforeLongBreak: number): number {
  return history.length % longBreakThreshold(sessionsBeforeLongBreak);
}

/**
 * Everything needed to restore the timer after a refresh. Bad values are
 * repaired in memory only; storage is not rewritten here. A stored session with
 * no valid `cycleFocusCount` is a legacy one and gets its count derived from
 * history; a valid count is never replaced.
 */
export function loadPomodoroState(storage: StorageLike | null, fallbackSession: PomodoroSession): {
  session: PomodoroSession;
  settings: PomodoroSettings;
  history: PomodoroHistoryEntry[];
} {
  const settings = sanitizeSettings(readStoredJson(storage, POMODORO_SETTINGS_KEY));
  const storedSession = readStoredJson(storage, POMODORO_STATE_KEY);
  const loaded = sanitizeSession(storedSession, fallbackSession, settings) ?? fallbackSession;
  const history = readStoredHistory(storage);
  const isLegacy = isRecord(storedSession) && loaded.cycleFocusCount === undefined;
  const session = isLegacy
    ? { ...loaded, cycleFocusCount: deriveLegacyCycleCount(history, settings.sessionsBeforeLongBreak) }
    : loaded;
  return { session, settings, history };
}
