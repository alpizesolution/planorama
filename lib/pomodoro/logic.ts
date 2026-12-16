import type { PomodoroHistoryEntry, PomodoroMode } from "./types";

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

export function dailyFocusMinutes(history: PomodoroHistoryEntry[], date: string): number {
  return history
    .filter((entry) => new Date(entry.completedAt).toLocaleDateString("en-CA") === date)
    .reduce((total, entry) => total + entry.durationMinutes, 0);
}
