import {
  DEFAULT_CLOCK_PREFS, DEFAULT_STOPWATCH,
  type Alarm, type AlarmSound, type ClockAccent, type ClockFace, type ClockPrefs, type CountdownTimer, type RingEvent, type StopwatchState,
} from "./types";
import { CITY_CATALOG, DEFAULT_CITY_IDS } from "./cities";
import { parseTime } from "./logic";
import { makeId } from "./storage";

/**
 * Defensive loaders for everything Time & Focus reads from storage or from cross-tab events.
 * Invalid records are dropped, repairable ones are fixed, and valid records are always preserved.
 */
export interface SanitizeEnv { newId: () => string; now: number }
const env = (e?: Partial<SanitizeEnv>): SanitizeEnv => ({ newId: e?.newId ?? makeId, now: e?.now ?? Date.now() });

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown): number | undefined => (typeof x === "number" && Number.isFinite(x) ? x : undefined);
const str = (x: unknown, max: number, fallback = ""): string => (typeof x === "string" ? x.slice(0, max) : fallback);
const SOUNDS: AlarmSound[] = ["chime", "beep", "bell", "pulse", "custom"];
const sound = (x: unknown): AlarmSound => (SOUNDS.includes(x as AlarmSound) ? (x as AlarmSound) : "chime");
const MAX_ITEMS = 200;
const MAX_TIMER_MS = 99 * 3600 * 1000;

function dedupe<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)));
}

export function sanitizeAlarm(x: unknown, e?: Partial<SanitizeEnv>): Alarm | null {
  if (!isObj(x)) return null;
  const { newId, now } = env(e);
  if (typeof x.time !== "string" || !parseTime(x.time)) return null;
  const days = Array.isArray(x.days) ? Array.from(new Set(x.days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))).sort() : [];
  const snooze = Number.isInteger(x.snoozeMinutes) && (x.snoozeMinutes as number) >= 1 && (x.snoozeMinutes as number) <= 60 ? (x.snoozeMinutes as number) : 5;
  return {
    id: typeof x.id === "string" && x.id ? x.id.slice(0, 80) : newId(),
    label: str(x.label, 60),
    time: x.time,
    days,
    enabled: typeof x.enabled === "boolean" ? x.enabled : true,
    sound: sound(x.sound),
    snoozeMinutes: snooze,
    // A record without history is treated as armed now so old occurrences are never reported as missed.
    lastFiredOccurrence: num(x.lastFiredOccurrence) ?? now,
    snoozeUntil: num(x.snoozeUntil),
    missedOccurrence: num(x.missedOccurrence),
  };
}

export function sanitizeAlarms(raw: unknown, e?: Partial<SanitizeEnv>): Alarm[] {
  if (!Array.isArray(raw)) return [];
  return dedupe(raw.slice(0, MAX_ITEMS).map((a) => sanitizeAlarm(a, e)).filter((a): a is Alarm => a !== null));
}

export function sanitizeTimer(x: unknown, e?: Partial<SanitizeEnv>): CountdownTimer | null {
  if (!isObj(x)) return null;
  const { newId } = env(e);
  const durationMs = num(x.durationMs);
  if (durationMs === undefined || durationMs < 1000 || durationMs > MAX_TIMER_MS) return null;
  let status: CountdownTimer["status"] = ["idle", "running", "paused", "done"].includes(x.status as string) ? (x.status as CountdownTimer["status"]) : "idle";
  let endAt = num(x.endAt) ?? null;
  let remainingMs = Math.min(durationMs, Math.max(0, num(x.remainingMs) ?? durationMs));
  if (status === "running" && endAt === null) status = "paused";
  if (status !== "running") endAt = null;
  if (status === "done") remainingMs = 0;
  if (status === "idle") remainingMs = durationMs;
  return { id: typeof x.id === "string" && x.id ? x.id.slice(0, 80) : newId(), name: str(x.name, 40, "Timer"), durationMs, status, endAt, remainingMs, sound: sound(x.sound), finishedAt: num(x.finishedAt) };
}

export function sanitizeTimers(raw: unknown, e?: Partial<SanitizeEnv>): CountdownTimer[] {
  if (!Array.isArray(raw)) return [];
  return dedupe(raw.slice(0, MAX_ITEMS).map((t) => sanitizeTimer(t, e)).filter((t): t is CountdownTimer => t !== null));
}

export function sanitizeStopwatch(raw: unknown): StopwatchState {
  if (!isObj(raw)) return DEFAULT_STOPWATCH;
  let status: StopwatchState["status"] = ["idle", "running", "paused"].includes(raw.status as string) ? (raw.status as StopwatchState["status"]) : "idle";
  const startedAt = num(raw.startedAt) ?? null;
  if (status === "running" && startedAt === null) status = "paused";
  const elapsedMs = Math.max(0, num(raw.elapsedMs) ?? 0);
  let prev = 0;
  const laps = (Array.isArray(raw.laps) ? raw.laps : []).slice(0, 5000).filter((l): l is number => {
    const n = num(l);
    if (n === undefined || n < prev) return false;
    prev = n;
    return true;
  });
  return { status, startedAt: status === "running" ? startedAt : null, elapsedMs, laps };
}

export function sanitizeCityIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return DEFAULT_CITY_IDS;
  return Array.from(new Set(raw.filter((id): id is string => typeof id === "string" && CITY_CATALOG.some((c) => c.id === id))));
}

const FACES: ClockFace[] = ["bold", "mono", "soft"];
const ACCENTS: ClockAccent[] = ["pink", "blue", "lime", "yellow", "ink"];
export function sanitizePrefs(raw: unknown): ClockPrefs {
  const r = isObj(raw) ? raw : {};
  const d = DEFAULT_CLOCK_PREFS;
  const b = (k: keyof ClockPrefs, fb: boolean) => (typeof r[k] === "boolean" ? (r[k] as boolean) : fb);
  return {
    hour12: b("hour12", d.hour12), showSeconds: b("showSeconds", d.showSeconds), showDate: b("showDate", d.showDate), darkStage: b("darkStage", d.darkStage),
    face: FACES.includes(r.face as ClockFace) ? (r.face as ClockFace) : d.face,
    accent: ACCENTS.includes(r.accent as ClockAccent) ? (r.accent as ClockAccent) : d.accent,
  };
}

const MAX_RINGS = 20;
export function sanitizeRings(raw: unknown, e?: Partial<SanitizeEnv>): RingEvent[] {
  if (!Array.isArray(raw)) return [];
  const { now } = env(e);
  const out: RingEvent[] = [];
  for (const x of raw) {
    if (!isObj(x) || typeof x.id !== "string" || !x.id || (x.kind !== "alarm" && x.kind !== "timer") || typeof x.sourceId !== "string") continue;
    out.push({
      id: x.id.slice(0, 160), kind: x.kind, title: str(x.title, 80, x.kind === "alarm" ? "Alarm" : "Timer"), detail: str(x.detail, 80), sound: sound(x.sound),
      sourceId: x.sourceId.slice(0, 80), snoozeMinutes: Number.isInteger(x.snoozeMinutes) ? (x.snoozeMinutes as number) : undefined, createdAt: num(x.createdAt) ?? now,
    });
  }
  return dedupe(out).slice(-MAX_RINGS);
}

/** Merge new ring events into the persisted list, ignoring ids that already exist (recovery never duplicates). */
export function mergeRings(current: RingEvent[], incoming: RingEvent[]): { rings: RingEvent[]; added: RingEvent[] } {
  const added = incoming.filter((r, i) => !current.some((c) => c.id === r.id) && incoming.findIndex((x) => x.id === r.id) === i);
  return { rings: [...current, ...added].slice(-MAX_RINGS), added };
}
