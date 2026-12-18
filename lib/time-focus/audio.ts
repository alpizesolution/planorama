import type { AlarmSound, AudioState } from "./types";
import { customSoundUrl, loadCustomSound } from "./sound-store";

export const SOUND_OPTIONS: { id: AlarmSound; label: string }[] = [
  { id: "chime", label: "Chime" },
  { id: "bell", label: "Bell" },
  { id: "beep", label: "Digital beep" },
  { id: "pulse", label: "Soft pulse" },
  { id: "custom", label: "Custom file" },
];

let ctx: AudioContext | null = null;

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  return ctx;
}

/** Browsers block audio until a user gesture. Call from any pointer/key event; safe to call repeatedly. */
export function unlockAudio(): AudioState {
  const c = audioContext();
  if (!c) return "unsupported";
  if (c.state === "suspended") void c.resume().catch(() => undefined);
  return c.state === "running" ? "running" : "blocked";
}

/** Honest audio status: only "running" means an alarm would actually be audible in this window. */
export function getAudioState(): AudioState {
  if (typeof window === "undefined") return "unsupported";
  if (!ctx) return audioContext() ? "blocked" : "unsupported";
  return ctx.state === "running" ? "running" : "blocked";
}

export function onAudioStateChange(cb: () => void): () => void {
  const c = audioContext();
  if (!c) return () => undefined;
  c.addEventListener("statechange", cb);
  return () => c.removeEventListener("statechange", cb);
}

function tone(c: AudioContext, freq: number, start: number, dur: number, type: OscillatorType, gain: number) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(c.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

/** Plays one cycle of a built-in pattern (only if audio is actually running); returns the cycle length in ms. */
function playPattern(sound: AlarmSound): number {
  const lengths: Record<string, number> = { bell: 2200, beep: 1600, pulse: 1800, chime: 2000 };
  const len = lengths[sound] ?? 2000;
  const c = audioContext();
  // Never queue notes on a suspended context: they would all burst out at once when it resumes.
  if (!c || c.state !== "running") return len;
  const t = c.currentTime + 0.02;
  switch (sound) {
    case "bell": tone(c, 880, t, 1.4, "sine", 0.25); tone(c, 1320, t, 1.0, "sine", 0.12); break;
    case "beep": [0, 0.25, 0.5].forEach((o) => tone(c, 1000, t + o, 0.15, "square", 0.08)); break;
    case "pulse": tone(c, 440, t, 0.6, "triangle", 0.2); tone(c, 554, t + 0.35, 0.6, "triangle", 0.2); break;
    default: tone(c, 659, t, 0.5, "sine", 0.22); tone(c, 784, t + 0.18, 0.5, "sine", 0.22); tone(c, 988, t + 0.36, 0.8, "sine", 0.22);
  }
  return len;
}

/** Plays a sound once (preview). Returns the audio state so the UI can say when it is blocked. */
export function previewSound(sound: AlarmSound): AudioState {
  const state = unlockAudio();
  if (sound === "custom") {
    const src = customSoundUrl();
    if (src) void new Audio(src).play().catch(() => undefined);
    return state;
  }
  if (state === "running") playPattern(sound);
  return state;
}

/** Loops a sound until the returned stop function is called. Stopping is immediate and idempotent. */
export function startAlarmLoop(sound: AlarmSound): () => void {
  let stopped = false;
  let timer: number | undefined;
  let audio: HTMLAudioElement | null = null;

  const loopBuiltIn = (pattern: AlarmSound) => {
    const run = () => {
      if (stopped) return;
      timer = window.setTimeout(run, playPattern(pattern));
    };
    run();
  };

  if (sound === "custom") {
    const begin = (url: string | null) => {
      if (stopped) return;
      if (!url) return loopBuiltIn("chime"); // custom file missing → fall back to the chime
      audio = new Audio(url);
      audio.loop = true;
      void audio.play().catch(() => undefined);
    };
    const cached = customSoundUrl();
    if (cached) begin(cached); else void loadCustomSound().then(begin);
  } else {
    loopBuiltIn(sound);
  }

  return () => {
    stopped = true;
    if (timer !== undefined) window.clearTimeout(timer);
    if (audio) { audio.pause(); audio.removeAttribute("src"); audio.load(); audio = null; }
  };
}
