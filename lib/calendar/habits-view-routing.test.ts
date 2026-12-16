import { describe, expect, it } from "vitest";
import { buildViewRelativeUrl, isValidView, resolveViewFromUrl } from "./view-routing";

describe("Habit Tracker view routing", () => {
  it("accepts 'habits' as a valid view", () => {
    expect(isValidView("habits")).toBe(true);
  });

  it("resolves '?view=habits' to the habits view", () => {
    const res = resolveViewFromUrl("?view=habits");
    expect(res.view).toBe("habits");
  });

  it("builds a clean '/?view=habits' URL", () => {
    expect(buildViewRelativeUrl("habits")).toBe("/?view=habits");
  });

  it("drops a stale tab param from an old bookmarked URL", () => {
    const href = buildViewRelativeUrl("habits", { currentSearch: "?view=habits&tab=streaks" });
    expect(href).toBe("/?view=habits");
    expect(href).not.toContain("tab=");
  });

  it("clears the tab param when navigating away from habits", () => {
    const href = buildViewRelativeUrl("month", { currentSearch: "?view=habits&tab=streaks" });
    expect(href).toBe("/?view=month");
    expect(href).not.toContain("tab=");
  });
});
