import { describe, expect, it } from "vitest";
import { hasWebLocks, parseStoredJson } from "./coordination";

describe("Pomodoro coordination helpers", () => {
  it("detects Web Locks support", () => {
    expect(hasWebLocks({ request: async () => undefined })).toBe(true);
    expect(hasWebLocks(undefined)).toBe(false);
  });
  it("recovers from malformed stored JSON", () => {
    expect(parseStoredJson("{bad", { value: 1 })).toEqual({ value: 1 });
    expect(parseStoredJson(JSON.stringify({ value: 2 }), { value: 1 })).toEqual({ value: 2 });
  });
});
