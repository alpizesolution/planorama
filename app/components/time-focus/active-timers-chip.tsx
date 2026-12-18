"use client";

import { useEffect, useRef, useState } from "react";
import { Hourglass, Pause, Play } from "@phosphor-icons/react";
import { useNow, useTimeFocus } from "./time-focus-provider";
import { usePomodoro } from "@/app/components/pomodoro/pomodoro-provider";
import { formatCountdown, formatStopwatch, stopwatchElapsed, timerRemaining } from "@/lib/time-focus/logic";

/** Header shortcut listing everything currently running; hidden when idle. */
export function ActiveTimersChip({ onOpen }: { onOpen: () => void }) {
  const { timers, stopwatch, pauseTimer, startTimer, swPause, swStart } = useTimeFocus();
  const { session, remainingSeconds, pause, resume } = usePomodoro();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const running = timers.filter((t) => t.status === "running");
  const paused = timers.filter((t) => t.status === "paused");
  const swActive = stopwatch.status !== "idle";
  const pomActive = session.status !== "idle";
  const count = running.length + paused.length + (swActive ? 1 : 0) + (pomActive ? 1 : 0);
  const now = useNow(count > 0 ? 500 : 5000);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  if (count === 0) return null;
  const soonest = running.length ? Math.min(...running.map((t) => timerRemaining(t, now))) : null;
  const summary = soonest != null ? formatCountdown(soonest) : pomActive ? `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, "0")}` : swActive ? formatStopwatch(stopwatchElapsed(stopwatch, now)).slice(0, -3) : "Paused";
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="tf-chip-wrap" ref={ref}>
      <button type="button" className="tf-header-chip" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen((v) => !v)} aria-label={`${count} active timer${count > 1 ? "s" : ""}, next ${summary}`}>
        <Hourglass size={15} weight="bold" aria-hidden="true" /><span className="tf-header-chip-time">{summary}</span><span className="tf-header-chip-count" data-solo={count === 1}>{count}</span>
      </button>
      {open && (
        <div className="tf-popover" role="dialog" aria-label="Active timers">
          <ul>
            {pomActive && <li><span>Pomodoro · {session.mode === "focus" ? "Focus" : "Break"}</span><strong>{mm(remainingSeconds)}</strong>
              <button type="button" className="tf-icon-btn" aria-label={session.status === "running" ? "Pause Pomodoro" : "Resume Pomodoro"} onClick={session.status === "running" ? pause : resume}>{session.status === "running" ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />}</button></li>}
            {swActive && <li><span>Stopwatch</span><strong>{formatStopwatch(stopwatchElapsed(stopwatch, now)).slice(0, -3)}</strong>
              <button type="button" className="tf-icon-btn" aria-label={stopwatch.status === "running" ? "Pause stopwatch" : "Resume stopwatch"} onClick={stopwatch.status === "running" ? swPause : swStart}>{stopwatch.status === "running" ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />}</button></li>}
            {[...running, ...paused].map((t) => <li key={t.id}><span>{t.name}</span><strong>{formatCountdown(timerRemaining(t, now))}</strong>
              <button type="button" className="tf-icon-btn" aria-label={t.status === "running" ? `Pause ${t.name}` : `Resume ${t.name}`} onClick={() => (t.status === "running" ? pauseTimer(t.id) : startTimer(t.id))}>{t.status === "running" ? <Pause size={14} weight="fill" /> : <Play size={14} weight="fill" />}</button></li>)}
          </ul>
          <button type="button" className="tf-btn tf-btn-block" onClick={() => { setOpen(false); onOpen(); }}>Open Time &amp; Focus</button>
        </div>
      )}
    </div>
  );
}
