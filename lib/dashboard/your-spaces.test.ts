import { describe, expect, it } from "vitest";
import { YOUR_SPACES } from "@/app/components/dashboard/your-spaces-section";

describe("Your Spaces dashboard section", () => {
  it("keeps the four destinations in a stable order", () => {
    expect(YOUR_SPACES.map(([id]) => id)).toEqual([
      "planner",
      "progress",
      "habits",
      "focus",
    ]);
    expect(YOUR_SPACES.map(([, title]) => title)).toEqual([
      "MY PLANNER",
      "MY PROGRESS",
      "MY HABITS",
      "FOCUS ZONE",
    ]);
  });
});
