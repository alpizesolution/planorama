"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowCounterClockwise, ArrowSquareOut, BellRinging, FastForward, House, PencilSimple, Pause, Play, Plus, Trash, X } from "@phosphor-icons/react";
import { usePomodoro } from "@/app/components/pomodoro/pomodoro-provider";
import { useNow, useTimeFocus } from "./time-focus-provider";
import { DayNight } from "./clock-sections";
import { AlarmEditorDialog, NEW_ALARM, type AlarmDraft } from "./tool-sections";
import { searchCities } from "@/lib/time-focus/cities";
import {
  describeRepeat, formatAlarmTime, formatClockTime, formatUntil, hourInZone, localTimeZone, nextOccurrence, parseTime, tzOffsetMinutes,
} from "@/lib/time-focus/logic";
import type { PlannerTask } from "@/lib/schedule/types";
import type { PomodoroMode } from "@/lib/pomodoro/types";

export type WidgetsTarget = "world" | "alarms" | "focus";

const MODES: { id: PomodoroMode; label: string }[] = [{ id: "focus", label: "Focus" }, { id: "shortBreak", label: "Short break" }, { id: "longBreak", label: "Long break" }];
const mmss = (s: number) => `${Math.floor(s / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;
const dayKey = (ms: number) => new Date(ms).toLocaleDateString("en-CA");

export function utcLabel(tz: string, date: Date) {
  const m = tzOffsetMinutes(tz, date);
  const sign = m < 0 ? "−" : "+";
  const abs = Math.abs(m);
  const h = Math.floor(abs / 60);
  const mins = abs % 60;
  return `UTC${sign}${h}${mins ? `:${String(mins).padStart(2, "0")}` : ""}`;
}

/* ------------------------------ World clock ------------------------------ */
function WorldWidget({ onOpenFull }: { onOpenFull: () => void }) {
  const { cities, addCity, removeCity, prefs } = useTimeFocus();
  const now = useNow(1000);
  const date = new Date(now);
  const localTz = useMemo(() => localTimeZone(), []);
  const [adding, setAdding] = useState(false);
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchCities(query, cities.map((c) => c.id)).slice(0, 6), [query, cities]);
  const dayOf = (tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(date);
  const row = (key: string, name: string, sub: string, tz: string, home: boolean, onRemove?: () => void) => {
    const t = formatClockTime(date, tz, prefs.hour12, false);
    const note = tz !== localTz ? (dayOf(tz) > dayOf(localTz) ? " · tomorrow" : dayOf(tz) < dayOf(localTz) ? " · yesterday" : "") : "";
    return (
      <li key={key} className={`tfw-city${home ? " is-home" : ""}`}>
        <div className="tfw-city-name">
          <strong>{home && <House size={13} weight="fill" aria-label="Home time zone" />}{name}</strong>
          <span>{home ? "Home" : sub} · {utcLabel(tz, date)}{note}</span>
        </div>
        <DayNight hour={hourInZone(tz, date)} />
        <div className="tfw-time" aria-label={`${name} ${t.hour}:${t.minute} ${t.period}`}>{t.hour}:{t.minute}<small>{t.period}</small></div>
        {onRemove ? <button type="button" className="tfw-icon tfw-danger" onClick={onRemove} aria-label={`Remove ${name}`}><X size={14} weight="bold" aria-hidden="true" /></button> : <span className="tfw-icon-space" />}
      </li>
    );
  };
  return (
    <section className="tfw-section" aria-labelledby="tfw-h-world">
      <header className="tfw-head">
        <h3 id="tfw-h-world">World clock</h3>
        <div className="tfw-head-actions">
          <button type="button" className="tfw-chip" aria-expanded={adding} onClick={() => { setAdding((v) => !v); setQuery(""); }}><Plus size={13} weight="bold" aria-hidden="true" />Add time zone</button>
          <button type="button" className="tfw-link" onClick={onOpenFull}>Open<ArrowSquareOut size={13} weight="bold" aria-hidden="true" /></button>
        </div>
      </header>
      {adding && (
        <div className="tfw-search">
          <label htmlFor="tfw-city" className="tfw-sr">Search city or country</label>
          <input id="tfw-city" type="search" className="tf-input" placeholder="Search city or country…" value={query} autoComplete="off" autoFocus
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && results[0]) { addCity(results[0]); setQuery(""); setAdding(false); } }} />
          {query.trim() !== "" && (
            <ul className="tfw-results" aria-label="City results">
              {results.length === 0 && <li className="tfw-results-empty">No matching city.</li>}
              {results.map((c) => <li key={c.id}><button type="button" onClick={() => { addCity(c); setQuery(""); setAdding(false); }}><Plus size={13} weight="bold" aria-hidden="true" /><strong>{c.name}</strong><span>{c.country}</span></button></li>)}
            </ul>
          )}
        </div>
      )}
      <ul className="tfw-list">
        {row("home", "Local", localTz.replace(/_/g, " "), localTz, true)}
        {cities.map((c) => row(c.id, c.name, c.country, c.tz, false, () => removeCity(c.id)))}
      </ul>
    </section>
  );
}

/* --------------------------------- Alarms -------------------------------- */
function AlarmWidget({ onOpenFull }: { onOpenFull: () => void }) {
  const { alarms, saveAlarm, toggleAlarm, prefs, rings, dismissRing, snoozeRing, audioState, enableSound } = useTimeFocus();
  const now = useNow(1000);
  const [editing, setEditing] = useState<AlarmDraft | null>(null);
  const [quick, setQuick] = useState("07:00");
  const sorted = useMemo(() => [...alarms].sort((a, b) => a.time.localeCompare(b.time)), [alarms]);
  const ringing = rings.filter((r) => r.kind === "alarm");
  return (
    <section className="tfw-section" aria-labelledby="tfw-h-alarm">
      <header className="tfw-head">
        <h3 id="tfw-h-alarm">Alarm</h3>
        <div className="tfw-head-actions">
          <button type="button" className="tfw-link" onClick={onOpenFull}>Open<ArrowSquareOut size={13} weight="bold" aria-hidden="true" /></button>
        </div>
      </header>
      {ringing.map((r) => (
        <div key={r.id} className="tfw-ring" role="alert">
          <BellRinging size={18} weight="fill" aria-hidden="true" />
          <div><strong>{r.title}</strong><span>{r.detail}</span></div>
          <button type="button" className="tfw-btn" onClick={() => snoozeRing(r.id)}>Snooze</button>
          <button type="button" className="tfw-btn tfw-btn-primary" onClick={() => dismissRing(r.id)}>Dismiss</button>
        </div>
      ))}
      {audioState === "blocked" && <p className="tfw-note">Sound is off until you click the page. <button type="button" className="tfw-link" onClick={enableSound}>Enable sound</button></p>}
      {sorted.length === 0 ? <p className="tfw-empty">No alarms yet.</p> : (
        <ul className="tfw-list">
          {sorted.map((a) => {
            const next = a.enabled ? nextOccurrence(a, now) : null;
            return (
              <li key={a.id} className={`tfw-alarm${a.enabled ? "" : " is-off"}`}>
                <div className="tfw-alarm-time">{formatAlarmTime(a.time, prefs.hour12)}</div>
                <div className="tfw-alarm-meta"><strong>{a.label || "Alarm"}</strong><span>{describeRepeat(a.days)}{a.snoozeUntil ? " · snoozed" : next ? ` · ${formatUntil(next - now)}` : " · off"}</span></div>
                <input type="checkbox" role="switch" className="tf-switch" checked={a.enabled} onChange={() => toggleAlarm(a.id)} aria-label={`${a.label || "Alarm"} at ${formatAlarmTime(a.time, prefs.hour12)}`} />
                <button type="button" className="tfw-icon" onClick={() => setEditing({ ...a })} aria-label={`Edit ${a.label || "alarm"}`}><PencilSimple size={15} weight="bold" aria-hidden="true" /></button>
              </li>
            );
          })}
        </ul>
      )}
      <form className="tfw-quick" onSubmit={(e) => { e.preventDefault(); if (parseTime(quick)) saveAlarm({ ...NEW_ALARM(), time: quick }); }}>
        <label htmlFor="tfw-quick-time" className="tfw-sr">New alarm time</label>
        <input id="tfw-quick-time" type="time" className="tf-input" value={quick} onChange={(e) => setQuick(e.target.value)} required />
        <button type="submit" className="tfw-btn tfw-btn-primary"><Plus size={14} weight="bold" aria-hidden="true" />Add alarm</button>
        <button type="button" className="tfw-btn" onClick={() => setEditing({ ...NEW_ALARM(), time: parseTime(quick) ? quick : "07:00" })}>Options…</button>
      </form>
      {editing && <AlarmEditorDialog initial={editing} onClose={() => setEditing(null)} onSave={(d) => { saveAlarm(d); setEditing(null); }} />}
    </section>
  );
}

/* -------------------------------- Pomodoro -------------------------------- */
function PomodoroWidget({ tasks, onOpenFull }: { tasks: PlannerTask[]; onOpenFull: () => void }) {
  const { session, settings, history, remainingSeconds, start, pause, resume, reset, skip, setMode } = usePomodoro();
  const today = dayKey(Date.now());
  const doneToday = useMemo(() => history.filter((h) => dayKey(h.completedAt) === today).length, [history, today]);
  const idle = session.status === "idle";
  const duration = session.durationSeconds || settings.focusMinutes * 60;
  const pct = Math.max(0, Math.min(100, Math.round(((duration - remainingSeconds) / duration) * 100)));
  const taskTitle = tasks.find((t) => t.id === session.taskId)?.title;
  const cycle = Math.min(session.cycleFocusCount ?? 0, settings.sessionsBeforeLongBreak);
  return (
    <section className={`tfw-section tfw-pomo mode-${session.mode}`} aria-labelledby="tfw-h-pomo">
      <header className="tfw-head">
        <h3 id="tfw-h-pomo">Pomodoro</h3>
        <div className="tfw-head-actions"><button type="button" className="tfw-link" onClick={onOpenFull}>Open focus page<ArrowSquareOut size={13} weight="bold" aria-hidden="true" /></button></div>
      </header>
      <div className="tfw-seg" role="radiogroup" aria-label="Pomodoro mode">
        {MODES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={session.mode === m.id} className={session.mode === m.id ? "is-on" : ""} disabled={!idle && session.mode !== m.id} onClick={() => setMode(m.id)}>{m.label}</button>)}
      </div>
      <div className="tfw-pomo-main">
        <div>
          <div className="tfw-pomo-time" role="timer" aria-label={`${mmss(remainingSeconds)} remaining`}>{mmss(remainingSeconds)}</div>
          <span className="tfw-pomo-state">{session.status === "running" ? "In progress" : session.status === "paused" ? "Paused" : "Ready"}</span>
        </div>
        <div className="tfw-pomo-controls">
          {session.status === "running"
            ? <button type="button" className="tfw-btn" onClick={pause}><Pause size={16} weight="fill" aria-hidden="true" />Pause</button>
            : <button type="button" className="tfw-btn tfw-btn-primary" onClick={() => (session.status === "paused" ? resume() : start(session.mode))}><Play size={16} weight="fill" aria-hidden="true" />{session.status === "paused" ? "Resume" : "Start"}</button>}
          <button type="button" className="tfw-icon tfw-icon-lg" onClick={reset} disabled={idle && remainingSeconds === duration} aria-label="Reset"><ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" /></button>
          {!idle && <button type="button" className="tfw-icon tfw-icon-lg" onClick={() => window.confirm("Skip this session? It will not be counted.") && skip()} aria-label="Skip"><FastForward size={16} weight="fill" aria-hidden="true" /></button>}
        </div>
      </div>
      <div className="tfw-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Session progress"><span style={{ width: `${pct}%` }} /></div>
      <p className="tfw-pomo-meta">
        <span>{taskTitle ? <>Working on <strong>{taskTitle}</strong></> : "No task selected"}</span>
        <span><strong>{doneToday}</strong> focus session{doneToday === 1 ? "" : "s"} today · {cycle}/{settings.sessionsBeforeLongBreak} in cycle</span>
      </p>
    </section>
  );
}

/* ---------------------------------- Panel --------------------------------- */
export function WidgetsPanel({ open, onClose, anchorRef, ignoreRef, tasks, onOpenFull }: {
  open: boolean; onClose: () => void; anchorRef: React.RefObject<HTMLElement | null>; ignoreRef?: React.RefObject<HTMLElement | null>; tasks: PlannerTask[]; onOpenFull: (target: WidgetsTarget) => void;
}) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; mobile: boolean }>({ top: 64, left: 8, mobile: false });

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const a = anchorRef.current?.getBoundingClientRect();
      const mobile = window.innerWidth <= 768;
      const width = Math.min(404, window.innerWidth - 16);
      const left = a ? Math.min(Math.max(8, a.right - width), window.innerWidth - width - 8) : 8;
      setPos({ top: a ? a.bottom + 8 : 64, left, mobile });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, anchorRef]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || anchorRef.current?.contains(t) || ignoreRef?.current?.contains(t)) return;
      // The alarm editor renders in a portal; interacting with it is not an "outside" click.
      if ((t as Element).closest?.(".tf-portal, .tf-ring-layer")) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector(".tf-modal")) return; // the editor handles its own Escape
      onClose();
      anchorRef.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, onClose, anchorRef, ignoreRef]);

  if (!open || typeof document === "undefined") return null;
  const style = pos.mobile ? undefined : { top: pos.top, left: pos.left, maxHeight: `calc(100dvh - ${pos.top}px - 12px)` };
  return createPortal(
    <div className="tf tf-portal">
      {pos.mobile && <div className="tfw-scrim" aria-hidden="true" />}
      <div id="tf-widgets-panel" ref={panelRef} className={`tfw-panel${pos.mobile ? " is-sheet" : ""}`} role="dialog" aria-label="Quick widgets: world clock, alarm and Pomodoro" style={style}>
        {pos.mobile && <div className="tfw-sheet-bar"><span aria-hidden="true" /><button type="button" className="tfw-icon" onClick={onClose} aria-label="Close widgets"><X size={16} weight="bold" aria-hidden="true" /></button></div>}
        <WorldWidget onOpenFull={() => onOpenFull("world")} />
        <AlarmWidget onOpenFull={() => onOpenFull("alarms")} />
        <PomodoroWidget tasks={tasks} onOpenFull={() => onOpenFull("focus")} />
      </div>
    </div>,
    document.body,
  );
}
