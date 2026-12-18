"use client";

import { useCallback, useRef, useState } from "react";
import { CalendarBlank, Pause, Timer } from "@phosphor-icons/react";
import { usePomodoro } from "@/app/components/pomodoro/pomodoro-provider";
import { useNowSafe } from "@/app/components/time-focus/time-focus-provider";
import { WidgetsPanel, type WidgetsTarget } from "@/app/components/time-focus/widgets-panel";
import type { PlannerTask } from "@/lib/schedule/types";

interface HeaderDateTimeProps {
  onPickToday: () => void;
  /** Opens the full Time & Focus page on a tab (used by the panel's "Open" links). */
  onOpenTimeFocus: (tab: WidgetsTarget) => void;
  tasks: PlannerTask[];
}

/**
 * Compact header information: today's date + live time, with a Pomodoro shortcut right beside it.
 * Display only — the Pomodoro button just navigates; the existing Pomodoro engine is untouched.
 */
export function HeaderDateTime({ onPickToday, onOpenTimeFocus, tasks }: HeaderDateTimeProps) {
  const nowMs = useNowSafe(1000);
  const now = new Date(nowMs ?? 0);
  const mounted = nowMs !== null;
  const [open, setOpen] = useState(false);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const close = useCallback(() => setOpen(false), []);
  const { session, remainingSeconds } = usePomodoro();
  const running = session.status === "running";
  const active = session.status !== "idle";
  const mm = String(Math.floor(remainingSeconds / 60)).padStart(2, "0");
  const ss = String(remainingSeconds % 60).padStart(2, "0");
  const modeLabel = session.mode === "focus" ? "Focus" : "Break";
  const clusterRef = useRef<HTMLDivElement | null>(null);
  const date = mounted ? now.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" }) : "";
  const time = mounted ? now.toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }) : "--:--";
  const compactDate = mounted ? now.toLocaleDateString("en", { month: "short", day: "numeric" }) : "";

  return (
    <div className={`header-clock-group${active ? " has-pomo" : ""}`}>
      <div
        className="date-chip"
        role="button"
        tabIndex={0}
        title="Jump to today"
        aria-label={mounted ? `Today is ${date}, ${time}. Jump to today` : "Jump to today"}
        onClick={onPickToday}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPickToday(); }
        }}
      >
        <span className="date-dot" aria-hidden="true" />
        <span className="date-chip-full">{date}</span>
        <span className="date-chip-compact"><CalendarBlank size={14} weight="bold" /><span>{compactDate}</span></span>
        <span className="date-chip-time" aria-hidden="true">{time}</span>
      </div>
      <div className="header-pomo-cluster" ref={clusterRef}>
        <button
          ref={btnRef}
          type="button"
          className={`header-pomodoro-btn${running ? " is-running" : ""}${open ? " is-open" : ""}`}
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls="tf-widgets-panel"
          aria-label={running ? "Quick widgets: world clock, alarm and Pomodoro (Pomodoro running)" : "Quick widgets: world clock, alarm and Pomodoro"}
          title="Widgets: world clock, alarm, Pomodoro"
        >
          <Timer size={18} weight="bold" aria-hidden="true" />
          {running && <span className="header-pomodoro-dot" aria-hidden="true" />}
        </button>
        {active && (
          <button
            type="button"
            className={`header-pomo-pill mode-${session.mode}${running ? "" : " is-paused"}`}
            onClick={() => setOpen((v) => !v)}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls="tf-widgets-panel"
            aria-label={`Pomodoro ${modeLabel}${running ? "" : ", paused"}: ${mm}:${ss} remaining. Open quick widgets`}
            title={`Pomodoro ${modeLabel}${running ? "" : " (paused)"}`}
          >
            {!running && <Pause size={12} weight="fill" aria-hidden="true" />}
            <span className="header-pomo-pill-time" aria-hidden="true">{mm}:{ss}</span>
          </button>
        )}
      </div>
      <WidgetsPanel open={open} onClose={close} anchorRef={btnRef} ignoreRef={clusterRef} tasks={tasks} onOpenFull={(t) => { setOpen(false); onOpenTimeFocus(t); }} />
    </div>
  );
}
