"use client";

import { useMemo } from "react";
import type { PlannerTask } from "@/lib/schedule/types";
import { usePomodoro } from "./pomodoro-provider";

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

export function PomodoroWidget({ tasks }: { tasks: PlannerTask[] }) {
  const { session, settings, history, remainingSeconds, start, pause, resume, reset, skip, setTask, updateSettings, setMode, requestNotifications } = usePomodoro();
  const today = new Date().toLocaleDateString("en-CA");
  const todayHistory = useMemo(() => history.filter((entry) => new Date(entry.completedAt).toLocaleDateString("en-CA") === today), [history, today]);
  const duration = session.durationSeconds || settings.focusMinutes * 60;
  const percent = Math.max(0, Math.min(100, ((duration - remainingSeconds) / duration) * 100));
  const focusMinutesToday = todayHistory.reduce((sum, item) => sum + item.durationMinutes, 0);
  const goalPercent = Math.min(100, Math.round((focusMinutesToday / settings.dailyFocusGoalMinutes) * 100));
  const label = session.mode === "focus" ? "Focus" : session.mode === "shortBreak" ? "Short break" : "Long break";

  return (
    <section className="pomodoro-widget">
      <div className="dashboard-widget-header">
        <div><span className="section-kicker">FOCUS TIMER</span><h3 className="dashboard-widget-title">Pomodoro</h3></div>
        <span className="pomodoro-mode">{label}</span>
      </div>
      <div className="pomodoro-body">
        <div className="pomodoro-ring" style={{ "--pomodoro-progress": `${percent}%` } as React.CSSProperties}>
          <strong>{formatTime(remainingSeconds)}</strong>
        </div>
        <div className="pomodoro-controls">
          {session.status === "running" ? <button type="button" onClick={pause}>Pause</button> : <button type="button" onClick={() => session.status === "paused" ? resume() : start(session.mode)}>{session.status === "paused" ? "Resume" : "Start"}</button>}
          <button type="button" onClick={reset}>Reset</button>
        </div>
      </div>
      <div className="pomodoro-mode-options" role="group" aria-label="Pomodoro mode">
        {(["focus", "shortBreak", "longBreak"] as const).map((mode) => <button key={mode} type="button" aria-pressed={session.mode === mode} onClick={() => setMode(mode)}>{mode === "focus" ? "Focus" : mode === "shortBreak" ? "Short break" : "Long break"}</button>)}
      </div>
      <label className="pomodoro-task-label">Focus task
        <select value={session.taskId || ""} onChange={(event) => setTask(event.target.value || undefined)}>
          <option value="">No task selected</option>
          {tasks.filter((task) => task.status !== "completed").map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
        </select>
      </label>
      <div className="pomodoro-stats"><span>{todayHistory.length} sessions</span><span>{focusMinutesToday}/{settings.dailyFocusGoalMinutes} focus min</span></div>
      <div className="pomodoro-goal-track"><span style={{ width: `${goalPercent}%` }} /></div>
      <details className="pomodoro-settings"><summary>Timer settings</summary>
        <label>Focus minutes <input type="number" min="1" max="120" value={settings.focusMinutes} onChange={(e) => updateSettings({ focusMinutes: Number(e.target.value) || 1 })} /></label>
        <label>Short break <input type="number" min="1" max="60" value={settings.shortBreakMinutes} onChange={(e) => updateSettings({ shortBreakMinutes: Number(e.target.value) || 1 })} /></label>
        <label>Long break <input type="number" min="1" max="90" value={settings.longBreakMinutes} onChange={(e) => updateSettings({ longBreakMinutes: Number(e.target.value) || 1 })} /></label>
        <label>Sessions before long break <input type="number" min="1" max="12" value={settings.sessionsBeforeLongBreak} onChange={(e) => updateSettings({ sessionsBeforeLongBreak: Number(e.target.value) || 1 })} /></label>
        <label>Daily focus goal <input type="number" min="1" max="1440" value={settings.dailyFocusGoalMinutes} onChange={(e) => updateSettings({ dailyFocusGoalMinutes: Number(e.target.value) || 1 })} /></label>
        <label><input type="checkbox" checked={settings.autoStartBreaks} onChange={(e) => updateSettings({ autoStartBreaks: e.target.checked })} /> Automatic transitions</label>
        <label><input type="checkbox" checked={settings.soundEnabled} onChange={(e) => updateSettings({ soundEnabled: e.target.checked })} /> Sound</label>
        <label><input type="checkbox" checked={settings.notificationsEnabled} onChange={(e) => updateSettings({ notificationsEnabled: e.target.checked })} /> Browser notifications</label>
        {settings.notificationsEnabled && <button type="button" onClick={() => void requestNotifications()}>Allow notifications</button>}
        {session.status !== "idle" && <button type="button" onClick={() => window.confirm("Skip this session? It will not be counted.") && skip()}>Skip session</button>}
      </details>
    </section>
  );
}
