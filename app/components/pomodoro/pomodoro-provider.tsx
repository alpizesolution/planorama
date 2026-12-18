"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_POMODORO_SETTINGS,
  type PomodoroHistoryEntry,
  type PomodoroMode,
  type PomodoroSession,
  type PomodoroSettings,
} from "@/lib/pomodoro/types";
import { withPomodoroCoordination } from "@/lib/pomodoro/coordination";
import { pomodoroDurationSeconds } from "@/lib/pomodoro/logic";
import { createCompletionSound, notifyCompletion } from "@/lib/pomodoro/alerts";
import { adoptStoredHistory, flushUnsavedHistory, isCompletionDue, persistSessionDetailed, runCompletion } from "@/lib/pomodoro/completion";
import {
  POMODORO_HISTORY_KEY,
  POMODORO_SETTINGS_KEY,
  POMODORO_STATE_KEY,
  getBrowserStorage,
  notificationKey,
  pruneNotificationKeys,
  writeStoredJson,
} from "@/lib/pomodoro/storage";
import { loadPomodoroState, sanitizeHistory, sanitizeSession, sanitizeSettings } from "@/lib/pomodoro/validation";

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

const INITIAL_SESSION: PomodoroSession = {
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

export function PomodoroProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState(DEFAULT_POMODORO_SETTINGS);
  const [history, setHistory] = useState<PomodoroHistoryEntry[]>([]);
  const [session, setSession] = useState<PomodoroSession>(INITIAL_SESSION);
  const [now, setNow] = useState(Date.now());
  const settingsRef = useRef(settings);
  const completingRef = useRef<string | null>(null);
  const historyRef = useRef(history);
  // True while this tab holds progress that storage rejected. Kept apart from the visible warning so dismissing it does not stop recovery.
  const unsavedRef = useRef(false);
  const [saveWarning, setSaveWarning] = useState(false);
  const soundRef = useRef(createCompletionSound());

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    const storage = getBrowserStorage();
    const loaded = loadPomodoroState(storage, INITIAL_SESSION);
    settingsRef.current = loaded.settings;
    setSettings(loaded.settings);
    setHistory(loaded.history);
    setSession(loaded.session);
    pruneNotificationKeys(storage, loaded.session.id ? notificationKey(loaded.session.id, loaded.session.revision) : null);
    const sound = soundRef.current;
    return () => sound.dispose();
  }, []);

  const remainingSeconds = session.status === "running" && session.endAt
    ? Math.max(0, Math.ceil((session.endAt - now) / 1000))
    : session.remainingSeconds;

  const markUnsaved = useCallback(() => {
    unsavedRef.current = true;
    setSaveWarning(true);
  }, []);

  const markSaved = useCallback(() => {
    unsavedRef.current = false;
    setSaveWarning(false);
  }, []);

  // `base` is the session the action was built from; a newer stored session makes the action stale and it is not applied.
  const persist = useCallback((next: PomodoroSession, base?: PomodoroSession) => {
    const storage = getBrowserStorage();
    void persistSessionDetailed({ next, base, storage, coordinate: withPomodoroCoordination }).then(({ session: saved, persisted }) => {
      // A slower, older result must not replace a newer session this tab already shows.
      setSession((current) => (saved.revision >= current.revision ? saved : current));
      if (!persisted) {
        markUnsaved();
        return;
      }
      if (unsavedRef.current) {
        // Storage works again: save completed sessions this tab was still holding.
        const flushed = flushUnsavedHistory(storage, historyRef.current);
        if (flushed.saved) {
          historyRef.current = flushed.history;
          setHistory(flushed.history);
          markSaved();
        } else {
          markUnsaved();
        }
      }
    });
  }, [markSaved, markUnsaved]);

  // Resolves with the session to show next, or null when this exact completion is already in flight.
  const completeSession = useCallback(async (observed: PomodoroSession): Promise<PomodoroSession | null> => {
    const key = `${observed.id}:${observed.revision}`;
    if (completingRef.current === key) return null;
    completingRef.current = key;
    const result = await runCompletion({
      observed,
      settings,
      memoryHistory: historyRef.current,
      now: Date.now(),
      storage: getBrowserStorage(),
      coordinate: withPomodoroCoordination,
      alerts: {
        notify: (mode) => notifyCompletion(mode),
        playSound: () => soundRef.current.play(),
      },
    });
    historyRef.current = result.history;
    setHistory(result.history);
    setSession(result.session);
    if (!result.persisted) markUnsaved();
    else if (result.won && unsavedRef.current) markSaved();
    return result.session;
  }, [settings, markSaved, markUnsaved]);

  useEffect(() => {
    if (session.status !== "running") return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (isCompletionDue(session, current)) void completeSession(session);
    };
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [session, completeSession]);

  useEffect(() => {
    const sync = (event: StorageEvent) => {
      try {
        if (event.key === POMODORO_STATE_KEY && event.newValue) {
          const next = sanitizeSession(JSON.parse(event.newValue), null, settingsRef.current);
          if (next) setSession(next);
        }
        if (event.key === POMODORO_HISTORY_KEY && event.newValue) {
          // Entries this tab could not save stay in memory; the warning stays up until they are written.
          const adopted = adoptStoredHistory(sanitizeHistory(JSON.parse(event.newValue)), historyRef.current, unsavedRef.current);
          historyRef.current = adopted;
          setHistory(adopted);
        }
      } catch (error) {
        console.warn("Planorama Pomodoro: ignored an unreadable update from another tab.", error);
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  const primeSound = useCallback(() => {
    if (settingsRef.current.soundEnabled) soundRef.current.prime();
  }, []);

  const start = useCallback((mode: PomodoroMode = "focus") => {
    primeSound();
    const durationSeconds = pomodoroDurationSeconds(mode, settings);
    const startedAt = Date.now();
    persist({
      id: crypto.randomUUID(),
      mode,
      status: "running",
      durationSeconds,
      startedAt,
      endAt: startedAt + durationSeconds * 1000,
      pausedAt: null,
      remainingSeconds: durationSeconds,
      ...(session.taskId ? { taskId: session.taskId } : {}),
      cycleFocusCount: session.cycleFocusCount ?? 0,
      revision: session.revision,
    });
  }, [persist, primeSound, session, settings]);

  // Apply a user action to the current session. If its time is already up, finish it first so the
  // action cannot pause, reset or skip a session that should have completed. Only a task change is
  // still applied afterwards, to whatever session follows.
  const act = useCallback((build: (current: PomodoroSession) => PomodoroSession, applyAfterCompletion = false) => {
    if (isCompletionDue(session, Date.now())) {
      void completeSession(session).then((completed) => {
        if (completed && applyAfterCompletion) persist(build(completed), completed);
      });
      return;
    }
    persist(build(session), session);
  }, [completeSession, persist, session]);

  const pause = useCallback(() => {
    if (session.status !== "running") return;
    act((current) => ({ ...current, status: "paused", endAt: null, pausedAt: Date.now(), remainingSeconds }));
  }, [act, session.status, remainingSeconds]);

  const resume = useCallback(() => {
    if (session.status !== "paused") return;
    primeSound();
    act((current) => ({ ...current, status: "running", pausedAt: null, endAt: Date.now() + remainingSeconds * 1000, startedAt: current.startedAt || Date.now() }));
  }, [act, primeSound, session.status, remainingSeconds]);

  const reset = useCallback(() => act((current) => ({ ...current, status: "idle", endAt: null, pausedAt: null, remainingSeconds: current.durationSeconds })), [act]);
  const skip = useCallback(() => act((current) => ({ ...current, status: "idle", endAt: null, pausedAt: null, remainingSeconds: current.durationSeconds })), [act]);
  const setTask = useCallback((taskId?: string) => act((current) => ({ ...current, taskId }), true), [act]);
  const updateSettings = useCallback((next: Partial<PomodoroSettings>) => {
    const updated = sanitizeSettings({ ...settingsRef.current, ...next });
    settingsRef.current = updated;
    setSettings(updated);
    if (next.soundEnabled === true) soundRef.current.prime();
    if (!writeStoredJson(getBrowserStorage(), POMODORO_SETTINGS_KEY, updated)) {
      console.warn("Planorama Pomodoro: settings could not be saved; they are kept in this tab.");
    }
  }, []);

  const setMode = useCallback((mode: PomodoroMode) => {
    if (session.status !== "idle") return;
    const durationSeconds = pomodoroDurationSeconds(mode, settings);
    persist({ ...session, mode, durationSeconds, remainingSeconds: durationSeconds, revision: session.revision });
  }, [persist, session, settings]);

  const requestNotifications = useCallback(async () => {
    if (typeof Notification === "undefined") return false;
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") updateSettings({ notificationsEnabled: false });
      return permission === "granted";
    } catch (error) {
      console.warn("Planorama Pomodoro: notification permission request failed.", error);
      return false;
    }
  }, [updateSettings]);

  const value = useMemo(() => ({ session, settings, history, remainingSeconds, selectedTaskId: session.taskId, start, pause, resume, reset, skip, setTask, updateSettings, setMode, requestNotifications }), [session, settings, history, remainingSeconds, start, pause, resume, reset, skip, setTask, updateSettings, setMode, requestNotifications]);
  return <PomodoroContext.Provider value={value}>
    {children}
    {saveWarning && <div className="pomodoro-save-warning" role="status" aria-live="polite">
      <span>Pomodoro progress couldn&apos;t be saved. Completed sessions stay in this tab but may be lost if you refresh or close it.</span>
      <button type="button" onClick={() => setSaveWarning(false)}>Dismiss</button>
    </div>}
  </PomodoroContext.Provider>;
}

export function usePomodoro() {
  const value = useContext(PomodoroContext);
  if (!value) throw new Error("usePomodoro must be used inside PomodoroProvider");
  return value;
}
