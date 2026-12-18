"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_CLOCK_PREFS, DEFAULT_STOPWATCH,
  type Alarm, type AlarmSound, type AudioState, type ClockPrefs, type CountdownTimer, type RingEvent, type StopwatchState, type WorldCity,
} from "@/lib/time-focus/types";
import { CITY_CATALOG } from "@/lib/time-focus/cities";
import { TF_KEYS, makeId, readJson, writeJson } from "@/lib/time-focus/storage";
import { mutateStored, readStored, withStoreLock } from "@/lib/time-focus/store";
import { mergeRings, sanitizeAlarm, sanitizeAlarms, sanitizeCityIds, sanitizePrefs, sanitizeRings, sanitizeStopwatch, sanitizeTimers } from "@/lib/time-focus/sanitize";
import { processDue } from "@/lib/time-focus/engine";
import {
  AUTO_SILENCE_MS, formatAlarmTime, leaderScore, ringIsAudible, shouldHoldLease, stopwatchApply,
  type SoundLease, type StopwatchAction,
} from "@/lib/time-focus/logic";
import { getAudioState, onAudioStateChange, startAlarmLoop, unlockAudio } from "@/lib/time-focus/audio";
import { loadCustomSound, migrateLegacySound } from "@/lib/time-focus/sound-store";

interface TimeFocusContextValue {
  ready: boolean;
  prefs: ClockPrefs;
  updatePrefs: (next: Partial<ClockPrefs>) => void;
  cities: WorldCity[];
  addCity: (city: WorldCity) => void;
  removeCity: (id: string) => void;
  moveCity: (id: string, dir: -1 | 1) => void;
  alarms: Alarm[];
  saveAlarm: (alarm: Omit<Alarm, "id"> & { id?: string }) => void;
  deleteAlarm: (id: string) => void;
  toggleAlarm: (id: string) => void;
  /** Clears the "missed" record. One-time alarms stay off. */
  dismissMissed: (id: string) => void;
  /** Explicit user choice: re-arm a missed alarm for its next occurrence. */
  rescheduleMissed: (id: string) => void;
  timers: CountdownTimer[];
  addTimer: (name: string, durationMs: number, sound: AlarmSound) => void;
  startTimer: (id: string) => void;
  pauseTimer: (id: string) => void;
  resetTimer: (id: string) => void;
  deleteTimer: (id: string) => void;
  stopwatch: StopwatchState;
  swStart: () => void;
  swPause: () => void;
  swReset: () => void;
  swLap: () => void;
  rings: RingEvent[];
  dismissRing: (id: string) => void;
  snoozeRing: (id: string) => void;
  /** "running" is the only state in which an alarm would be audible in this window. */
  audioState: AudioState;
  enableSound: () => void;
  notificationPermission: NotificationPermission | "unsupported";
  requestNotificationPermission: () => Promise<void>;
}

const Ctx = createContext<TimeFocusContextValue | null>(null);

export function useTimeFocus() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTimeFocus must be used inside TimeFocusProvider");
  return v;
}

/** Re-renders the caller on an interval; keeps clocks cheap without a global tick. */
export function useNow(intervalMs = 250) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Like useNow, but returns null until mounted so server-rendered HTML and the first client render match (no hydration mismatch). */
export function useNowSafe(intervalMs = 1000): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

const sanAlarms = (r: unknown) => sanitizeAlarms(r);
const sanTimers = (r: unknown) => sanitizeTimers(r);
const sanRings = (r: unknown) => sanitizeRings(r);

function notifyRing(ring: RingEvent) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  try {
    // A unique tag per ring: two alerts with the same title never replace each other.
    new Notification(ring.title, { body: ring.kind === "alarm" ? `Alarm — ${ring.detail}` : ring.detail, tag: `planorama-tf-${ring.id}` });
  } catch { /* some browsers require a service worker for notifications */ }
}

export function TimeFocusProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [prefs, setPrefs] = useState<ClockPrefs>(DEFAULT_CLOCK_PREFS);
  const [cityIds, setCityIds] = useState<string[]>([]);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [timers, setTimers] = useState<CountdownTimer[]>([]);
  const [stopwatch, setStopwatch] = useState<StopwatchState>(DEFAULT_STOPWATCH);
  const [rings, setRings] = useState<RingEvent[]>([]);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [audioState, setAudioState] = useState<AudioState>("blocked");
  const [playKey, setPlayKey] = useState("");

  const winId = useRef("");
  if (!winId.current) winId.current = makeId();
  const alarmsRef = useRef<Alarm[]>([]);
  const timersRef = useRef<CountdownTimer[]>([]);
  const ringsRef = useRef<RingEvent[]>([]);
  const processing = useRef(false);

  const applyAlarms = useCallback((v: Alarm[]) => { alarmsRef.current = v; setAlarms(v); }, []);
  const applyTimers = useCallback((v: CountdownTimer[]) => { timersRef.current = v; setTimers(v); }, []);
  const applyRings = useCallback((v: RingEvent[]) => { ringsRef.current = v; setRings(v); }, []);

  /**
   * Every change is a read-modify-write on the LATEST stored data, queued under a cross-window lock.
   * Rapid actions are applied in order and never against a stale snapshot.
   */
  const commit = useCallback(<T,>(key: string, sanitize: (raw: unknown) => T, change: (cur: T) => T, apply: (v: T) => void) => {
    void withStoreLock(() => apply(mutateStored(key, sanitize, change))).catch(() => undefined);
  }, []);

  // Hydrate after mount (SSR-safe), clean corrupt records, migrate/remove legacy storage.
  useEffect(() => {
    let cancelled = false;
    setPrefs(readStored(TF_KEYS.prefs, sanitizePrefs));
    setCityIds(readStored(TF_KEYS.cities, sanitizeCityIds));
    setPermission(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
    setAudioState(getAudioState());
    try {
      for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith(TF_KEYS.legacyRangPrefix)) window.localStorage.removeItem(k);
      }
    } catch { /* storage unavailable */ }
    void migrateLegacySound(TF_KEYS.legacyCustomSound).then(() => loadCustomSound());
    void withStoreLock(() => {
      applyAlarms(mutateStored(TF_KEYS.alarms, sanAlarms, (c) => c));
      applyTimers(mutateStored(TF_KEYS.timers, sanTimers, (c) => c));
      applyRings(mutateStored(TF_KEYS.rings, sanRings, (c) => c));
      setStopwatch(mutateStored(TF_KEYS.stopwatch, sanitizeStopwatch, (c) => c));
    }).catch(() => undefined).finally(() => { if (!cancelled) setReady(true); });
    return () => { cancelled = true; };
  }, [applyAlarms, applyTimers, applyRings]);

  // Keep other tabs/windows in sync. Every incoming payload is sanitized, never trusted.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      let v: unknown = null;
      try { v = e.newValue ? JSON.parse(e.newValue) : null; } catch { return; }
      switch (e.key) {
        case TF_KEYS.prefs: setPrefs(sanitizePrefs(v)); break;
        case TF_KEYS.cities: setCityIds(sanitizeCityIds(v)); break;
        case TF_KEYS.alarms: applyAlarms(sanitizeAlarms(v)); break;
        case TF_KEYS.timers: applyTimers(sanitizeTimers(v)); break;
        case TF_KEYS.stopwatch: setStopwatch(sanitizeStopwatch(v)); break;
        case TF_KEYS.rings: applyRings(sanitizeRings(v)); break;
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [applyAlarms, applyTimers, applyRings]);

  // Any user gesture may unlock audio (browsers require it); keep the visible status honest.
  useEffect(() => {
    const refresh = () => setAudioState(unlockAudio() === "running" ? "running" : getAudioState());
    window.addEventListener("pointerdown", refresh, { passive: true });
    window.addEventListener("keydown", refresh, { passive: true });
    const off = onAudioStateChange(() => setAudioState(getAudioState()));
    return () => { window.removeEventListener("pointerdown", refresh); window.removeEventListener("keydown", refresh); off(); };
  }, []);

  // Firing loop (works only while a Planorama window is open — browser limitation).
  useEffect(() => {
    if (!ready) return;
    const tick = () => {
      if (processing.current) return;
      const now = Date.now();
      const quick = processDue(alarmsRef.current, timersRef.current, now);
      const needed = quick.created.length > 0 || quick.alarms.some((a, i) => a !== alarmsRef.current[i]) || quick.timers.some((t, i) => t !== timersRef.current[i]);
      if (!needed) return;
      processing.current = true;
      void withStoreLock(() => {
        // Recompute from the latest stored data under the lock: another window may have handled it already.
        const t = Date.now();
        const result = processDue(readStored(TF_KEYS.alarms, sanAlarms), readStored(TF_KEYS.timers, sanTimers), t);
        let added: RingEvent[] = [];
        // Rings are written FIRST: a crash in between re-derives the same deterministic ring ids (no loss, no duplicate).
        applyRings(mutateStored(TF_KEYS.rings, sanRings, (cur) => { const m = mergeRings(cur, result.created); added = m.added; return m.rings; }));
        applyAlarms(mutateStored(TF_KEYS.alarms, sanAlarms, () => result.alarms));
        applyTimers(mutateStored(TF_KEYS.timers, sanTimers, () => result.timers));
        added.forEach(notifyRing);
      }).catch(() => undefined).finally(() => { processing.current = false; });
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [ready, applyAlarms, applyTimers, applyRings]);

  // Sound: ONE window plays (the sound lease goes to the focused/visible/unlocked window); every window shows the alert.
  const evaluateSound = useCallback(() => {
    const now = Date.now();
    setAudioState(getAudioState());
    const audible = ringsRef.current.filter((r) => ringIsAudible(r, now));
    if (!audible.length) { setPlayKey(""); return; }
    const me: SoundLease = {
      id: winId.current, at: now,
      score: leaderScore({ focused: document.hasFocus(), visible: document.visibilityState === "visible", audioRunning: getAudioState() === "running" }),
    };
    if (shouldHoldLease(readJson<unknown>(TF_KEYS.soundLease, null), me, now)) {
      writeJson(TF_KEYS.soundLease, me);
      setPlayKey(Array.from(new Set(audible.map((r) => r.sound))).sort().join("|"));
    } else {
      setPlayKey("");
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    evaluateSound();
    const id = window.setInterval(evaluateSound, 1000);
    document.addEventListener("visibilitychange", evaluateSound);
    window.addEventListener("focus", evaluateSound);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", evaluateSound); window.removeEventListener("focus", evaluateSound); };
  }, [ready, rings, evaluateSound]);

  // Start/stop loops whenever the set of sounds this window should play changes. Cleanup always stops everything.
  useEffect(() => {
    if (!playKey) return;
    const stops = playKey.split("|").map((s) => startAlarmLoop(s as AlarmSound));
    return () => stops.forEach((stop) => stop());
  }, [playKey]);

  const dismissRing = useCallback((id: string) => commit(TF_KEYS.rings, sanRings, (cur) => cur.filter((r) => r.id !== id), applyRings), [commit, applyRings]);
  const snoozeRing = useCallback((id: string) => {
    const ring = ringsRef.current.find((r) => r.id === id);
    if (ring?.kind === "alarm") {
      const until = Date.now() + (ring.snoozeMinutes ?? 5) * 60000;
      commit(TF_KEYS.alarms, sanAlarms, (cur) => cur.map((a) => (a.id === ring.sourceId ? { ...a, enabled: true, snoozeUntil: until, missedOccurrence: undefined } : a)), applyAlarms);
    }
    dismissRing(id);
  }, [commit, applyAlarms, dismissRing]);

  const updatePrefs = useCallback((next: Partial<ClockPrefs>) => {
    commit(TF_KEYS.prefs, sanitizePrefs, (cur) => ({ ...cur, ...next }), setPrefs);
  }, [commit]);

  const cities = useMemo(() => cityIds.map((id) => CITY_CATALOG.find((c) => c.id === id)).filter((c): c is WorldCity => Boolean(c)), [cityIds]);
  const addCity = useCallback((city: WorldCity) => commit(TF_KEYS.cities, sanitizeCityIds, (cur) => (cur.includes(city.id) ? cur : [...cur, city.id]), setCityIds), [commit]);
  const removeCity = useCallback((id: string) => commit(TF_KEYS.cities, sanitizeCityIds, (cur) => cur.filter((c) => c !== id), setCityIds), [commit]);
  const moveCity = useCallback((id: string, dir: -1 | 1) => commit(TF_KEYS.cities, sanitizeCityIds, (cur) => {
    const i = cur.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= cur.length) return cur;
    const next = [...cur];
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  }, setCityIds), [commit]);

  const saveAlarm = useCallback((draft: Omit<Alarm, "id"> & { id?: string }) => {
    const clean = sanitizeAlarm({ ...draft, lastFiredOccurrence: Date.now() });
    if (!clean) return;
    commit(TF_KEYS.alarms, sanAlarms, (cur) => {
      const rearmed = { ...clean, lastFiredOccurrence: Date.now(), snoozeUntil: undefined, missedOccurrence: undefined };
      // Same-record conflict rule: the saving window wins for THIS alarm only; every other alarm is untouched.
      return draft.id && cur.some((a) => a.id === draft.id) ? cur.map((a) => (a.id === draft.id ? { ...rearmed, id: a.id } : a)) : [...cur, { ...rearmed, id: draft.id || makeId() }];
    }, applyAlarms);
  }, [commit, applyAlarms]);
  const mapAlarm = useCallback((id: string, fn: (a: Alarm) => Alarm) => commit(TF_KEYS.alarms, sanAlarms, (cur) => cur.map((a) => (a.id === id ? fn(a) : a)), applyAlarms), [commit, applyAlarms]);
  const deleteAlarm = useCallback((id: string) => commit(TF_KEYS.alarms, sanAlarms, (cur) => cur.filter((a) => a.id !== id), applyAlarms), [commit, applyAlarms]);
  const toggleAlarm = useCallback((id: string) => mapAlarm(id, (a) => ({ ...a, enabled: !a.enabled, lastFiredOccurrence: Date.now(), snoozeUntil: undefined, missedOccurrence: undefined })), [mapAlarm]);
  const dismissMissed = useCallback((id: string) => mapAlarm(id, (a) => ({ ...a, missedOccurrence: undefined })), [mapAlarm]);
  const rescheduleMissed = useCallback((id: string) => mapAlarm(id, (a) => ({ ...a, enabled: true, lastFiredOccurrence: Date.now(), snoozeUntil: undefined, missedOccurrence: undefined })), [mapAlarm]);

  const addTimer = useCallback((name: string, durationMs: number, sound: AlarmSound) => {
    commit(TF_KEYS.timers, sanTimers, (cur) => sanitizeTimers([...cur, { id: makeId(), name, durationMs, status: "idle", endAt: null, remainingMs: durationMs, sound }]), applyTimers);
  }, [commit, applyTimers]);
  const mapTimer = useCallback((id: string, fn: (t: CountdownTimer) => CountdownTimer) => commit(TF_KEYS.timers, sanTimers, (cur) => cur.map((t) => (t.id === id ? fn(t) : t)), applyTimers), [commit, applyTimers]);
  const startTimer = useCallback((id: string) => mapTimer(id, (t) => {
    if (t.status === "running") return t;
    const remaining = t.status === "done" || t.remainingMs <= 0 ? t.durationMs : t.remainingMs;
    return { ...t, status: "running", endAt: Date.now() + remaining, remainingMs: remaining, finishedAt: undefined };
  }), [mapTimer]);
  const pauseTimer = useCallback((id: string) => mapTimer(id, (t) => (t.status === "running" && t.endAt != null ? { ...t, status: "paused", remainingMs: Math.max(0, t.endAt - Date.now()), endAt: null } : t)), [mapTimer]);
  const resetTimer = useCallback((id: string) => mapTimer(id, (t) => ({ ...t, status: "idle", endAt: null, remainingMs: t.durationMs, finishedAt: undefined })), [mapTimer]);
  const deleteTimer = useCallback((id: string) => commit(TF_KEYS.timers, sanTimers, (cur) => cur.filter((t) => t.id !== id), applyTimers), [commit, applyTimers]);

  const swDo = useCallback((action: StopwatchAction) => commit(TF_KEYS.stopwatch, sanitizeStopwatch, (cur) => stopwatchApply(cur, action, Date.now()), setStopwatch), [commit]);
  const swStart = useCallback(() => swDo({ type: "start" }), [swDo]);
  const swPause = useCallback(() => swDo({ type: "pause" }), [swDo]);
  const swLap = useCallback(() => swDo({ type: "lap" }), [swDo]);
  const swReset = useCallback(() => swDo({ type: "reset" }), [swDo]);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof Notification === "undefined") return;
    setPermission(await Notification.requestPermission());
  }, []);
  const enableSound = useCallback(() => { unlockAudio(); setAudioState(getAudioState()); }, []);

  const value = useMemo<TimeFocusContextValue>(() => ({
    ready, prefs, updatePrefs, cities, addCity, removeCity, moveCity, alarms, saveAlarm, deleteAlarm, toggleAlarm, dismissMissed, rescheduleMissed,
    timers, addTimer, startTimer, pauseTimer, resetTimer, deleteTimer, stopwatch, swStart, swPause, swReset, swLap,
    rings, dismissRing, snoozeRing, audioState, enableSound, notificationPermission: permission, requestNotificationPermission,
  }), [ready, prefs, updatePrefs, cities, addCity, removeCity, moveCity, alarms, saveAlarm, deleteAlarm, toggleAlarm, dismissMissed, rescheduleMissed, timers, addTimer, startTimer, pauseTimer, resetTimer, deleteTimer, stopwatch, swStart, swPause, swReset, swLap, rings, dismissRing, snoozeRing, audioState, enableSound, permission, requestNotificationPermission]);

  return (
    <Ctx.Provider value={value}>
      {children}
      <RingOverlay />
    </Ctx.Provider>
  );
}

/** Visible alert shown in every window until dismissed — independent of whether sound could play. */
function RingOverlay() {
  const { rings, dismissRing, snoozeRing, audioState, enableSound, prefs } = useTimeFocus();
  const first = useRef<HTMLButtonElement | null>(null);
  const now = useNow(rings.length ? 1000 : 60000);
  useEffect(() => { if (rings.length) first.current?.focus(); }, [rings.length]);
  if (!rings.length) return null;
  const anyAudible = rings.some((r) => ringIsAudible(r, now));
  return (
    <div className="tf-ring-layer" role="alertdialog" aria-modal="false" aria-label="Alarm or timer ringing" aria-live="assertive">
      {rings.map((r, i) => (
        <div className="tf-ring-card" key={r.id}>
          <span className="tf-ring-kicker">{r.kind === "alarm" ? "ALARM" : "TIMER DONE"}</span>
          <strong className="tf-ring-title">{r.title}</strong>
          <span className="tf-ring-detail">{r.kind === "alarm" && /^\d{2}:\d{2}$/.test(r.detail) ? formatAlarmTime(r.detail, prefs.hour12) : r.detail}</span>
          <div className="tf-ring-actions">
            {r.kind === "alarm" && <button type="button" className="tf-btn" onClick={() => snoozeRing(r.id)}>Snooze {r.snoozeMinutes ?? 5} min</button>}
            <button type="button" className="tf-btn tf-btn-primary" ref={i === 0 ? first : undefined} onClick={() => dismissRing(r.id)}>Dismiss</button>
          </div>
        </div>
      ))}
      {anyAudible && audioState !== "running" && (
        <div className="tf-ring-note" role="status">
          <strong>{audioState === "unsupported" ? "This browser can't play alarm sounds." : "No sound yet."}</strong>
          {audioState !== "unsupported" && <> Browsers block audio until you interact with the page. <button type="button" className="tf-link-btn" onClick={enableSound}>Enable sound</button></>}
        </div>
      )}
      {!anyAudible && <div className="tf-ring-note" role="status">Sound stopped after {Math.round(AUTO_SILENCE_MS / 1000)} seconds. The alert stays until you dismiss it.</div>}
    </div>
  );
}
