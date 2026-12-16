import { describe, expect, it } from "vitest";
import {
  DEFAULT_HABITS_TAB,
  HABITS_TABS,
  buildViewRelativeUrl,
  isValidHabitsTab,
  isValidView,
  resolveViewFromUrl,
} from "./view-routing";

describe("Habit Tracker view routing", () => {
  it("accepts 'habits' as a valid view", () => {
    expect(isValidView("habits")).toBe(true);
  });

  it("resolves '?view=habits' to the habits view with the default tab omitted", () => {
    const res = resolveViewFromUrl("?view=habits");
    expect(res.view).toBe("habits");
    expect(res.tab).toBeUndefined();
  });

  it("resolves '?view=habits&tab=streaks' to the streaks tab", () => {
    const res = resolveViewFromUrl("?view=habits&tab=streaks");
    expect(res.view).toBe("habits");
    expect(res.tab).toBe("streaks");
  });

  it("ignores an invalid tab value", () => {
    const res = resolveViewFromUrl("?view=habits&tab=bogus");
    expect(res.tab).toBeUndefined();
  });

  it("builds a clean '/?view=habits' URL for the default tab", () => {
    expect(buildViewRelativeUrl("habits")).toBe("/?view=habits");
    expect(buildViewRelativeUrl("habits", { tab: DEFAULT_HABITS_TAB })).toBe("/?view=habits");
  });

  it("builds '/?view=habits&tab=all' for a non-default tab", () => {
    expect(buildViewRelativeUrl("habits", { tab: "all" })).toBe("/?view=habits&tab=all");
  });

  it("clears the tab param when navigating away from habits", () => {
    const href = buildViewRelativeUrl("month", { currentSearch: "?view=habits&tab=streaks" });
    expect(href).toBe("/?view=month");
    expect(href).not.toContain("tab=");
  });

  it("exposes exactly the three Habit Tracker tabs", () => {
    expect(HABITS_TABS.map((t) => t.id)).toEqual(["today", "all", "streaks"]);
  });

  it("validates habits tab ids", () => {
    expect(isValidHabitsTab("today")).toBe(true);
    expect(isValidHabitsTab("all")).toBe(true);
    expect(isValidHabitsTab("streaks")).toBe(true);
    expect(isValidHabitsTab("bogus")).toBe(false);
    expect(isValidHabitsTab(undefined)).toBe(false);
  });
});
