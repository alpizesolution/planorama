import type { PomodoroHistoryEntry, PomodoroMode, PomodoroSettings } from "./types";

export function nextPomodoroMode(
  completedFocusSessions: number,
  sessionsBeforeLongBreak: number,
  currentMode: PomodoroMode
): PomodoroMode {
  if (currentMode !== "focus") return "focus";
  return completedFocusSessions % Math.max(1, sessionsBeforeLongBreak) === 0
    ? "longBreak"
    : "shortBreak";
}

export function longBreakThreshold(sessionsBeforeLongBreak: number): number {
  return Number.isFinite(sessionsBeforeLongBreak) && sessionsBeforeLongBreak >= 1
    ? Math.floor(sessionsBeforeLongBreak)
    : 1;
}

/**
 * Decide the mode that follows a completed session and the new cycle count.
 * A long break follows the Nth completed focus session of the current cycle,
 * and the cycle starts again from 0 when that long break is assigned.
 * Completed breaks leave the count unchanged.
 */
export function advanceFocusCycle(
  cycleFocusCount: number | undefined,
  sessionsBeforeLongBreak: number,
  completedMode: PomodoroMode
): { nextMode: PomodoroMode; cycleFocusCount: number } {
  const current = Number.isFinite(cycleFocusCount) && (cycleFocusCount as number) > 0
    ? Math.floor(cycleFocusCount as number)
    : 0;
  if (completedMode !== "focus") return { nextMode: "focus", cycleFocusCount: current };
  const updated = current + 1;
  if (updated >= longBreakThreshold(sessionsBeforeLongBreak)) {
    return { nextMode: "longBreak", cycleFocusCount: 0 };
  }
  return { nextMode: "shortBreak", cycleFocusCount: updated };
}

export function pomodoroDurationSeconds(mode: PomodoroMode, settings: PomodoroSettings): number {
  const minutes = mode === "focus"
    ? settings.focusMinutes
    : mode === "shortBreak"
      ? settings.shortBreakMinutes
      : settings.longBreakMinutes;
  return Math.round(minutes * 60);
}

export function dailyFocusMinutes(history: PomodoroHistoryEntry[], date: string): number {
  return history
    .filter((entry) => new Date(entry.completedAt).toLocaleDateString("en-CA") === date)
    .reduce((total, entry) => total + entry.durationMinutes, 0);
}
