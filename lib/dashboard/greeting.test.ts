import { expect, it } from "vitest";
import { dashboardGreeting } from "./greeting";

it.each([
  [0, "🌙 Good evening"], [4, "🌙 Good evening"],
  [5, "☀️ Good morning"], [11, "☀️ Good morning"],
  [12, "🌤️ Good afternoon"], [16, "🌤️ Good afternoon"],
  [17, "🌙 Good evening"], [23, "🌙 Good evening"],
] as const)("greets the user at local hour %i", (hour, text) => {
  expect(dashboardGreeting(hour, "  Alex Lee  ")).toBe(`${text}, Alex Lee!`);
});

it.each([null, undefined, "   "])("handles a missing name (%s)", name => {
  expect(dashboardGreeting(9, name)).toBe("☀️ Good morning!");
});
