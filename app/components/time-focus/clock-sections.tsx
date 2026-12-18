"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, ArrowsOut, MoonStars, Plus, SunDim, Trash, X } from "@phosphor-icons/react";
import { useNow, useTimeFocus } from "./time-focus-provider";
import { searchCities } from "@/lib/time-focus/cities";
import { formatClockTime, formatDateLong, hourInZone, isDaytime, localTimeZone, relativeOffsetLabel } from "@/lib/time-focus/logic";
import type { ClockAccent, ClockFace, ClockPrefs } from "@/lib/time-focus/types";

export function ClockReadout({ tz, prefs, size = "lg", now }: { tz?: string; prefs: ClockPrefs; size?: "sm" | "md" | "lg"; now: number }) {
  const t = formatClockTime(new Date(now), tz, prefs.hour12, prefs.showSeconds);
  return (
    <div className={`tf-digits tf-digits-${size} tf-face-${prefs.face}`} role="timer" aria-label={`${t.hour}:${t.minute}${t.second ? `:${t.second}` : ""} ${t.period}`}>
      <span aria-hidden="true">{t.hour}</span><span className="tf-colon" aria-hidden="true">:</span><span aria-hidden="true">{t.minute}</span>
      {t.second && <><span className="tf-colon tf-colon-dim" aria-hidden="true">:</span><span className="tf-seconds" aria-hidden="true">{t.second}</span></>}
      {t.period && <span className="tf-period" aria-hidden="true">{t.period}</span>}
    </div>
  );
}

const ACCENTS: { id: ClockAccent; label: string }[] = [
  { id: "pink", label: "Pink" }, { id: "blue", label: "Blue" }, { id: "lime", label: "Lime" }, { id: "yellow", label: "Yellow" }, { id: "ink", label: "Ink" },
];
const FACES: { id: ClockFace; label: string }[] = [{ id: "bold", label: "Bold" }, { id: "mono", label: "Mono" }, { id: "soft", label: "Soft" }];

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="tf-switch-row">
      <span>{label}</span>
      <input type="checkbox" role="switch" className="tf-switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function ClockSection() {
  const { prefs, updatePrefs } = useTimeFocus();
  const now = useNow(250);
  const stage = useRef<HTMLDivElement | null>(null);
  const [full, setFull] = useState(false);
  const tz = useMemo(() => localTimeZone(), []);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (stage.current?.requestFullscreen) void stage.current.requestFullscreen().catch(() => undefined);
  };

  return (
    <div className="tf-split">
      <div ref={stage} className={`tf-stage tf-accent-${prefs.accent} ${prefs.darkStage || full ? "is-dark" : ""} ${full ? "is-full" : ""}`}>
        <div className="tf-stage-top">
          <span className="tf-kicker">{tz.replace(/_/g, " ")}</span>
          <button type="button" className="tf-icon-btn" onClick={toggleFullscreen} aria-label={full ? "Exit fullscreen" : "Enter fullscreen clock"} title={full ? "Exit fullscreen (Esc)" : "Fullscreen"}>
            {full ? <X size={18} weight="bold" aria-hidden="true" /> : <ArrowsOut size={18} weight="bold" aria-hidden="true" />}
          </button>
        </div>
        <ClockReadout prefs={prefs} now={now} size="lg" />
        {prefs.showDate && <p className="tf-stage-date">{formatDateLong(new Date(now))}</p>}
      </div>

      <section className="tf-panel" aria-label="Clock appearance">
        <h3 className="tf-h3">Appearance</h3>
        <Toggle label="24-hour format" checked={!prefs.hour12} onChange={(v) => updatePrefs({ hour12: !v })} />
        <Toggle label="Show seconds" checked={prefs.showSeconds} onChange={(v) => updatePrefs({ showSeconds: v })} />
        <Toggle label="Show date" checked={prefs.showDate} onChange={(v) => updatePrefs({ showDate: v })} />
        <Toggle label="Dark clock stage" checked={prefs.darkStage} onChange={(v) => updatePrefs({ darkStage: v })} />
        <fieldset className="tf-fieldset"><legend>Typeface</legend>
          <div className="tf-seg" role="radiogroup" aria-label="Clock typeface">
            {FACES.map((f) => <button key={f.id} type="button" role="radio" aria-checked={prefs.face === f.id} className={prefs.face === f.id ? "is-on" : ""} onClick={() => updatePrefs({ face: f.id })}>{f.label}</button>)}
          </div>
        </fieldset>
        <fieldset className="tf-fieldset"><legend>Accent</legend>
          <div className="tf-swatches" role="radiogroup" aria-label="Clock accent color">
            {ACCENTS.map((a) => <button key={a.id} type="button" role="radio" aria-checked={prefs.accent === a.id} aria-label={a.label} title={a.label} className={`tf-swatch tf-sw-${a.id} ${prefs.accent === a.id ? "is-on" : ""}`} onClick={() => updatePrefs({ accent: a.id })} />)}
          </div>
        </fieldset>
        <p className="tf-note">Settings are saved on this device.</p>
      </section>
    </div>
  );
}

export function WorldSection() {
  const { cities, addCity, removeCity, moveCity, prefs } = useTimeFocus();
  const now = useNow(1000);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const localTz = useMemo(() => localTimeZone(), []);
  const results = useMemo(() => searchCities(query, cities.map((c) => c.id)), [query, cities]);
  const date = new Date(now);
  const localHour = hourInZone(localTz, date);

  return (
    <div className="tf-stack">
      <div className="tf-world-head">
        <div className="tf-search">
          <label htmlFor="tf-city-search" className="tf-label">Add a city</label>
          <input id="tf-city-search" type="search" className="tf-input" placeholder="Search city or country…" value={query} autoComplete="off"
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
            onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); if (e.key === "Enter" && results[0]) { addCity(results[0]); setQuery(""); setOpen(false); } }} />
          {open && query.trim() !== "" && (
            <ul className="tf-results" role="listbox" aria-label="City results">
              {results.length === 0 && <li className="tf-results-empty">No matching city. Try a larger nearby city.</li>}
              {results.map((c) => (
                <li key={c.id}><button type="button" role="option" aria-selected="false" onClick={() => { addCity(c); setQuery(""); setOpen(false); }}>
                  <Plus size={14} weight="bold" aria-hidden="true" /><strong>{c.name}</strong><span>{c.country}</span>
                </button></li>
              ))}
            </ul>
          )}
        </div>
        <p className="tf-note">Offsets are compared with your device time zone ({localTz.replace(/_/g, " ")}).</p>
      </div>

      <ul className="tf-city-list">
        <li className="tf-city tf-city-home">
          <div className="tf-city-name"><strong>Local</strong><span>{localTz.replace(/_/g, " ")}</span></div>
          <DayNight hour={localHour} />
          <div className="tf-city-time"><ClockReadout tz={localTz} prefs={{ ...prefs, showSeconds: false }} now={now} size="sm" /><span className="tf-city-diff">Your time</span></div>
          <span />
        </li>
        {cities.map((c, i) => {
          const hour = hourInZone(c.tz, date);
          const dayKey = (tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(date);
          const dayNote = dayKey(c.tz) > dayKey(localTz) ? " · tomorrow" : dayKey(c.tz) < dayKey(localTz) ? " · yesterday" : "";
          return (
            <li key={c.id} className="tf-city">
              <div className="tf-city-name"><strong>{c.name}</strong><span>{c.country}</span></div>
              <DayNight hour={hour} />
              <div className="tf-city-time">
                <ClockReadout tz={c.tz} prefs={{ ...prefs, showSeconds: false }} now={now} size="sm" />
                <span className="tf-city-diff">{relativeOffsetLabel(c.tz, localTz, date)}{dayNote}</span>
              </div>
              <div className="tf-row-actions">
                <button type="button" className="tf-icon-btn" onClick={() => moveCity(c.id, -1)} disabled={i === 0} aria-label={`Move ${c.name} up`}><ArrowUp size={16} weight="bold" aria-hidden="true" /></button>
                <button type="button" className="tf-icon-btn" onClick={() => moveCity(c.id, 1)} disabled={i === cities.length - 1} aria-label={`Move ${c.name} down`}><ArrowDown size={16} weight="bold" aria-hidden="true" /></button>
                <button type="button" className="tf-icon-btn tf-danger" onClick={() => removeCity(c.id)} aria-label={`Remove ${c.name}`}><Trash size={16} weight="bold" aria-hidden="true" /></button>
              </div>
            </li>
          );
        })}
      </ul>
      {cities.length === 0 && <p className="tf-empty">No cities yet. Search above to compare time zones.</p>}
    </div>
  );
}

export function DayNight({ hour }: { hour: number }) {
  const day = isDaytime(hour);
  return (
    <span className={`tf-daynight ${day ? "is-day" : "is-night"}`}>
      {day ? <SunDim size={16} weight="fill" aria-hidden="true" /> : <MoonStars size={16} weight="fill" aria-hidden="true" />}
      <span>{day ? "Daytime" : "Night"}</span>
    </span>
  );
}
