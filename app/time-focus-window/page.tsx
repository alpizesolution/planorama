"use client";

import { useEffect, useState } from "react";
import "@/app/components/time-focus/time-focus.css";
import { TimeFocusProvider, useNow, useTimeFocus } from "@/app/components/time-focus/time-focus-provider";
import { ClockReadout } from "@/app/components/time-focus/clock-sections";
import { StopwatchSection, TimersSection } from "@/app/components/time-focus/tool-sections";
import { formatDateLong, localTimeZone } from "@/lib/time-focus/logic";

function PopClock() {
  const { prefs } = useTimeFocus();
  const now = useNow(250);
  return (
    <div className={`tf-stage tf-accent-${prefs.accent} ${prefs.darkStage ? "is-dark" : ""} tf-pop-stage`}>
      <span className="tf-kicker">{localTimeZone().replace(/_/g, " ")}</span>
      <ClockReadout prefs={prefs} now={now} size="lg" />
      <p className="tf-stage-date">{formatDateLong(new Date(now))}</p>
    </div>
  );
}

function Content() {
  // Read the mode after mount so server HTML and the first client render match (state is local-only).
  const [mode, setMode] = useState<string | null | undefined>(undefined);
  useEffect(() => setMode(new URLSearchParams(window.location.search).get("mode")), []);
  if (mode === undefined) return null;
  return <main className="tf tf-pop" aria-label="Planorama clock window">
    {mode === "timers" ? <TimersSection /> : mode === "stopwatch" ? <StopwatchSection /> : <PopClock />}
  </main>;
}

/** Stand-alone window. State syncs with the main tab via storage events; ring events are claimed once across windows. */
export default function TimeFocusWindowPage() {
  return <TimeFocusProvider><Content /></TimeFocusProvider>;
}
