import { describe, expect, it } from "vitest";
import type { Habit, HabitCheckIn } from "./types";
import {
  buildHeatmapCells,
  buildMonthCalendar,
  calculateHabitsOverview,
  getDayCompletionInfo,
} from "./streak-calendar-utils";

// Fixed, well-in-the-past default so test dates (all in 2026-06) are never
// mistaken for "before this habit existed". Override createdAt explicitly in
// tests that exercise pre-creation-date behavior.
const FIXTURE_CREATED_AT = "2026-01-01T00:00:00.000Z";

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: "h1",
    name: "Water",
    scheduleType: "everyday",
    customDays: [0, 1, 2, 3, 4, 5, 6],
    archived: false,
    createdAt: FIXTURE_CREATED_AT,
    updatedAt: FIXTURE_CREATED_AT,
    ...overrides,
  };
}

function makeCheckIn(habitId: string, date: string, completed = true): HabitCheckIn {
  return { id: `${habitId}:${date}`, habitId, date, completed, completedAt: new Date().toISOString() };
}

describe("getDayCompletionInfo", () => {
  const habit = makeHabit();
  const todayKey = "2026-06-15";

  it("marks a fully completed scheduled day as 'complete'", () => {
    const checkIns = [makeCheckIn(habit.id, "2026-06-10")];
    const info = getDayCompletionInfo([habit], checkIns, "2026-06-10", todayKey);
    expect(info.status).toBe("complete");
    expect(info.scheduledCount).toBe(1);
    expect(info.completedCount).toBe(1);
  });

  it("marks a past scheduled day with no completion as 'missed'", () => {
    const info = getDayCompletionInfo([habit], [], "2026-06-10", todayKey);
    expect(info.status).toBe("missed");
  });

  it("marks today's scheduled-but-incomplete day as 'pending', not 'missed'", () => {
    const info = getDayCompletionInfo([habit], [], todayKey, todayKey);
    expect(info.status).toBe("pending");
  });

  it("marks a day with no habits scheduled as 'unscheduled', never 'missed'", () => {
    const weekdayOnly = makeHabit({ scheduleType: "weekdays" });
    // 2026-06-13 is a Saturday
    const info = getDayCompletionInfo([weekdayOnly], [], "2026-06-13", todayKey);
    expect(info.status).toBe("unscheduled");
    expect(info.scheduledCount).toBe(0);
  });

  it("marks a future day as 'future'", () => {
    const info = getDayCompletionInfo([habit], [], "2026-06-20", todayKey);
    expect(info.status).toBe("future");
  });

  it("marks a day with some but not all habits completed as 'partial'", () => {
    const habitA = makeHabit({ id: "a" });
    const habitB = makeHabit({ id: "b" });
    const checkIns = [makeCheckIn("a", "2026-06-10")];
    const info = getDayCompletionInfo([habitA, habitB], checkIns, "2026-06-10", todayKey);
    expect(info.status).toBe("partial");
    expect(info.completedHabitNames).toEqual(["Water"]);
  });

  it("excludes archived habits from scheduled counts", () => {
    const archived = makeHabit({ archived: true });
    const info = getDayCompletionInfo([archived], [], "2026-06-10", todayKey);
    expect(info.scheduledCount).toBe(0);
    expect(info.status).toBe("unscheduled");
  });

  it("marks a day before the habit's creation date as 'not_started', not 'missed'", () => {
    const young = makeHabit({ createdAt: "2026-06-12T09:00:00.000Z" });
    const info = getDayCompletionInfo([young], [], "2026-06-10", todayKey);
    expect(info.status).toBe("not_started");
    expect(info.scheduledCount).toBe(0);
  });

  it("treats the habit's creation date itself as a normal scheduled day (start-date boundary is inclusive)", () => {
    const young = makeHabit({ createdAt: "2026-06-10T09:00:00.000Z" });
    const info = getDayCompletionInfo([young], [], "2026-06-10", todayKey);
    expect(info.status).toBe("missed");
    expect(info.scheduledCount).toBe(1);
  });

  it("marks the day right after creation as normal (missed/complete), not 'not_started'", () => {
    const young = makeHabit({ createdAt: "2026-06-10T09:00:00.000Z" });
    const completedNextDay = getDayCompletionInfo(
      [young],
      [makeCheckIn(young.id, "2026-06-11")],
      "2026-06-11",
      todayKey
    );
    expect(completedNextDay.status).toBe("complete");
  });

  it("falls back to 'unscheduled' (not 'not_started') when every given habit is archived", () => {
    const archived = makeHabit({ archived: true, createdAt: "2026-06-14T00:00:00.000Z" });
    const info = getDayCompletionInfo([archived], [], "2026-06-01", todayKey);
    expect(info.status).toBe("unscheduled");
  });

  it("with a habit created this month, a day with none of the given habits started is 'not_started' even when another habit started earlier", () => {
    const old = makeHabit({ id: "old", createdAt: "2026-01-01T00:00:00.000Z" });
    const youngThisMonth = makeHabit({ id: "young", createdAt: "2026-06-05T00:00:00.000Z" });
    // Before youngThisMonth existed, but after old existed: old is scheduled/missed, young contributes nothing.
    const info = getDayCompletionInfo([old, youngThisMonth], [], "2026-06-02", todayKey);
    expect(info.status).toBe("missed");
    expect(info.scheduledCount).toBe(1);
  });
});

describe("buildMonthCalendar", () => {
  it("returns a 42-cell grid (6 weeks) padded with adjacent-month days", () => {
    const habit = makeHabit();
    const cells = buildMonthCalendar([habit], [], 2026, 5, "2026-06-15", 0); // June 2026
    expect(cells).toHaveLength(42);
    expect(cells.filter((c) => c.inCurrentMonth)).toHaveLength(30);
    expect(cells.some((c) => c.isToday)).toBe(true);
  });

  it("respects a Monday week start", () => {
    const habit = makeHabit();
    const cells = buildMonthCalendar([habit], [], 2026, 5, "2026-06-15", 1);
    expect(cells).toHaveLength(42);
    // First cell of a Monday-start June 2026 grid should be Monday 2026-06-01
    expect(cells[0].dateKey).toBe("2026-06-01");
  });

  it("marks days before creation as 'not_started' across a month boundary (habit created mid-June)", () => {
    const habit = makeHabit({ createdAt: "2026-06-15T00:00:00.000Z" });
    const cells = buildMonthCalendar([habit], [], 2026, 5, "2026-06-20", 0);
    const may31 = cells.find((c) => c.dateKey === "2026-05-31");
    const june10 = cells.find((c) => c.dateKey === "2026-06-10");
    const june15 = cells.find((c) => c.dateKey === "2026-06-15");
    const june16 = cells.find((c) => c.dateKey === "2026-06-16");
    expect(may31?.status).toBe("not_started");
    expect(june10?.status).toBe("not_started");
    expect(june15?.status).toBe("missed");
    expect(june16?.status).toBe("missed");
  });
});

describe("buildHeatmapCells", () => {
  it("returns weeks*7 days ending on todayKey", () => {
    const habit = makeHabit();
    const cells = buildHeatmapCells([habit], [], "2026-06-15", 4);
    expect(cells).toHaveLength(28);
    expect(cells[cells.length - 1].dateKey).toBe("2026-06-15");
  });

  it("never reports 'missed' for days before a newly created habit existed", () => {
    const habit = makeHabit({ createdAt: "2026-06-10T00:00:00.000Z" });
    const cells = buildHeatmapCells([habit], [], "2026-06-15", 4);
    const beforeCreation = cells.filter((c) => c.dateKey < "2026-06-10");
    expect(beforeCreation.length).toBeGreaterThan(0);
    expect(beforeCreation.every((c) => c.status === "not_started")).toBe(true);
  });
});

describe("calculateHabitsOverview", () => {
  it("aggregates best streak and total check-ins across active habits", () => {
    const habitA = makeHabit({ id: "a", name: "A" });
    const habitB = makeHabit({ id: "b", name: "B" });
    const todayKey = "2026-06-15";
    const checkIns = [
      makeCheckIn("a", "2026-06-15"),
      makeCheckIn("a", "2026-06-14"),
      makeCheckIn("b", "2026-06-15"),
    ];
    const overview = calculateHabitsOverview([habitA, habitB], checkIns, todayKey);
    expect(overview.bestCurrentStreak).toBe(2);
    expect(overview.totalCheckIns).toBe(3);
    expect(overview.weeklyConsistency).toBeGreaterThan(0);
  });

  it("excludes archived habits from the overview", () => {
    const archived = makeHabit({ archived: true });
    const overview = calculateHabitsOverview([archived], [makeCheckIn(archived.id, "2026-06-10")], "2026-06-15");
    expect(overview.bestCurrentStreak).toBe(0);
    expect(overview.bestLongestStreak).toBe(0);
  });

  it("excludes pre-creation days from weekly/monthly consistency denominators", () => {
    // Habit created yesterday: only today + yesterday can count toward the window.
    const habit = makeHabit({ createdAt: "2026-06-14T00:00:00.000Z" });
    const checkIns = [makeCheckIn(habit.id, "2026-06-15"), makeCheckIn(habit.id, "2026-06-14")];
    const overview = calculateHabitsOverview([habit], checkIns, "2026-06-15");
    expect(overview.weeklyConsistency).toBe(100);
    expect(overview.monthlyConsistency).toBe(100);
  });
});
