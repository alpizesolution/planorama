"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  DEFAULT_POMODORO_SETTINGS,
  type PomodoroHistoryEntry,
  type PomodoroMode,
  type PomodoroSession,
  type PomodoroSettings,
} from "@/lib/pomodoro/types";
import { parseStoredJson, withPomodoroCoordination } from "@/lib/pomodoro/coordination";
import { nextPomodoroMode } from "@/lib/pomodoro/logic";

const STATE_KEY = "planorama.pomodoro.state";
const HISTORY_KEY = "planorama.pomodoro.history";
const SETTINGS_KEY = "planorama.pomodoro.settings";

interface PomodoroContextValue {
  session: PomodoroSession;
  settings: PomodoroSettings;
  history: PomodoroHistoryEntry[];
  remainingSeconds: number;
  selectedTaskId?: string;
  start: (mode?: PomodoroMode) => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  skip: () => void;
  setTask: (taskId?: string) => void;
  updateSettings: (next: Partial<PomodoroSettings>) => void;
  setMode: (mode: PomodoroMode) => void;
  requestNotifications: () => Promise<boolean>;
}

const PomodoroContext = createContext<PomodoroContextValue | null>(null);

function durationFor(mode: PomodoroMode, settings: PomodoroSettings) {
  return (mode === "focus" ? settings.focusMinutes : mode === "shortBreak" ? settings.shortBreakMinutes : settings.longBreakMinutes) * 60;
}

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState(DEFAULT_POMODORO_SETTINGS);
  const [history, setHistory] = useState<PomodoroHistoryEntry[]>([]);
  const [session, setSession] = useState<PomodoroSession>({
    id: "",
    mode: "focus",
    status: "idle",
    durationSeconds: 1500,
    startedAt: null,
    endAt: null,
    pausedAt: null,
    remainingSeconds: 1500,
    revision: 0,
  });
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STATE_KEY);
      const savedSettings = localStorage.getItem(SETTINGS_KEY);
      const savedHistory = localStorage.getItem(HISTORY_KEY);
      if (saved) setSession({ ...session, ...parseStoredJson(saved, session) });
      if (savedSettings) setSettings({ ...DEFAULT_POMODORO_SETTINGS, ...parseStoredJson(savedSettings, {}) });
      if (savedHistory) setHistory(parseStoredJson(savedHistory, []));
    } catch { /* recover with defaults */ }
  }, []);

  const remainingSeconds = session.status === "running" && session.endAt
    ? Math.max(0, Math.ceil((session.endAt - now) / 1000))
    : session.remainingSeconds;

  const persist = useCallback((next: PomodoroSession) => {
    void withPomodoroCoordination(async () => {
      const current = parseStoredJson<PomodoroSession | null>(localStorage.getItem(STATE_KEY), null);
      const revision = Math.max(current?.revision ?? 0, next.revision ?? 0) + 1;
      const committed = { ...next, revision };
      setSession(committed);
      localStorage.setItem(STATE_KEY, JSON.stringify(committed));
    }).catch(() => undefined);
  }, []);

  const completeIfNeeded = useCallback((next: PomodoroSession) => {
    if (next.status !== "running" || !next.endAt || next.endAt > Date.now()) return next;
    const completed: PomodoroSession = { ...next, status: "idle", remainingSeconds: 0, endAt: null, revision: next.revision + 1 };
    let completedFocusCount = history.length;
    if (next.mode === "focus" && next.id) {
      const entry: PomodoroHistoryEntry = { id: next.id, mode: "focus", completedAt: Date.now(), durationMinutes: Math.round(next.durationSeconds / 60), taskId: next.taskId };
      setHistory((current) => {
        if (current.some((item) => item.id === entry.id)) return current;
        const updated = [...current, entry];
        localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
        completedFocusCount = updated.length;
        return updated;
      });
    }
    const notificationKey = "planorama.pomodoro.notified." + next.id;
    const alreadyNotified = localStorage.getItem(notificationKey) === "1";
    if (!alreadyNotified && settings.notificationsEnabled && typeof Notification !== "undefined" && Notification.permission === "granted") {
      new Notification("Pomodoro session complete", { body: next.mode === "focus" ? "Focus session complete." : "Break complete." });
      localStorage.setItem(notificationKey, "1");
    }
    if (settings.soundEnabled) {
      try {
        const context = new AudioContext();
        const oscillator = context.createOscillator();
        oscillator.connect(context.destination);
        oscillator.frequency.value = 660;
        oscillator.start();
        oscillator.stop(context.currentTime + 0.12);
      } catch { /* sound is optional */ }
    }
    const nextMode: PomodoroMode = nextPomodoroMode(completedFocusCount, settings.sessionsBeforeLongBreak, next.mode);
    const nextDuration = durationFor(nextMode, settings);
    const transition: PomodoroSession = {
      id: crypto.randomUUID(),
      mode: nextMode,
      status: settings.autoStartBreaks ? "running" : "idle",
      durationSeconds: nextDuration,
      startedAt: settings.autoStartBreaks ? Date.now() : null,
      endAt: settings.autoStartBreaks ? Date.now() + nextDuration * 1000 : null,
      pausedAt: null,
      remainingSeconds: nextDuration,
      taskId: next.taskId,
      revision: next.revision + 1,
    };
    void withPomodoroCoordination(async () => {
      const existing = parseStoredJson<PomodoroSession | null>(localStorage.getItem(STATE_KEY), null);
      if (!existing || existing.id !== next.id || existing.revision !== next.revision) return;
      localStorage.setItem(STATE_KEY, JSON.stringify(settings.autoStartBreaks ? transition : { ...completed, mode: nextMode, durationSeconds: nextDuration, remainingSeconds: nextDuration }));
      setSession(settings.autoStartBreaks ? transition : { ...completed, mode: nextMode, durationSeconds: nextDuration, remainingSeconds: nextDuration });
    });
    return settings.autoStartBreaks ? transition : { ...completed, mode: nextMode, durationSeconds: nextDuration, remainingSeconds: nextDuration };
  }, [history, settings]);

  useEffect(() => {
    if (session.status !== "running") return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
      const completed = completeIfNeeded(session);
      if (completed.id !== session.id || completed.status !== session.status) setSession(completed);
    }, 500);
    return () => window.clearInterval(timer);
  }, [session, completeIfNeeded]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === STATE_KEY && event.newValue) setSession(JSON.parse(event.newValue));
      if (event.key === HISTORY_KEY && event.newValue) setHistory(JSON.parse(event.newValue));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const start = useCallback((mode: PomodoroMode = "focus") => {
    const durationSeconds = durationFor(mode, settings);
    const startedAt = Date.now();
    persist({ id: crypto.randomUUID(), mode, status: "running", durationSeconds, startedAt, endAt: startedAt + durationSeconds * 1000, pausedAt: null, remainingSeconds: durationSeconds, revision: 0 });
  }, [persist, settings]);

  const pause = useCallback(() => {
    if (session.status !== "running") return;
    persist({ ...session, status: "paused", endAt: null, pausedAt: Date.now(), remainingSeconds });
  }, [persist, session, remainingSeconds]);

  const resume = useCallback(() => {
    if (session.status !== "paused") return;
    persist({ ...session, status: "running", pausedAt: null, endAt: Date.now() + remainingSeconds * 1000, startedAt: session.startedAt || Date.now() });
  }, [persist, session, remainingSeconds]);

  const reset = useCallback(() => persist({ ...session, status: "idle", endAt: null, pausedAt: null, remainingSeconds: session.durationSeconds }), [persist, session]);
  const skip = useCallback(() => persist({ ...session, status: "idle", endAt: null, pausedAt: null, remainingSeconds: session.durationSeconds }), [persist, session]);
  const setTask = useCallback((taskId?: string) => persist({ ...session, taskId }), [persist, session]);
  const updateSettings = useCallback((next: Partial<PomodoroSettings>) => {
    setSettings((current) => {
      const updated = { ...current, ...next };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
      return updated;
    });
  }, []);

  const setMode = useCallback((mode: PomodoroMode) => {
    if (session.status !== "idle") return;
    const durationSeconds = durationFor(mode, settings);
    persist({ ...session, mode, durationSeconds, remainingSeconds: durationSeconds, revision: session.revision });
  }, [persist, session, settings]);

  const requestNotifications = useCallback(async () => {
    if (typeof Notification === "undefined") return false;
    const permission = await Notification.requestPermission();
    if (permission !== "granted") updateSettings({ notificationsEnabled: false });
    return permission === "granted";
  }, [updateSettings]);

  const value = useMemo(() => ({ session, settings, history, remainingSeconds, selectedTaskId: session.taskId, start, pause, resume, reset, skip, setTask, updateSettings, setMode, requestNotifications }), [session, settings, history, remainingSeconds, start, pause, resume, reset, skip, setTask, updateSettings, setMode, requestNotifications]);
  return <PomodoroContext.Provider value={value}>{children}</PomodoroContext.Provider>;
}

export function usePomodoro() {
  const value = useContext(PomodoroContext);
  if (!value) throw new Error("usePomodoro must be used inside PomodoroProvider");
  return value;
}
