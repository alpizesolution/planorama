import type { Alarm, CountdownTimer, StopwatchState } from "./types";

const pad = (n: number, w = 2) => String(Math.floor(n)).padStart(w, "0");

/** "01:05" / "1:02:03" for countdowns. Rounds up so 0.4s still reads 00:01. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** "01:02.34" / "1:01:02.34" for stopwatch (centiseconds, truncated). */
export function formatStopwatch(ms: number): string {
  const safe = Math.max(0, Math.floor(ms));
  const cs = Math.floor((safe % 1000) / 10);
  const total = Math.floor(safe / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${h > 0 ? `${h}:${pad(m)}` : pad(m)}:${pad(s)}.${pad(cs)}`;
}

export function stopwatchElapsed(sw: StopwatchState, now: number): number {
  return sw.status === "running" && sw.startedAt != null ? sw.elapsedMs + Math.max(0, now - sw.startedAt) : sw.elapsedMs;
}

export function timerRemaining(t: CountdownTimer, now: number): number {
  if (t.status === "running" && t.endAt != null) return Math.max(0, t.endAt - now);
  if (t.status === "done") return 0;
  return t.remainingMs;
}

/** Lap rows (newest first) with split time, plus fastest/slowest indices once ≥ 2 laps exist. */
export function buildLapRows(laps: number[]) {
  const rows = laps.map((total, i) => ({ number: i + 1, total, split: total - (i > 0 ? laps[i - 1] : 0) }));
  let fastest = -1;
  let slowest = -1;
  if (rows.length >= 2) {
    fastest = rows.reduce((best, r, i) => (r.split < rows[best].split ? i : best), 0);
    slowest = rows.reduce((best, r, i) => (r.split > rows[best].split ? i : best), 0);
  }
  return { rows: [...rows].reverse(), fastest: fastest >= 0 ? rows[fastest].number : -1, slowest: slowest >= 0 ? rows[slowest].number : -1 };
}

export function parseTime(time: string): { h: number; m: number } | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  return h < 24 && m < 60 ? { h, m } : null;
}

/**
 * Most recent scheduled occurrence at or before `now` (epoch ms), looking back at most one week,
 * or null when the alarm has no past occurrence in that window.
 */
export function lastOccurrence(alarm: Pick<Alarm, "time" | "days">, now: number): number | null {
  const t = parseTime(alarm.time);
  if (!t) return null;
  for (let back = 0; back <= 7; back += 1) {
    const d = new Date(now);
    d.setDate(d.getDate() - back);
    d.setHours(t.h, t.m, 0, 0);
    const ms = d.getTime();
    if (ms > now) continue;
    if (alarm.days.length === 0 || alarm.days.includes(d.getDay())) return ms;
  }
  return null;
}

/** Next scheduled occurrence strictly after `now`, or null for an invalid time. */
export function nextOccurrence(alarm: Pick<Alarm, "time" | "days">, now: number): number | null {
  const t = parseTime(alarm.time);
  if (!t) return null;
  for (let ahead = 0; ahead <= 7; ahead += 1) {
    const d = new Date(now);
    d.setDate(d.getDate() + ahead);
    d.setHours(t.h, t.m, 0, 0);
    if (d.getTime() <= now) continue;
    if (alarm.days.length === 0 || alarm.days.includes(d.getDay())) return d.getTime();
  }
  return null;
}

/** How late an occurrence may be noticed (tab was throttled/asleep) and still ring. */
export const ALARM_GRACE_MS = 2 * 60 * 1000;

/** A snoozed alarm that is noticed later than this after it was due is treated as missed. */
export const SNOOZE_GRACE_MS = 5 * 60 * 1000;
/** A running timer that expired longer ago than this is recorded as finished, not rung. */
export const TIMER_STALE_MS = 10 * 60 * 1000;
/** Looping alarm audio stops by itself after this long; the visual alert stays until dismissed. */
export const AUTO_SILENCE_MS = 60 * 1000;

export type AlarmVerdict = { type: "ring"; key: number; fromSnooze: boolean } | { type: "missed"; key: number } | null;

/**
 * Decides what an enabled alarm should do at `now`:
 * - ring: an occurrence (or snooze) is due within the grace window;
 * - missed: an occurrence passed unseen (no window open / tab asleep) — never silently rescheduled;
 * - null: nothing to do.
 */
export function classifyAlarm(alarm: Alarm, now: number): AlarmVerdict {
  if (!alarm.enabled) return null;
  if (alarm.snoozeUntil != null) {
    if (now < alarm.snoozeUntil) return null;
    return now - alarm.snoozeUntil <= SNOOZE_GRACE_MS ? { type: "ring", key: alarm.snoozeUntil, fromSnooze: true } : { type: "missed", key: alarm.snoozeUntil };
  }
  const occ = lastOccurrence(alarm, now);
  if (occ == null) return null;
  if (alarm.lastFiredOccurrence != null && alarm.lastFiredOccurrence >= occ) return null;
  if (alarm.missedOccurrence != null && alarm.missedOccurrence >= occ) return null;
  return now - occ <= ALARM_GRACE_MS ? { type: "ring", key: occ, fromSnooze: false } : { type: "missed", key: occ };
}

/** What to do with a running timer whose end time has passed. */
export function classifyTimerExpiry(t: CountdownTimer, now: number): "ring" | "stale" | null {
  if (t.status !== "running" || t.endAt == null || t.endAt > now) return null;
  return now - t.endAt <= TIMER_STALE_MS ? "ring" : "stale";
}

export type StopwatchAction = { type: "start" } | { type: "pause" } | { type: "lap" } | { type: "reset" };

/** Pure stopwatch reducer; every action is applied to the latest state, so rapid actions are never lost. */
export function stopwatchApply(sw: StopwatchState, action: StopwatchAction, now: number): StopwatchState {
  switch (action.type) {
    case "start":
      return sw.status === "running" ? sw : { ...sw, status: "running", startedAt: now };
    case "pause":
      return sw.status !== "running" ? sw : { ...sw, status: "paused", elapsedMs: stopwatchElapsed(sw, now), startedAt: null };
    case "lap":
      return sw.status !== "running" ? sw : { ...sw, laps: [...sw.laps, stopwatchElapsed(sw, now)] };
    case "reset":
      return { status: "idle", startedAt: null, elapsedMs: 0, laps: [] };
  }
}

export function ringIsAudible(ring: { createdAt: number }, now: number): boolean {
  return now - ring.createdAt < AUTO_SILENCE_MS;
}

export interface SoundLease { id: string; score: number; at: number }
export const LEASE_STALE_MS = 3000;

/** Higher is better: a focused, visible window with unlocked audio should be the one that plays. */
export function leaderScore(s: { focused: boolean; visible: boolean; audioRunning: boolean }): number {
  return (s.audioRunning ? 4 : 0) + (s.visible ? 2 : 0) + (s.focused ? 1 : 0);
}

/** Validates untrusted stored lease data. Anything malformed returns null (treated as no lease). */
export function parseLease(raw: unknown): SoundLease | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const l = raw as Record<string, unknown>;
  if (typeof l.id !== "string" || l.id === "") return null;
  if (typeof l.at !== "number" || !Number.isFinite(l.at)) return null;
  if (typeof l.score !== "number" || !Number.isFinite(l.score)) return null;
  return { id: l.id, at: l.at, score: l.score };
}

/**
 * Exactly one window holds the sound lease: the current holder, or a clearly better/healthier challenger.
 * `stored` is untrusted: malformed leases and leases dated implausibly in the future count as stale,
 * so a valid window can always reclaim it.
 */
export function shouldHoldLease(stored: unknown, me: SoundLease, now: number): boolean {
  const lease = parseLease(stored);
  if (!lease || lease.at > now + LEASE_STALE_MS || now - lease.at > LEASE_STALE_MS || lease.id === me.id) return true;
  return me.score > lease.score;
}

export function formatAgo(ms: number): string {
  const mins = Math.max(0, Math.floor(ms / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
}

export function formatClockTime(date: Date, tz: string | undefined, hour12: boolean, showSeconds: boolean) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour: hour12 ? "numeric" : "2-digit",
    minute: "2-digit",
    second: showSeconds ? "2-digit" : undefined,
    hourCycle: hour12 ? "h12" : "h23",
  }).formatToParts(date);
  const pick = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { hour: pick("hour"), minute: pick("minute"), second: showSeconds ? pick("second") : "", period: hour12 ? pick("dayPeriod").toUpperCase() : "" };
}

export function formatDateLong(date: Date, tz?: string) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(date);
}

/** Offset of `tz` from UTC in minutes at `date`. */
export function tzOffsetMinutes(tz: string, date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(date);
  const v = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(v("year"), v("month") - 1, v("day"), v("hour") % 24, v("minute"), v("second"));
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** "Same time", "+8h ahead", "3h 30m behind" relative to the viewer's own zone. */
export function relativeOffsetLabel(tz: string, baseTz: string, date: Date): string {
  const diff = tzOffsetMinutes(tz, date) - tzOffsetMinutes(baseTz, date);
  if (diff === 0) return "Same time";
  const abs = Math.abs(diff);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const text = m ? `${h}h ${m}m` : `${h}h`;
  return `${text} ${diff > 0 ? "ahead" : "behind"}`;
}

export function hourInZone(tz: string, date: Date): number {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(date)) % 24;
}

export function isDaytime(hour: number) {
  return hour >= 6 && hour < 18;
}

export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

export function formatAlarmTime(time: string, hour12: boolean): string {
  const t = parseTime(time);
  if (!t) return time;
  if (!hour12) return `${pad(t.h)}:${pad(t.m)}`;
  return `${t.h % 12 === 0 ? 12 : t.h % 12}:${pad(t.m)} ${t.h < 12 ? "AM" : "PM"}`;
}

export const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
export const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function describeRepeat(days: number[]): string {
  if (days.length === 0) return "Once";
  if (days.length === 7) return "Every day";
  const sorted = [...days].sort();
  if (sorted.join() === "1,2,3,4,5") return "Weekdays";
  if (sorted.join() === "0,6") return "Weekends";
  return sorted.map((d) => DAY_NAMES[d]).join(", ");
}

export function formatUntil(ms: number): string {
  const mins = Math.max(0, Math.round(ms / 60000));
  if (mins < 1) return "in under a minute";
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `in ${d}d ${h}h`;
  if (h > 0) return `in ${h}h ${m}m`;
  return `in ${m}m`;
}
