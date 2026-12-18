"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alarm as AlarmClock, Clock, Globe, Hourglass, Target, Timer as TimerIcon, SquaresFour, ArrowSquareOut } from "@phosphor-icons/react";
import "./time-focus.css";
import { useNow, useTimeFocus } from "./time-focus-provider";
import { ClockReadout, ClockSection, WorldSection } from "./clock-sections";
import { AlarmsSection, StopwatchSection, TimersSection } from "./tool-sections";
import { FocusSection } from "./focus-section";
import { usePomodoro } from "@/app/components/pomodoro/pomodoro-provider";
import { TIME_FOCUS_TABS, type TimeFocusTab } from "@/lib/time-focus/types";
import { formatAlarmTime, formatCountdown, formatDateLong, formatStopwatch, formatUntil, localTimeZone, nextOccurrence, stopwatchElapsed, timerRemaining } from "@/lib/time-focus/logic";
import { TF_KEYS } from "@/lib/time-focus/storage";
import type { PlannerTask } from "@/lib/schedule/types";

const TAB_ICONS: Record<TimeFocusTab, React.ReactNode> = {
  overview: <SquaresFour size={17} weight="bold" aria-hidden="true" />,
  clock: <Clock size={17} weight="bold" aria-hidden="true" />,
  world: <Globe size={17} weight="bold" aria-hidden="true" />,
  alarms: <AlarmClock size={17} weight="bold" aria-hidden="true" />,
  stopwatch: <TimerIcon size={17} weight="bold" aria-hidden="true" />,
  timers: <Hourglass size={17} weight="bold" aria-hidden="true" />,
  focus: <Target size={17} weight="bold" aria-hidden="true" />,
};

const isTab = (v: unknown): v is TimeFocusTab => TIME_FOCUS_TABS.some((t) => t.id === v);

export function openPopout(mode: "clock" | "timers" | "stopwatch") {
  window.open(`/time-focus-window?mode=${mode}`, `planorama-${mode}`, "popup=yes,width=440,height=560");
}

export function TimeFocusView({ tasks }: { tasks: PlannerTask[] }) {
  const [tab, setTab] = useState<TimeFocusTab>("overview");
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    let saved: string | null = null;
    try { saved = window.localStorage.getItem(TF_KEYS.tab); } catch { /* storage unavailable */ }
    const initial = isTab(fromUrl) ? fromUrl : isTab(saved) ? saved : "overview";
    setTab(initial);
  }, []);

  useEffect(() => {
    const onTab = (e: Event) => { const t = (e as CustomEvent).detail; if (isTab(t)) setTab(t); };
    window.addEventListener("planorama:timefocus-tab", onTab);
    return () => window.removeEventListener("planorama:timefocus-tab", onTab);
  }, []);

  const select = useCallback((next: TimeFocusTab) => {
    setTab(next);
    try { window.localStorage.setItem(TF_KEYS.tab, next); } catch { /* optional */ }
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = TIME_FOCUS_TABS.findIndex((t) => t.id === tab);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (e.key === "Home" || e.key === "End" || step) {
      e.preventDefault();
      const next = TIME_FOCUS_TABS[e.key === "Home" ? 0 : e.key === "End" ? TIME_FOCUS_TABS.length - 1 : (i + step + TIME_FOCUS_TABS.length) % TIME_FOCUS_TABS.length];
      select(next.id);
      document.getElementById(`tf-tab-${next.id}`)?.focus();
    }
  };

  return (
    <div className="tf" id="time-focus-view">
      <header className="tf-header">
        <div><span className="tf-kicker">TIME &amp; FOCUS</span><h1 className="tf-title">Clock &amp; productivity center</h1></div>
        <button type="button" className="tf-btn" onClick={() => openPopout(tab === "stopwatch" ? "stopwatch" : tab === "timers" ? "timers" : "clock")}>
          <ArrowSquareOut size={16} weight="bold" aria-hidden="true" />Open in window
        </button>
      </header>

      <div className="tf-tabs-wrap">
        <div className="tf-tabs" role="tablist" aria-label="Time and focus sections" onKeyDown={onKeyDown}>
          {TIME_FOCUS_TABS.map((t) => (
            <button key={t.id} id={`tf-tab-${t.id}`} type="button" role="tab" aria-selected={tab === t.id} aria-controls="tf-panel" tabIndex={tab === t.id ? 0 : -1} className={tab === t.id ? "is-on" : ""} onClick={() => select(t.id)}>
              {TAB_ICONS[t.id]}<span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div id="tf-panel" role="tabpanel" aria-labelledby={`tf-tab-${tab}`} className="tf-panel-body" ref={panelRef} key={tab}>
        {tab === "overview" && <Overview onGo={select} />}
        {tab === "clock" && <ClockSection />}
        {tab === "world" && <WorldSection />}
        {tab === "alarms" && <AlarmsSection />}
        {tab === "stopwatch" && <StopwatchSection />}
        {tab === "timers" && <TimersSection />}
        {tab === "focus" && <FocusSection tasks={tasks} />}
      </div>
    </div>
  );
}

function Overview({ onGo }: { onGo: (t: TimeFocusTab) => void }) {
  const { prefs, alarms, timers, stopwatch } = useTimeFocus();
  const { history, settings, session, remainingSeconds } = usePomodoro();
  const now = useNow(250);
  const tz = useMemo(() => localTimeZone(), []);
  const upcoming = useMemo(() => alarms.filter((a) => a.enabled).map((a) => ({ a, at: nextOccurrence(a, now) })).filter((x): x is { a: typeof alarms[number]; at: number } => x.at != null).sort((x, y) => x.at - y.at).slice(0, 3), [alarms, now]);
  const missedAlarms = alarms.filter((a) => a.missedOccurrence != null);
  const activeTimers = timers.filter((t) => t.status === "running" || t.status === "paused");
  const today = new Date(now).toLocaleDateString("en-CA");
  const todays = history.filter((h) => new Date(h.completedAt).toLocaleDateString("en-CA") === today);
  const minutes = todays.reduce((s, h) => s + h.durationMinutes, 0);
  const goal = Math.min(100, Math.round((minutes / Math.max(1, settings.dailyFocusGoalMinutes)) * 100));
  const swElapsed = stopwatchElapsed(stopwatch, now);

  return (
    <div className="tf-overview">
      <section className={`tf-stage tf-ov-clock tf-accent-${prefs.accent} ${prefs.darkStage ? "is-dark" : ""}`} aria-label="Current time">
        <span className="tf-kicker">{tz.replace(/_/g, " ")}</span>
        <ClockReadout prefs={prefs} now={now} size="lg" />
        <p className="tf-stage-date">{formatDateLong(new Date(now))}</p>
      </section>

      <section className="tf-card tf-ov-focus" aria-label="Focus today">
        <h2 className="tf-h3">Focus today</h2>
        <div className="tf-goal"><strong>{todays.length}</strong><span>{todays.length === 1 ? "session" : "sessions"} · {minutes}/{settings.dailyFocusGoalMinutes} min</span></div>
        <div className="tf-bar tf-bar-lg" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={goal} aria-label="Daily focus goal"><span style={{ width: `${goal}%` }} /></div>
        {session.status !== "idle" && <p className="tf-note">{session.mode === "focus" ? "Focus" : "Break"} {session.status === "paused" ? "paused" : "running"} · {Math.floor(remainingSeconds / 60)}:{String(remainingSeconds % 60).padStart(2, "0")}</p>}
        <button type="button" className="tf-btn" onClick={() => onGo("focus")}>Open Focus</button>
      </section>

      <section className="tf-card tf-ov-timers" aria-label="Active timers">
        <h2 className="tf-h3">Active timers</h2>
        {activeTimers.length === 0 && stopwatch.status === "idle" ? <p className="tf-empty">Nothing running.</p> : (
          <ul className="tf-mini-list">
            {activeTimers.map((t) => <li key={t.id}><span>{t.name}</span><strong>{formatCountdown(timerRemaining(t, now))}{t.status === "paused" ? " ⏸" : ""}</strong></li>)}
            {stopwatch.status !== "idle" && <li><span>Stopwatch</span><strong>{formatStopwatch(swElapsed).slice(0, -3)}</strong></li>}
          </ul>)}
        <button type="button" className="tf-btn" onClick={() => onGo("timers")}>Manage timers</button>
      </section>

      <section className="tf-card tf-ov-alarms" aria-label="Upcoming alarms">
        <h2 className="tf-h3">Upcoming alarms</h2>
        {missedAlarms.length > 0 && <button type="button" className="tf-missed-banner" onClick={() => onGo("alarms")}>{missedAlarms.length} missed alarm{missedAlarms.length > 1 ? "s" : ""} — review</button>}
        {upcoming.length === 0 ? <p className="tf-empty">No alarms set.</p> : (
          <ul className="tf-mini-list">{upcoming.map(({ a, at }) => <li key={a.id}><span>{a.label || "Alarm"} · {formatAlarmTime(a.time, prefs.hour12)}</span><strong>{formatUntil(at - now)}</strong></li>)}</ul>)}
        <button type="button" className="tf-btn" onClick={() => onGo("alarms")}>Manage alarms</button>
      </section>

      <nav className="tf-quick" aria-label="Clock tools">
        {([["clock", "Clock", "Fullscreen & style"], ["world", "World Clock", "Compare cities"], ["alarms", "Alarms", "Wake-ups & reminders"], ["stopwatch", "Stopwatch", "Laps & splits"], ["timers", "Timers", "Run several at once"], ["focus", "Focus", "Pomodoro sessions"]] as const).map(([id, label, hint]) => (
          <button key={id} type="button" className="tf-quick-tile" onClick={() => onGo(id)}>{TAB_ICONS[id]}<strong>{label}</strong><span>{hint}</span></button>
        ))}
      </nav>
    </div>
  );
}
