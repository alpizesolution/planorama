import { describe, expect, it } from "vitest";
import {
  POMODORO_HISTORY_KEY,
  POMODORO_NOTIFIED_PREFIX,
  claimNotification,
  notificationKey,
  pruneNotificationKeys,
  readStoredJson,
  writeStoredJson,
} from "./storage";
import { MemoryStorage } from "./test-utils";

describe("Notification record cleanup (fix 6)", () => {
  it("removes old records, including the old key format, and keeps the current one", () => {
    const storage = new MemoryStorage();
    const keep = notificationKey("current", 4);
    storage.setItem(`${POMODORO_NOTIFIED_PREFIX}legacy-id`, "1");
    storage.setItem(notificationKey("old", 1), "1");
    storage.setItem(keep, "1");
    storage.setItem(POMODORO_HISTORY_KEY, "[]");
    storage.setItem("planorama.other", "x");
    expect(pruneNotificationKeys(storage, keep)).toBe(2);
    expect(storage.keys().sort()).toEqual([keep, "planorama.other", POMODORO_HISTORY_KEY].sort());
  });

  it("keeps the number of records bounded over many sessions", () => {
    const storage = new MemoryStorage();
    for (let index = 0; index < 200; index += 1) {
      const key = notificationKey(`s${index}`, 1);
      claimNotification(storage, key);
      pruneNotificationKeys(storage, key);
    }
    expect(storage.keys().filter((key) => key.startsWith(POMODORO_NOTIFIED_PREFIX))).toHaveLength(1);
  });

  it("claims a completion only once", () => {
    const storage = new MemoryStorage();
    const key = notificationKey("s", 1);
    expect(claimNotification(storage, key)).toBe(true);
    expect(claimNotification(storage, key)).toBe(false);
  });

  it("does nothing without storage", () => {
    expect(pruneNotificationKeys(null, null)).toBe(0);
    expect(claimNotification(null, "k")).toBe(true);
  });
});

describe("Safe storage access (fixes 5 and 6)", () => {
  it("returns false instead of throwing when storage is full", () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    expect(writeStoredJson(storage, "k", { a: 1 })).toBe(false);
  });

  it("reads invalid JSON as undefined", () => {
    const storage = new MemoryStorage();
    storage.setItem("k", "{nope");
    expect(readStoredJson(storage, "k")).toBeUndefined();
    expect(readStoredJson(storage, "missing")).toBeUndefined();
  });
});

describe("Claims that cannot be saved", () => {
  it("remember the claim in memory so a retry does not alert twice", () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const key = notificationKey("unsaved-claim", 7);
    expect(claimNotification(storage, key)).toBe(true);
    expect(claimNotification(storage, key)).toBe(false);
  });

  it("still lets a different completion alert", () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    expect(claimNotification(storage, notificationKey("unsaved-a", 1))).toBe(true);
    expect(claimNotification(storage, notificationKey("unsaved-b", 1))).toBe(true);
  });
});
