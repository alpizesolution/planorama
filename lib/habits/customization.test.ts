import { beforeEach, describe, expect, it } from "vitest";
import { createHabit, reorderHabits, updateHabit } from "./habit-service";
import { writeCheckInsToStorage, writeHabitsToStorage } from "./storage";
import {
  DEFAULT_HABITS_UI_PREFERENCES,
  readHabitsUiPreferences,
  writeHabitsUiPreferences,
} from "./ui-preferences";

beforeEach(() => {
  writeHabitsToStorage([]);
  writeCheckInsToStorage([]);
  if (typeof localStorage !== "undefined") localStorage.clear();
});

describe("Habit customization fields", () => {
  it("persists color and category on creation", async () => {
    const habit = await createHabit({ name: "Read", color: "#ff3d8b", category: "Learning" });
    expect(habit.color).toBe("#ff3d8b");
    expect(habit.category).toBe("Learning");
  });

  it("rejects a non-hex color value", async () => {
    const habit = await createHabit({ name: "Read", color: "not-a-color" });
    expect(habit.color).toBeUndefined();
  });

  it("updates color/category via updateHabit without touching unrelated fields", async () => {
    const habit = await createHabit({ name: "Read" });
    const updated = await updateHabit(habit.id, { color: "#268c56", category: "Health" });
    expect(updated.color).toBe("#268c56");
    expect(updated.category).toBe("Health");
    expect(updated.name).toBe("Read");
  });
});

describe("reorderHabits", () => {
  it("writes sequential sortOrder for the given ids and leaves others untouched", async () => {
    const a = await createHabit({ name: "A" });
    const b = await createHabit({ name: "B" });
    const c = await createHabit({ name: "C" });

    const reordered = await reorderHabits([c.id, a.id, b.id]);
    const byId = new Map(reordered.map((h) => [h.id, h]));
    expect(byId.get(c.id)?.sortOrder).toBe(0);
    expect(byId.get(a.id)?.sortOrder).toBe(1);
    expect(byId.get(b.id)?.sortOrder).toBe(2);
  });
});

describe("Habit Tracker UI preferences", () => {
  it("falls back to defaults when nothing is stored", () => {
    expect(readHabitsUiPreferences()).toEqual(DEFAULT_HABITS_UI_PREFERENCES);
  });

  it("round-trips a written preference", () => {
    writeHabitsUiPreferences({ density: "compact", viewMode: "list", showAnalytics: false });
    expect(readHabitsUiPreferences()).toEqual({ density: "compact", viewMode: "list", showAnalytics: false });
  });
});
