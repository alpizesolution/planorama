"use client";

import { useMemo, useState } from "react";
import { BellRinging, Globe, Pause, Play, Plus, Target, Timer } from "@phosphor-icons/react";
import { usePomodoro } from "@/app/components/pomodoro/pomodoro-provider";
import { useNowSafe, useTimeFocus } from "@/app/components/time-focus/time-focus-provider";
import { DayNight } from "@/app/components/time-focus/clock-sections";
import { AlarmEditorDialog, NEW_ALARM, type AlarmDraft } from "@/app/components/time-focus/tool-sections";
import { utcLabel } from "@/app/components/time-focus/widgets-panel";
import {
  describeRepeat, formatAlarmTime, formatClockTime, formatDateLong, formatUntil, hourInZone, localTimeZone, nextOccurrence,
} from "@/lib/time-focus/logic";

export type DashboardTimeFocusTab = "clock" | "world" | "alarms" | "focus";

const mmss = (s: number) => `${Math.floor(s / 60).toString().padStart(2, "0")}:${(s % 60).toString().padStart(2, "0")}`;
const dayKey = (ms: number) => new Date(ms).toLocaleDateString("en-CA");

/** A card whose whole surface opens a Time & Focus tab; inner action buttons sit above the hit area. */
function Card({ id, className, label, onOpen, children }: { id: string; className: string; label: string; onOpen: () => void; children: React.ReactNode }) {
  return (
    <article className={`tfd-card ${className}`} aria-labelledby={`tfd-${id}-t`}>
      <button type="button" className="tfd-hit" onClick={onOpen} aria-label={label} />
      {children}
    </article>
  );
}

export function TimeFocusDashboardSection({ onOpen }: { onOpen: (tab: DashboardTimeFocusTab) => void }) {
  const { ready, prefs, cities, alarms, saveAlarm } = useTimeFocus();
  const { session, settings, history, remainingSeconds, start, pause, resume } = usePomodoro();
  const nowOrNull = useNowSafe(1000);
  const mounted = nowOrNull !== null;
  const nowMs = nowOrNull ?? 0;
  const now = new Date(nowMs);
  const localTz = useMemo(() => localTimeZone(), []);
  const [editing, setEditing] = useState<AlarmDraft | null>(null);

  const t = mounted ? formatClockTime(now, undefined, prefs.hour12, true) : { hour: "--", minute: "--", second: "--", period: "" };
  const hour = hourInZone(localTz, now);

  // Next enabled alarm (existing alarm engine's own occurrence math).
  const next = useMemo(() => {
    let best: { alarm: (typeof alarms)[number]; at: number } | null = null;
    for (const a of alarms) {
      if (!a.enabled) continue;
      const at = a.snoozeUntil != null && a.snoozeUntil > nowMs ? a.snoozeUntil : nextOccurrence(a, nowMs);
      if (at != null && (!best || at < best.at)) best = { alarm: a, at };
    }
    return best;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute once a minute is enough; nowMs changes each second
  }, [alarms, Math.floor(nowMs / 30000)]);

  const today = dayKey(nowMs);
  const todayEntries = history.filter((h) => dayKey(h.completedAt) === today);
  const minutesToday = todayEntries.reduce((s, h) => s + h.durationMinutes, 0);
  const goal = Math.max(1, settings.dailyFocusGoalMinutes);
  const pct = Math.min(100, Math.round((minutesToday / goal) * 100));
  const idle = session.status === "idle";
  const modeLabel = session.mode === "focus" ? "Focus" : session.mode === "shortBreak" ? "Short break" : "Long break";
  const shown = cities.slice(0, 3);
  const shortDate = now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const tzShort = (localTz.split("/").pop() ?? localTz).replace(/_/g, " ");
  const dayOf = (tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(now);

  return (
    <section className="tf tfd" aria-labelledby="tfd-title">
      <div className="tfd-heading">
        <div className="your-spaces-heading"><span aria-hidden="true">✦</span><h2 id="tfd-title">TIME &amp; FOCUS</h2><span aria-hidden="true">✦</span></div>
        <p>Your time, your productivity.</p>
      </div>
      <div className="tfd-grid" aria-busy={!ready}>
        <Card id="clock" className="tfd-clock" label="Open Time & Focus: Clock" onOpen={() => onOpen("clock")}>
          <h3 id="tfd-clock-t" className="tfd-kicker">Local time{mounted && <DayNight hour={hour} />}</h3>
          <div className="tfd-bigtime" role="timer" aria-label={mounted ? `${t.hour}:${t.minute}:${t.second} ${t.period}` : "Loading local time"}>
            <span aria-hidden="true">{t.hour}:{t.minute}</span><small aria-hidden="true">:{t.second}</small>{t.period && <em aria-hidden="true">{t.period}</em>}
          </div>
          <p className="tfd-date" title={mounted ? `${formatDateLong(now)} · ${localTz.replace(/_/g, " ")}` : undefined}>{mounted ? <>{shortDate} · {tzShort} <span>{utcLabel(localTz, now)}</span></> : "\u00a0"}</p>
        </Card>

        <Card id="pomo" className="tfd-pomo" label="Open Time & Focus: Focus" onOpen={() => onOpen("focus")}>
          <h3 id="tfd-pomo-t" className="tfd-kicker"><Timer size={12} weight="fill" aria-hidden="true" />Pomodoro</h3>
          <div className="tfd-line">
            <div className="tfd-num" role="timer" aria-label={`${mmss(remainingSeconds)} remaining`}>{mmss(remainingSeconds)}</div>
            {session.status === "running"
              ? <button type="button" className="tfd-btn" onClick={pause}><Pause size={13} weight="fill" aria-hidden="true" />Pause</button>
              : <button type="button" className="tfd-btn tfd-btn-primary" onClick={() => (session.status === "paused" ? resume() : start(session.mode))}><Play size={13} weight="fill" aria-hidden="true" />{session.status === "paused" ? "Resume" : idle ? "Start" : "Start"}</button>}
          </div>
          <p className="tfd-sub">{modeLabel} · {idle ? "ready" : session.status === "paused" ? "paused" : "in progress"} · <strong>{todayEntries.length}</strong> today</p>
        </Card>

        <Card id="alarm" className="tfd-alarm" label="Open Time & Focus: Alarms" onOpen={() => onOpen("alarms")}>
          <h3 id="tfd-alarm-t" className="tfd-kicker"><BellRinging size={12} weight="fill" aria-hidden="true" />Next alarm</h3>
          {next ? (
            <>
              <div className="tfd-num">{formatAlarmTime(next.alarm.time, prefs.hour12)}</div>
              <p className="tfd-sub tfd-ellipsis"><strong>{next.alarm.label || "Alarm"}</strong> · {describeRepeat(next.alarm.days)}</p>
              <p className="tfd-sub tfd-ellipsis">{next.alarm.snoozeUntil ? "Snoozed · " : ""}rings {formatUntil(next.at - nowMs)}</p>
            </>
          ) : (
            <>
              <p className="tfd-empty">{alarms.length > 0 ? "All alarms are off." : "No alarms yet."}</p>
              <div className="tfd-row"><button type="button" className="tfd-btn tfd-btn-primary" onClick={() => setEditing(NEW_ALARM())}><Plus size={13} weight="bold" aria-hidden="true" />Add alarm</button></div>
            </>
          )}
        </Card>

        <Card id="world" className="tfd-world" label="Open Time & Focus: World Clock" onOpen={() => onOpen("world")}>
          <h3 id="tfd-world-t" className="tfd-kicker"><Globe size={12} weight="fill" aria-hidden="true" />World clock<span className="tfd-open">{cities.length === 0 ? "Add" : cities.length > shown.length ? `+${cities.length - shown.length} more` : "Open"} →</span></h3>
          {shown.length === 0 ? (
            <p className="tfd-empty">No saved cities. Add a time zone to compare times.</p>
          ) : (
            <ul className="tfd-cities">
              {shown.map((c) => {
                const ct = formatClockTime(now, c.tz, prefs.hour12, false);
                const note = dayOf(c.tz) > dayOf(localTz) ? " · +1d" : dayOf(c.tz) < dayOf(localTz) ? " · −1d" : "";
                return (
                  <li key={c.id}>
                    <DayNight hour={hourInZone(c.tz, now)} />
                    <span className="tfd-city"><strong>{c.name}</strong><small>{utcLabel(c.tz, now)}{note}</small></span>
                    <span className="tfd-ctime">{ct.hour}:{ct.minute}<small>{ct.period}</small></span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card id="today" className="tfd-today" label="Open Time & Focus: Focus statistics" onOpen={() => onOpen("focus")}>
          <h3 id="tfd-today-t" className="tfd-kicker"><Target size={12} weight="fill" aria-hidden="true" />Today&apos;s focus</h3>
          <div className="tfd-num">{minutesToday}<small> / {goal} min</small></div>
          <div className="tfd-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Daily focus goal"><span style={{ width: `${pct}%` }} /></div>
          <p className="tfd-sub">{todayEntries.length === 0 ? "No sessions yet today" : <><strong>{todayEntries.length}</strong> session{todayEntries.length === 1 ? "" : "s"} · {pct}%</>}</p>
        </Card>
      </div>
      {editing && <AlarmEditorDialog initial={editing} onClose={() => setEditing(null)} onSave={(d) => { saveAlarm(d); setEditing(null); }} />}
    </section>
  );
}
