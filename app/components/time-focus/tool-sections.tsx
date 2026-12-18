"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BellRinging, Flag, Pause, PencilSimple, Play, Plus, SpeakerHigh, Trash, ArrowCounterClockwise, WarningCircle } from "@phosphor-icons/react";
import { useDialogFocus } from "./use-dialog-focus";
import { useNow, useTimeFocus } from "./time-focus-provider";
import {
  DAY_LETTERS, DAY_NAMES, buildLapRows, describeRepeat, formatAgo, formatAlarmTime, formatCountdown, formatStopwatch, formatUntil,
  nextOccurrence, parseTime, stopwatchElapsed, timerRemaining,
} from "@/lib/time-focus/logic";
import { SOUND_OPTIONS, previewSound } from "@/lib/time-focus/audio";
import { MAX_CUSTOM_SOUND_BYTES, customSoundUrl, loadCustomSound, saveCustomSound } from "@/lib/time-focus/sound-store";
import type { Alarm, AlarmSound } from "@/lib/time-focus/types";

export function SoundPicker({ id, value, onChange }: { id: string; value: AlarmSound; onChange: (s: AlarmSound) => void }) {
  const [error, setError] = useState("");
  const [hasCustom, setHasCustom] = useState(() => customSoundUrl() !== null);
  const [previewNote, setPreviewNote] = useState("");
  useEffect(() => { void loadCustomSound().then((u) => setHasCustom(u !== null)); }, []);
  return (
    <div className="tf-field">
      <label htmlFor={id} className="tf-label">Sound</label>
      <div className="tf-inline">
        <select id={id} className="tf-input" value={value} onChange={(e) => onChange(e.target.value as AlarmSound)}>
          {SOUND_OPTIONS.map((o) => <option key={o.id} value={o.id} disabled={o.id === "custom" && !hasCustom}>{o.label}{o.id === "custom" && !hasCustom ? " (upload below)" : ""}</option>)}
        </select>
        <button type="button" className="tf-icon-btn" onClick={() => setPreviewNote(previewSound(value) === "running" || value === "custom" ? "" : "Preview is silent: your browser blocks audio until you click on the page, then try again.")} aria-label="Preview sound"><SpeakerHigh size={18} weight="bold" aria-hidden="true" /></button>
      </div>
      {previewNote && <span className="tf-note" role="status">{previewNote}</span>}
      <label className="tf-file">
        <span>Upload custom sound</span>
        <input type="file" accept="audio/*" onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const r = await saveCustomSound(f);
          if (r.ok) { setHasCustom(true); setError(""); onChange("custom"); } else setError(r.error);
          e.target.value = "";
        }} />
      </label>
      <span className="tf-note">Max {Math.round(MAX_CUSTOM_SOUND_BYTES / 1024 / 1024)} MB, stored in this browser&apos;s IndexedDB (not in planner storage).</span>
      {error && <span className="tf-error" role="alert">{error}</span>}
    </div>
  );
}

/* ------------------------------ Alarms ------------------------------ */

export type AlarmDraft = Omit<Alarm, "id"> & { id?: string };
export const NEW_ALARM = (): AlarmDraft => ({ label: "", time: "07:00", days: [], enabled: true, sound: "chime", snoozeMinutes: 5 });
const draftKey = (d: AlarmDraft) => JSON.stringify([d.id, d.label.trim(), d.time, d.days, d.sound, d.snoozeMinutes]);

/** The full alarm editor (also used by the header Widgets Panel). Focus trap, restore and unsaved-edit guard included. */
export function AlarmEditorDialog({ initial, onSave, onClose }: { initial: AlarmDraft; onSave: (d: AlarmDraft) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<AlarmDraft>(initial);
  const [error, setError] = useState("");
  const initialKey = useRef(draftKey(initial)).current;
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const requestClose = useCallback(() => {
    // Never discard unsaved edits by accident (Escape, backdrop click or Cancel). Prompt outside any state updater.
    if (draftKey(draftRef.current) !== initialKey && !window.confirm("Discard your unsaved changes to this alarm?")) return;
    onClose();
  }, [initialKey, onClose]);
  useDialogFocus(dialogRef, true, requestClose);
  const submit = () => {
    if (!parseTime(draft.time)) { setError("Enter a valid time."); return; }
    onSave({ ...draft, label: draft.label.trim() });
  };
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="tf tf-portal"><div className="tf-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) requestClose(); }}>
              <div className="tf-modal" role="dialog" aria-modal="true" aria-labelledby="tf-alarm-title" ref={dialogRef} tabIndex={-1}>
                <h3 id="tf-alarm-title" className="tf-h3 tf-modal-title">{draft.id ? "Edit alarm" : "New alarm"}</h3>
                <div className="tf-modal-body">
                <div className="tf-field"><label htmlFor="tf-al-time" className="tf-label">Time</label>
                  <input id="tf-al-time" type="time" className="tf-input tf-input-time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} aria-invalid={Boolean(error)} /></div>
                <div className="tf-field"><label htmlFor="tf-al-label" className="tf-label">Label</label>
                  <input id="tf-al-label" type="text" className="tf-input" maxLength={60} placeholder="e.g. Stand-up meeting" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></div>
                <fieldset className="tf-fieldset"><legend>Repeat <span className="tf-note">({describeRepeat(draft.days)})</span></legend>
                  <div className="tf-days">
                    {DAY_LETTERS.map((l, d) => (
                      <button key={d} type="button" aria-pressed={draft.days.includes(d)} aria-label={DAY_NAMES[d]} className={draft.days.includes(d) ? "is-on" : ""}
                        onClick={() => setDraft({ ...draft, days: draft.days.includes(d) ? draft.days.filter((x) => x !== d) : [...draft.days, d].sort() })}>{l}</button>
                    ))}
                  </div>
                </fieldset>
                <div className="tf-field"><label htmlFor="tf-al-snooze" className="tf-label">Snooze length</label>
                  <select id="tf-al-snooze" className="tf-input" value={draft.snoozeMinutes} onChange={(e) => setDraft({ ...draft, snoozeMinutes: Number(e.target.value) })}>
                    {[1, 5, 10, 15, 30].map((m) => <option key={m} value={m}>{m} minute{m > 1 ? "s" : ""}</option>)}
                  </select></div>
                <SoundPicker id="tf-al-sound" value={draft.sound} onChange={(sound) => setDraft({ ...draft, sound })} />
                {error && <p className="tf-error" role="alert">{error}</p>}
                </div>
                <div className="tf-modal-actions">
                  <button type="button" className="tf-btn" onClick={requestClose}>Cancel</button>
                  <button type="button" className="tf-btn tf-btn-primary" onClick={submit}>Save alarm</button>
                </div>
              </div>
            </div>
            </div>,
    document.body,
  );
}

export function AlarmsSection() {
  const { alarms, saveAlarm, deleteAlarm, toggleAlarm, dismissMissed, rescheduleMissed, prefs, notificationPermission, requestNotificationPermission, audioState, enableSound } = useTimeFocus();
  const now = useNow(1000);
  const [editing, setEditing] = useState<AlarmDraft | null>(null);
  const openEditor = (d: AlarmDraft) => setEditing(d);

  const sorted = useMemo(() => [...alarms].sort((a, b) => a.time.localeCompare(b.time)), [alarms]);
  const missed = sorted.filter((a) => a.missedOccurrence != null);
  return (
    <div className="tf-stack">
      <div className="tf-toolbar">
        <button type="button" className="tf-btn tf-btn-primary" onClick={() => openEditor(NEW_ALARM())}><Plus size={16} weight="bold" aria-hidden="true" />New alarm</button>
        {notificationPermission === "default" && <button type="button" className="tf-btn" onClick={() => void requestNotificationPermission()}><BellRinging size={16} weight="bold" aria-hidden="true" />Enable browser notifications</button>}
        {notificationPermission === "denied" && <span className="tf-note">Notifications are blocked in your browser settings. Alarms still show on screen.</span>}
      </div>

      <div className={`tf-status ${audioState === "running" ? "is-ok" : "is-warn"}`} role="status">
        <WarningCircle size={18} weight="fill" aria-hidden="true" />
        {audioState === "running"
          ? <span><strong>Sound is on</strong> for this window.</span>
          : audioState === "unsupported"
            ? <span><strong>This browser can&apos;t play alarm sounds.</strong> Alarms will only show on screen.</span>
            : <span><strong>Sound is off until you interact with the page.</strong> Browsers block audio until a click or key press. <button type="button" className="tf-link-btn" onClick={enableSound}>Enable sound</button></span>}
      </div>
      <p className="tf-callout">Alarms ring only while Planorama is open in a browser tab or window on this device. They cannot wake a closed browser or a sleeping computer. A background tab can be delayed by up to about a minute by the browser. If a window was closed at alarm time, the alarm is shown below as <em>missed</em>; it is never silently moved to another day.</p>

      {missed.length > 0 && (
        <section className="tf-missed" aria-label="Missed alarms">
          <h3 className="tf-h3">Missed while Planorama was closed</h3>
          <ul className="tf-alarm-list">
            {missed.map((a) => (
              <li key={a.id} className="tf-alarm is-missed">
                <div className="tf-alarm-time">{formatAlarmTime(a.time, prefs.hour12)}</div>
                <div className="tf-alarm-meta">
                  <strong>{a.label || "Alarm"}</strong>
                  <span>Missed {formatAgo(now - (a.missedOccurrence ?? now))} · {describeRepeat(a.days)}{a.days.length === 0 ? " · now off" : " · still scheduled"}</span>
                </div>
                <div className="tf-row-actions">
                  {a.days.length === 0 && <button type="button" className="tf-btn" onClick={() => rescheduleMissed(a.id)}>Ring again tomorrow</button>}
                  <button type="button" className="tf-btn" onClick={() => dismissMissed(a.id)}>Dismiss</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sorted.length === 0 ? (
        <div className="tf-empty-card"><BellRinging size={28} weight="duotone" aria-hidden="true" /><strong>No alarms yet</strong><span>Create one for a wake-up, a meeting, or a daily check-in.</span></div>
      ) : (
        <ul className="tf-alarm-list">
          {sorted.map((a) => {
            const next = a.enabled ? nextOccurrence(a, now) : null;
            return (
              <li key={a.id} className={`tf-alarm ${a.enabled ? "" : "is-off"}`}>
                <div className="tf-alarm-time">{formatAlarmTime(a.time, prefs.hour12)}</div>
                <div className="tf-alarm-meta">
                  <strong>{a.label || "Alarm"}</strong>
                  <span>{describeRepeat(a.days)}{a.snoozeUntil ? " · snoozed" : next ? ` · rings ${formatUntil(next - now)}` : " · off"}</span>
                </div>
                <div className="tf-row-actions">
                  <input type="checkbox" role="switch" className="tf-switch" checked={a.enabled} onChange={() => toggleAlarm(a.id)} aria-label={`${a.label || "Alarm"} at ${formatAlarmTime(a.time, prefs.hour12)}`} />
                  <button type="button" className="tf-icon-btn" onClick={() => openEditor({ ...a })} aria-label={`Edit ${a.label || "alarm"}`}><PencilSimple size={16} weight="bold" aria-hidden="true" /></button>
                  <button type="button" className="tf-icon-btn tf-danger" onClick={() => deleteAlarm(a.id)} aria-label={`Delete ${a.label || "alarm"}`}><Trash size={16} weight="bold" aria-hidden="true" /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && <AlarmEditorDialog initial={editing} onClose={() => setEditing(null)} onSave={(d) => { saveAlarm(d); setEditing(null); }} />}
    </div>
  );
}

/* ----------------------------- Stopwatch ----------------------------- */

export function StopwatchSection() {
  const { stopwatch, swStart, swPause, swReset, swLap } = useTimeFocus();
  const now = useNow(stopwatch.status === "running" ? 33 : 500);
  const elapsed = stopwatchElapsed(stopwatch, now);
  const { rows, fastest, slowest } = useMemo(() => buildLapRows(stopwatch.laps), [stopwatch.laps]);
  return (
    <div className="tf-split">
      <div className="tf-stage tf-stopwatch">
        <span className="tf-kicker">{stopwatch.status === "running" ? "RUNNING" : stopwatch.status === "paused" ? "PAUSED" : "READY"}</span>
        <div className="tf-bigtime" role="timer" aria-label={`Stopwatch ${formatStopwatch(elapsed)}`}>{formatStopwatch(elapsed)}</div>
        <div className="tf-controls">
          {stopwatch.status === "running"
            ? <button type="button" className="tf-btn tf-btn-lg" onClick={swPause}><Pause size={20} weight="fill" aria-hidden="true" />Pause</button>
            : <button type="button" className="tf-btn tf-btn-primary tf-btn-lg" onClick={swStart}><Play size={20} weight="fill" aria-hidden="true" />{stopwatch.status === "paused" ? "Resume" : "Start"}</button>}
          <button type="button" className="tf-btn tf-btn-lg" onClick={swLap} disabled={stopwatch.status !== "running"}><Flag size={20} weight="bold" aria-hidden="true" />Lap</button>
          <button type="button" className="tf-btn tf-btn-lg" onClick={swReset} disabled={stopwatch.status === "idle" && elapsed === 0}><ArrowCounterClockwise size={20} weight="bold" aria-hidden="true" />Reset</button>
        </div>
      </div>
      <section className="tf-panel" aria-label="Lap history">
        <h3 className="tf-h3">Laps {rows.length > 0 && <span className="tf-count">{rows.length}</span>}</h3>
        {rows.length === 0 ? <p className="tf-empty">Start the stopwatch, then press Lap to record splits.</p> : (
          <div className="tf-table-wrap"><table className="tf-table">
            <thead><tr><th scope="col">Lap</th><th scope="col">Split</th><th scope="col">Total</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.number} className={r.number === fastest ? "is-fast" : r.number === slowest ? "is-slow" : ""}>
                <th scope="row">{r.number}{r.number === fastest && <em> fastest</em>}{r.number === slowest && <em> slowest</em>}</th>
                <td>{formatStopwatch(r.split)}</td><td>{formatStopwatch(r.total)}</td>
              </tr>))}
            </tbody></table></div>
        )}
      </section>
    </div>
  );
}

/* ------------------------------ Timers ------------------------------ */

const PRESETS = [{ label: "1 min", ms: 60_000 }, { label: "5 min", ms: 300_000 }, { label: "10 min", ms: 600_000 }, { label: "15 min", ms: 900_000 }, { label: "30 min", ms: 1_800_000 }, { label: "1 hr", ms: 3_600_000 }];

export function TimersSection() {
  const { timers, addTimer, startTimer, pauseTimer, resetTimer, deleteTimer } = useTimeFocus();
  const hasRunning = timers.some((t) => t.status === "running");
  const now = useNow(hasRunning ? 200 : 1000);
  const [name, setName] = useState("");
  const [h, setH] = useState("0");
  const [m, setM] = useState("5");
  const [s, setS] = useState("0");
  const [sound, setSound] = useState<AlarmSound>("chime");
  const [error, setError] = useState("");

  const create = (ms?: number, label?: string) => {
    const duration = ms ?? ((Number(h) || 0) * 3600 + (Number(m) || 0) * 60 + (Number(s) || 0)) * 1000;
    if (duration < 1000) { setError("Set a duration of at least 1 second."); return; }
    if (duration > 99 * 3600 * 1000) { setError("Maximum duration is 99 hours."); return; }
    setError("");
    addTimer((label ?? name).trim() || `Timer ${formatCountdown(duration)}`, duration, sound);
    if (ms === undefined) setName("");
  };

  return (
    <div className="tf-stack">
      <section className="tf-panel tf-new-timer" aria-label="Create a timer">
        <h3 className="tf-h3">New timer</h3>
        <div className="tf-presets" role="group" aria-label="Quick presets">{PRESETS.map((p) => <button key={p.label} type="button" className="tf-chip" onClick={() => create(p.ms, p.label)}>{p.label}</button>)}</div>
        <div className="tf-timer-form">
          <div className="tf-field tf-grow"><label htmlFor="tf-tm-name" className="tf-label">Name</label><input id="tf-tm-name" className="tf-input" maxLength={40} placeholder="e.g. Tea, Laundry, Break" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="tf-hms">
            {([["Hours", h, setH, 99], ["Min", m, setM, 59], ["Sec", s, setS, 59]] as const).map(([lbl, val, set, max]) => (
              <div className="tf-field" key={lbl}><label className="tf-label" htmlFor={`tf-tm-${lbl}`}>{lbl}</label>
                <input id={`tf-tm-${lbl}`} className="tf-input tf-input-num" type="number" inputMode="numeric" min={0} max={max} value={val} onChange={(e) => set(e.target.value)} /></div>
            ))}
          </div>
          <SoundPicker id="tf-tm-sound" value={sound} onChange={setSound} />
          <button type="button" className="tf-btn tf-btn-primary" onClick={() => create()}><Plus size={16} weight="bold" aria-hidden="true" />Add timer</button>
        </div>
        {error && <p className="tf-error" role="alert">{error}</p>}
      </section>

      {timers.length === 0 ? (
        <div className="tf-empty-card"><span>Add as many timers as you need. They run independently.</span></div>
      ) : (
        <ul className="tf-timer-grid">
          {timers.map((t) => {
            const remaining = timerRemaining(t, now);
            const pct = t.durationMs ? Math.max(0, Math.min(100, (remaining / t.durationMs) * 100)) : 0;
            return (
              <li key={t.id} className={`tf-timer is-${t.status}`}>
                <div className="tf-timer-top"><strong>{t.name}</strong>
                  <button type="button" className="tf-icon-btn tf-danger" onClick={() => deleteTimer(t.id)} aria-label={`Delete timer ${t.name}`}><Trash size={16} weight="bold" aria-hidden="true" /></button></div>
                <div className="tf-timer-time" role="timer" aria-label={`${t.name}: ${formatCountdown(remaining)} remaining`}>{t.status === "done" ? "Done" : formatCountdown(remaining)}</div>
                {t.status === "done" && t.finishedAt != null && <span className="tf-note tf-center">Finished {formatAgo(now - t.finishedAt)}</span>}
                <div className="tf-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
                <div className="tf-controls">
                  {t.status === "running"
                    ? <button type="button" className="tf-btn" onClick={() => pauseTimer(t.id)}><Pause size={16} weight="fill" aria-hidden="true" />Pause</button>
                    : <button type="button" className="tf-btn tf-btn-primary" onClick={() => startTimer(t.id)}><Play size={16} weight="fill" aria-hidden="true" />{t.status === "paused" ? "Resume" : t.status === "done" ? "Restart" : "Start"}</button>}
                  <button type="button" className="tf-btn" onClick={() => resetTimer(t.id)} disabled={t.status === "idle"}><ArrowCounterClockwise size={16} weight="bold" aria-hidden="true" />Reset</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="tf-callout">Timers keep exact time even if the tab is in the background, and ring when you return or while the tab is open. They cannot ring if the browser is fully closed.</p>
    </div>
  );
}
