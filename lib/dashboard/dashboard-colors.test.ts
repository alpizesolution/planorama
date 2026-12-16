import { describe, expect, it } from "vitest";
import {
  DASHBOARD_COLOR_GROUPS,
  DASHBOARD_COLOR_PALETTE,
  getSelectableDashboardColors,
  resolveDashboardWidgetColors,
} from "@/lib/dashboard/types";

describe("dashboard Dopamine color palette", () => {
  it("preserves the existing selectable colors and adds the approved light accents", () => {
    const values = DASHBOARD_COLOR_PALETTE.filter((color) => color.selectable !== false).map((color) => color.value);
    expect(values).toEqual(expect.arrayContaining([
      "#ffffff", "#fffaf0", "#dff1ff", "#eadcff", "#ffe1ed", "#fff3b8", "#e6f7be",
      "#f59a23", "#dca4eb", "#268c56", "#f46a38", "#ffc6a5", "#ffe14d", "#ff3d8b",
    ]));
    expect(new Set(values).size).toBe(values.length);
  });

  it("keeps contrast-sensitive colors documented but out of widget selections", () => {
    expect(DASHBOARD_COLOR_PALETTE.find((color) => color.value === "#3b5bff")?.selectable).not.toBe(false);
    expect(DASHBOARD_COLOR_PALETTE.find((color) => color.value === "#2b2730")?.selectable).toBe(false);
  });

  it("groups selectable colors without duplicate swatches", () => {
    const colors = getSelectableDashboardColors();
    expect(colors).toHaveLength(new Set(colors.map((color) => color.value)).size);
    expect(new Set(colors.map((color) => color.group))).toEqual(new Set(DASHBOARD_COLOR_GROUPS.map((group) => group.id)));
    expect(colors.some((color) => color.value === "#3b5bff")).toBe(true);
    expect(colors.some((color) => color.value === "#2b2730")).toBe(false);
  });

  it("keeps valid saved colors and rejects unknown values", () => {
    expect(resolveDashboardWidgetColors({ daily_overview: "#ffc6a5", pomodoro: "#2b2730" })).toEqual({ daily_overview: "#ffc6a5" });
    expect(resolveDashboardWidgetColors({ daily_overview: "not-a-color", unknown: "#ffc6a5" })).toEqual({});
  });
});
