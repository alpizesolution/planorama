import { describe, expect, it } from "vitest";
import { dailyFocusMinutes, nextPomodoroMode } from "./logic";

describe("Pomodoro transition logic", () => {
  it("selects a short break after a focus session", () => {
    expect(nextPomodoroMode(1, 4, "focus")).toBe("shortBreak");
  });
  it("selects a long break at the configured threshold", () => {
    expect(nextPomodoroMode(4, 4, "focus")).toBe("longBreak");
    expect(nextPomodoroMode(6, 3, "focus")).toBe("longBreak");
  });
  it("returns focus after either break", () => {
    expect(nextPomodoroMode(4, 4, "shortBreak")).toBe("focus");
    expect(nextPomodoroMode(4, 4, "longBreak")).toBe("focus");
  });
  it("calculates daily focus minutes", () => {
    const today = new Date().toLocaleDateString("en-CA");
    expect(dailyFocusMinutes([
      { id: "a", mode: "focus", completedAt: Date.now(), durationMinutes: 25 },
      { id: "b", mode: "focus", completedAt: Date.now(), durationMinutes: 10 },
    ], today)).toBe(35);
  });
});
