"use client";

import { useState } from "react";
import { usePomodoro } from "./pomodoro-provider";

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

export function FloatingPomodoroTimer() {
  const { session, remainingSeconds, pause, resume, reset, skip } = usePomodoro();
  const [expanded, setExpanded] = useState(false);
  if (session.status === "idle") return null;
  return <aside className={`pomodoro-floating ${expanded ? "is-expanded" : ""}`} aria-label="Pomodoro timer">
    <span>{session.mode === "focus" ? "Focus" : "Break"}</span><strong>{formatTime(remainingSeconds)}</strong>
    <button type="button" onClick={session.status === "running" ? pause : resume}>{session.status === "running" ? "Pause" : "Resume"}</button>
    {expanded && <><button type="button" onClick={reset}>Reset</button><button type="button" onClick={() => window.confirm("Skip this session? It will not be counted.") && skip()}>Skip</button></>}
    <button type="button" aria-label={expanded ? "Minimize Pomodoro timer" : "Expand Pomodoro timer"} onClick={() => setExpanded((value) => !value)}>{expanded ? "−" : "+"}</button>
  </aside>;
}
