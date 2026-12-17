import type { PomodoroMode } from "./types";

type NotificationConstructorLike = {
  new (title: string, options?: { body?: string }): unknown;
  permission?: string;
};

export interface AudioContextLike {
  state?: string;
  currentTime: number;
  destination: unknown;
  resume?: () => Promise<void>;
  close?: () => Promise<void>;
  createOscillator(): {
    connect(destination: unknown): unknown;
    frequency: { value: number };
    start(when?: number): void;
    stop(when?: number): void;
  };
}

function globalNotification(): NotificationConstructorLike | undefined {
  const value = (globalThis as { Notification?: unknown }).Notification;
  return typeof value === "function" ? value as NotificationConstructorLike : undefined;
}

/**
 * Show the completion notification. Never throws: some browsers (Android Chrome
 * without a service worker) expose Notification but throw from its constructor.
 * Returns true when a notification was shown.
 */
export function notifyCompletion(
  completedMode: PomodoroMode,
  NotificationImpl: NotificationConstructorLike | undefined = globalNotification(),
  warn: (message: string, error?: unknown) => void = (message, error) => console.warn(message, error)
): boolean {
  try {
    if (typeof NotificationImpl !== "function" || NotificationImpl.permission !== "granted") return false;
    new NotificationImpl("Pomodoro session complete", {
      body: completedMode === "focus" ? "Focus session complete." : "Break complete.",
    });
    return true;
  } catch (error) {
    warn("Planorama Pomodoro: the browser refused the completion notification.", error);
    return false;
  }
}

function defaultAudioContext(): AudioContextLike | null {
  const scope = globalThis as { AudioContext?: new () => AudioContextLike; webkitAudioContext?: new () => AudioContextLike };
  const Constructor = scope.AudioContext ?? scope.webkitAudioContext;
  return Constructor ? new Constructor() : null;
}

export interface CompletionSound {
  /** Call from a user action (Start, Resume, turning sound on) so the browser lets the tab play sound later. */
  prime(): void;
  /** Play the completion beep. Never throws; returns true when it was started. */
  play(): boolean;
  dispose(): void;
}

/** One audio context per tab, reused for every completion instead of a new one each time. */
export function createCompletionSound(createContext: () => AudioContextLike | null = defaultAudioContext): CompletionSound {
  let context: AudioContextLike | null = null;
  const ensure = () => {
    if (!context) context = createContext();
    return context;
  };
  const resumeIfSuspended = (target: AudioContextLike) => {
    if (target.state === "suspended" && typeof target.resume === "function") {
      void target.resume().catch(() => undefined);
    }
  };
  return {
    prime() {
      try {
        const target = ensure();
        if (target) resumeIfSuspended(target);
      } catch {
        // Sound is optional.
      }
    },
    play() {
      try {
        const target = ensure();
        if (!target) return false;
        resumeIfSuspended(target);
        const oscillator = target.createOscillator();
        oscillator.connect(target.destination);
        oscillator.frequency.value = 660;
        oscillator.start();
        oscillator.stop(target.currentTime + 0.12);
        return true;
      } catch {
        return false;
      }
    },
    dispose() {
      const target = context;
      context = null;
      try {
        if (target && typeof target.close === "function") void target.close().catch(() => undefined);
      } catch {
        // Ignore.
      }
    },
  };
}
