export type ClockFace = "bold" | "mono" | "soft";
export type ClockAccent = "pink" | "blue" | "lime" | "yellow" | "ink";
export type AlarmSound = "chime" | "beep" | "bell" | "pulse" | "custom";

export interface ClockPrefs {
  hour12: boolean;
  showSeconds: boolean;
  showDate: boolean;
  face: ClockFace;
  accent: ClockAccent;
  /** Dark stage for the big clock and fullscreen. */
  darkStage: boolean;
}

export const DEFAULT_CLOCK_PREFS: ClockPrefs = {
  hour12: true,
  showSeconds: true,
  showDate: true,
  face: "bold",
  accent: "pink",
  darkStage: false,
};

export interface WorldCity {
  id: string;
  name: string;
  country: string;
  tz: string;
}

export interface Alarm {
  id: string;
  label: string;
  /** 24h "HH:MM" in the device's local time zone. */
  time: string;
  /** Weekdays 0 (Sun) – 6 (Sat). Empty = one-time. */
  days: number[];
  enabled: boolean;
  sound: AlarmSound;
  snoozeMinutes: number;
  /** Epoch ms of the last occurrence that already rang. */
  lastFiredOccurrence?: number;
  /** Epoch ms until which a snoozed alarm is silent, then rings again. */
  snoozeUntil?: number;
  /** Occurrence (epoch ms) that was missed while no Planorama window was open; cleared by the user. */
  missedOccurrence?: number;
}

export type CountdownStatus = "idle" | "running" | "paused" | "done";

export interface CountdownTimer {
  id: string;
  name: string;
  durationMs: number;
  status: CountdownStatus;
  endAt: number | null;
  remainingMs: number;
  sound: AlarmSound;
  /** When the timer finished (epoch ms). Kept so a stale finish is shown as history, not rung. */
  finishedAt?: number;
}

export interface StopwatchState {
  status: "idle" | "running" | "paused";
  startedAt: number | null;
  elapsedMs: number;
  /** Cumulative elapsed time at each lap press. */
  laps: number[];
}

export const DEFAULT_STOPWATCH: StopwatchState = { status: "idle", startedAt: null, elapsedMs: 0, laps: [] };

export interface RingEvent {
  id: string;
  kind: "alarm" | "timer";
  title: string;
  detail: string;
  sound: AlarmSound;
  sourceId: string;
  snoozeMinutes?: number;
  /** Epoch ms the ring was created; persisted so it survives reloads. */
  createdAt: number;
}

export type AudioState = "running" | "blocked" | "unsupported";

export type TimeFocusTab = "overview" | "clock" | "world" | "alarms" | "stopwatch" | "timers" | "focus";
export const TIME_FOCUS_TABS: { id: TimeFocusTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "clock", label: "Clock" },
  { id: "world", label: "World Clock" },
  { id: "alarms", label: "Alarms" },
  { id: "stopwatch", label: "Stopwatch" },
  { id: "timers", label: "Timers" },
  { id: "focus", label: "Focus" },
];
