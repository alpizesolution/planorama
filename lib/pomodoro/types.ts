export type PomodoroMode = "focus" | "shortBreak" | "longBreak";
export type PomodoroStatus = "idle" | "running" | "paused";

export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  autoStartBreaks: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  sessionsBeforeLongBreak: number;
  dailyFocusGoalMinutes: number;
}

export interface PomodoroSession {
  id: string;
  mode: PomodoroMode;
  status: PomodoroStatus;
  durationSeconds: number;
  startedAt: number | null;
  endAt: number | null;
  pausedAt: number | null;
  remainingSeconds: number;
  taskId?: string;
  revision: number;
  /** Completed focus sessions in the current long-break cycle. Missing in data saved before this field existed; read as 0. */
  cycleFocusCount?: number;
}

export interface PomodoroHistoryEntry {
  id: string;
  mode: "focus";
  completedAt: number;
  durationMinutes: number;
  taskId?: string;
}

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  autoStartBreaks: false,
  soundEnabled: false,
  notificationsEnabled: false,
  sessionsBeforeLongBreak: 4,
  dailyFocusGoalMinutes: 100,
};
