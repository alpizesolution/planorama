"use client";

import { useMemo } from "react";
import { ArrowCounterClockwise, FastForward, Pause, Play } from "@phosphor-icons/react";
import { usePomodoro } from "@/app/components/pomodoro/pomodoro-provider";
import type { PlannerTask } from "@/lib/schedule/types";
import type { PomodoroMode } from "@/lib/pomodoro/types";

const MODES: { id: PomodoroMode; label: string }[] = [{ id: "focus", label: "Focus" }, { id: "shortBreak", label: "Short break" }, { id: "longBreak", label: "Long break" }];
const mmss = (s: number) => `${Math.floor(s / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;
const dayKey = (ms: number) => new Date(ms).toLocaleDateString("en-CA");

export function FocusSection({ tasks }: { tasks: PlannerTask[] }) {
  const { session, settings, history, remainingSeconds, start, pause, resume, reset, skip, setTask, updateSettings, setMode, requestNotifications } = usePomodoro();
  const today = dayKey(Date.now());
  const todayEntries = useMemo(() => history.filter((h) => dayKey(h.completedAt) === today), [history, today]);
  const minutesToday = todayEntries.reduce((s, h) => s + h.durationMinutes, 0);
  const goalPct = Math.min(100, Math.round((minutesToday / Math.max(1, settings.dailyFocusGoalMinutes)) * 100));
  const week = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const key = dayKey(d.getTime());
    return { key, label: d.toLocaleDateString("en", { weekday: "short" }), minutes: history.filter((h) => dayKey(h.completedAt) === key).reduce((s, h) => s + h.durationMinutes, 0) };
  }), [history]);
  const weekMax = Math.max(1, ...week.map((w) => w.minutes));
  const weekTotal = week.reduce((s, w) => s + w.minutes, 0);
  const total = history.reduce((s, h) => s + h.durationMinutes, 0);

  const duration = session.durationSeconds || settings.focusMinutes * 60;
  const pct = Math.max(0, Math.min(1, (duration - remainingSeconds) / duration));
  const R = 112; const C = 2 * Math.PI * R;
  const idle = session.status === "idle";
  const taskTitle = tasks.find((t) => t.id === session.taskId)?.title;

  return (
    <div className="tf-split tf-split-focus">
      <div className={`tf-stage tf-focus-stage mode-${session.mode}`}>
        <div className="tf-seg tf-seg-light" role="radiogroup" aria-label="Pomodoro mode">
          {MODES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={session.mode === m.id} className={session.mode === m.id ? "is-on" : ""} disabled={!idle && session.mode !== m.id} onClick={() => setMode(m.id)}>{m.label}</button>)}
        </div>
        <div className="tf-ring-wrap">
          <svg viewBox="0 0 260 260" className="tf-ring-svg" aria-hidden="true">
            <circle cx="130" cy="130" r={R} className="tf-ring-track" />
            <circle cx="130" cy="130" r={R} className="tf-ring-prog" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} transform="rotate(-90 130 130)" />
          </svg>
          <div className="tf-ring-center"><div className="tf-bigtime" role="timer" aria-label={`${mmss(remainingSeconds)} remaining`}>{mmss(remainingSeconds)}</div>
            <span className="tf-kicker">{session.status === "running" ? "IN PROGRESS" : session.status === "paused" ? "PAUSED" : "READY"}</span></div>
        </div>
        {taskTitle && <p className="tf-focus-task">Working on <strong>{taskTitle}</strong></p>}
        <div className="tf-controls">
          {session.status === "running"
            ? <button type="button" className="tf-btn tf-btn-lg" onClick={pause}><Pause size={20} weight="fill" aria-hidden="true" />Pause</button>
            : <button type="button" className="tf-btn tf-btn-primary tf-btn-lg" onClick={() => (session.status === "paused" ? resume() : start(session.mode))}><Play size={20} weight="fill" aria-hidden="true" />{session.status === "paused" ? "Resume" : "Start"}</button>}
          <button type="button" className="tf-btn tf-btn-lg" onClick={reset} disabled={idle && remainingSeconds === duration}><ArrowCounterClockwise size={20} weight="bold" aria-hidden="true" />Reset</button>
          {!idle && <button type="button" className="tf-btn tf-btn-lg" onClick={() => window.confirm("Skip this session? It will not be counted.") && skip()}><FastForward size={20} weight="fill" aria-hidden="true" />Skip</button>}
        </div>
        <div className="tf-field tf-focus-select"><label className="tf-label" htmlFor="tf-focus-task">Focus task</label>
          <select id="tf-focus-task" className="tf-input" value={session.taskId || ""} onChange={(e) => setTask(e.target.value || undefined)}>
            <option value="">No task selected</option>
            {tasks.filter((t) => t.status !== "completed").map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select></div>
      </div>

      <div className="tf-stack">
        <section className="tf-panel" aria-label="Daily focus progress">
          <h3 className="tf-h3">Today</h3>
          <div className="tf-goal"><strong>{minutesToday}</strong><span>/ {settings.dailyFocusGoalMinutes} focus min</span></div>
          <div className="tf-bar tf-bar-lg" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={goalPct} aria-label="Daily focus goal"><span style={{ width: `${goalPct}%` }} /></div>
          <dl className="tf-stats">
            <div><dt>Sessions today</dt><dd>{todayEntries.length}</dd></div>
            <div><dt>This week</dt><dd>{weekTotal}m</dd></div>
            <div><dt>All time</dt><dd>{history.length}</dd></div>
            <div><dt>Total focus</dt><dd>{Math.floor(total / 60)}h {total % 60}m</dd></div>
          </dl>
          <div className="tf-week" role="img" aria-label={`Focus minutes, last 7 days: ${week.map((w) => `${w.label} ${w.minutes}`).join(", ")}`}>
            {week.map((w) => <div key={w.key} className="tf-week-col"><span className="tf-week-val">{w.minutes || ""}</span><span className="tf-week-bar" style={{ height: `${Math.max(4, (w.minutes / weekMax) * 100)}%` }} data-today={w.key === today} /><span className="tf-week-lbl">{w.label}</span></div>)}
          </div>
        </section>

        <section className="tf-panel" aria-label="Session history">
          <h3 className="tf-h3">Session history</h3>
          {history.length === 0 ? <p className="tf-empty">Finish a focus session to see it here.</p> : (
            <ul className="tf-history">{[...history].reverse().slice(0, 8).map((h) => (
              <li key={h.id}><span>{new Date(h.completedAt).toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</span><strong>{h.durationMinutes} min</strong>{h.taskId && <em>{tasks.find((t) => t.id === h.taskId)?.title ?? "Task"}</em>}</li>))}
            </ul>)}
        </section>

        <details className="tf-panel tf-details">
          <summary>Timer settings</summary>
          <div className="tf-settings-grid">
            {([["Focus (min)", "focusMinutes", 120], ["Short break", "shortBreakMinutes", 60], ["Long break", "longBreakMinutes", 90], ["Sessions before long break", "sessionsBeforeLongBreak", 12], ["Daily goal (min)", "dailyFocusGoalMinutes", 1440]] as const).map(([label, key, max]) => (
              <div className="tf-field" key={key}><label className="tf-label" htmlFor={`tf-ps-${key}`}>{label}</label>
                <input id={`tf-ps-${key}`} type="number" min={1} max={max} className="tf-input tf-input-num" value={settings[key]} onChange={(e) => updateSettings({ [key]: Math.min(max, Math.max(1, Number(e.target.value) || 1)) })} /></div>))}
          </div>
          <label className="tf-switch-row"><span>Automatic transitions</span><input type="checkbox" role="switch" className="tf-switch" checked={settings.autoStartBreaks} onChange={(e) => updateSettings({ autoStartBreaks: e.target.checked })} /></label>
          <label className="tf-switch-row"><span>Sound</span><input type="checkbox" role="switch" className="tf-switch" checked={settings.soundEnabled} onChange={(e) => updateSettings({ soundEnabled: e.target.checked })} /></label>
          <label className="tf-switch-row"><span>Browser notifications</span><input type="checkbox" role="switch" className="tf-switch" checked={settings.notificationsEnabled} onChange={(e) => { updateSettings({ notificationsEnabled: e.target.checked }); if (e.target.checked) void requestNotifications(); }} /></label>
        </details>
      </div>
    </div>
  );
}
