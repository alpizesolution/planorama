import { describe, expect, it, vi } from "vitest";
import { createCompletionSound, notifyCompletion, type AudioContextLike } from "./alerts";

describe("Completion notification (fix 1)", () => {
  it("does not throw when the browser refuses the Notification constructor (Android Chrome)", () => {
    const IllegalNotification = Object.assign(function IllegalNotification() {
      throw new TypeError("Failed to construct 'Notification': Illegal constructor.");
    }, { permission: "granted" }) as unknown as Parameters<typeof notifyCompletion>[1];
    const warn = vi.fn();
    expect(() => notifyCompletion("focus", IllegalNotification, warn)).not.toThrow();
    expect(notifyCompletion("focus", IllegalNotification, warn)).toBe(false);
    expect(warn).toHaveBeenCalled();
  });

  it("does nothing when notifications are missing or not allowed", () => {
    expect(notifyCompletion("focus", undefined)).toBe(false);
    const Denied = Object.assign(vi.fn(), { permission: "denied" }) as unknown as Parameters<typeof notifyCompletion>[1];
    expect(notifyCompletion("focus", Denied)).toBe(false);
  });

  it("shows the notification when allowed", () => {
    const created: unknown[] = [];
    class Allowed {
      static permission = "granted";
      constructor(title: string, options?: { body?: string }) {
        created.push({ title, options });
      }
    }
    expect(notifyCompletion("shortBreak", Allowed)).toBe(true);
    expect(created).toEqual([{ title: "Pomodoro session complete", options: { body: "Break complete." } }]);
  });
});

function fakeContext(state = "running") {
  const oscillators: Array<{ started: boolean; stoppedAt?: number }> = [];
  const context: AudioContextLike & { resumed: number; oscillators: typeof oscillators } = {
    state,
    currentTime: 10,
    destination: {},
    resumed: 0,
    oscillators,
    resume: async () => {
      context.resumed += 1;
      context.state = "running";
    },
    close: async () => undefined,
    createOscillator() {
      const oscillator = { started: false, stoppedAt: undefined as number | undefined };
      oscillators.push(oscillator);
      return {
        connect: () => undefined,
        frequency: { value: 0 },
        start: () => {
          oscillator.started = true;
        },
        stop: (when?: number) => {
          oscillator.stoppedAt = when;
        },
      };
    },
  };
  return context;
}

describe("Completion sound (fixes 1 and 4)", () => {
  it("reuses one audio context for every completion", () => {
    const context = fakeContext();
    const factory = vi.fn(() => context);
    const sound = createCompletionSound(factory);
    expect(sound.play()).toBe(true);
    expect(sound.play()).toBe(true);
    expect(factory).toHaveBeenCalledOnce();
    expect(context.oscillators).toHaveLength(2);
  });

  it("resumes a suspended context when primed by a user action", () => {
    const context = fakeContext("suspended");
    const sound = createCompletionSound(() => context);
    sound.prime();
    expect(context.resumed).toBe(1);
  });

  it("never throws when audio is unavailable or broken", () => {
    expect(createCompletionSound(() => null).play()).toBe(false);
    const broken = createCompletionSound(() => {
      throw new Error("no audio");
    });
    expect(() => broken.prime()).not.toThrow();
    expect(broken.play()).toBe(false);
  });
});
