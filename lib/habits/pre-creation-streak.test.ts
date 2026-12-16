import { describe, expect, it } from "vitest";
import type { Habit, HabitCheckIn } from "./types";
import { calculateHabitStats, formatLocalDateKey, getHabitStartDateKey, parseDateKey } from "./streak-utils";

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

describe("getHabitStartDateKey", () => {
  it("derives a YYYY-MM-DD key from createdAt", () => {
    expect(getHabitStartDateKey(makeHabit({ createdAt: "2026-03-05T14:22:00.000Z" }))).toBe("2026-03-05");
  });

  it("returns '' for a missing or malformed createdAt", () => {
    expect(getHabitStartDateKey(makeHabit({ createdAt: "" }))).toBe("");
    expect(getHabitStartDateKey(makeHabit({ createdAt: "not-a-date" }))).toBe("");
  });
});

describe("calculateHabitStats — pre-creation / start-date boundaries", () => {
  it("does not credit or break a streak using dates before the habit was created", () => {
    // Habit created 2026-06-10. If check-ins existed before that (shouldn't normally
    // happen, but guards against future import/edit features), they must not extend
    // the current streak past the creation boundary.
    const habit = makeHabit({ createdAt: "2026-06-10T08:00:00.000Z" });
    const checkIns = [
      makeCheckIn(habit.id, "2026-06-12"),
      makeCheckIn(habit.id, "2026-06-11"),
      makeCheckIn(habit.id, "2026-06-10"),
      // Pre-creation check-in: should never be reachable in practice, but must not
      // be walked past or counted if it is.
      makeCheckIn(habit.id, "2026-06-09"),
      makeCheckIn(habit.id, "2026-06-08"),
    ];
    const stats = calculateHabitStats(habit, checkIns, "2026-06-12");
    // Streak should be exactly 3 (06-10, 06-11, 06-12), stopping at the creation boundary,
    // not 5 (which would happen if pre-creation days were walked and counted too).
    expect(stats.currentStreak).toBe(3);
  });

  it("a habit created today with no completion yet has currentStreak 0, not a 'missed' chain through prior days", () => {
    const habit = makeHabit({ createdAt: "2026-06-15T09:00:00.000Z" });
    const stats = calculateHabitStats(habit, [], "2026-06-15");
    expect(stats.currentStreak).toBe(0);
    expect(stats.isScheduledToday).toBe(true);
    expect(stats.isCompletedToday).toBe(false);
  });

  it("a habit created today and completed today has currentStreak 1", () => {
    const habit = makeHabit({ createdAt: "2026-06-15T09:00:00.000Z" });
    const stats = calculateHabitStats(habit, [makeCheckIn(habit.id, "2026-06-15")], "2026-06-15");
    expect(stats.currentStreak).toBe(1);
  });

  it("longest streak scan never walks pre-creation days as missed (young habit with a perfect short run)", () => {
    const habit = makeHabit({ createdAt: "2026-06-10T00:00:00.000Z" });
    const checkIns = [
      makeCheckIn(habit.id, "2026-06-10"),
      makeCheckIn(habit.id, "2026-06-11"),
      makeCheckIn(habit.id, "2026-06-12"),
    ];
    const stats = calculateHabitStats(habit, checkIns, "2026-06-12");
    expect(stats.longestStreak).toBe(3);
    expect(stats.currentStreak).toBe(3);
  });

  it("longest streak is unaffected by a long pre-creation gap (no artificial reset from 'missed' pre-creation days)", () => {
    // Habit created only 2 days before reference date; the 363 days before that
    // (which the 365-day scan window would otherwise cover) must be fully transparent.
    const habit = makeHabit({ createdAt: "2026-06-14T00:00:00.000Z" });
    const checkIns = [makeCheckIn(habit.id, "2026-06-14"), makeCheckIn(habit.id, "2026-06-15")];
    const stats = calculateHabitStats(habit, checkIns, "2026-06-15");
    expect(stats.longestStreak).toBe(2);
    expect(stats.currentStreak).toBe(2);
  });

  it("weekday-only habit: pre-creation weekday misses don't count against the streak", () => {
    // Created on a Wednesday (2026-06-10), weekdays-only schedule.
    const habit = makeHabit({ scheduleType: "weekdays", createdAt: "2026-06-10T00:00:00.000Z" });
    const checkIns = [
      makeCheckIn(habit.id, "2026-06-10"), // Wed
      makeCheckIn(habit.id, "2026-06-11"), // Thu
      makeCheckIn(habit.id, "2026-06-12"), // Fri
    ];
    const stats = calculateHabitStats(habit, checkIns, "2026-06-12");
    expect(stats.currentStreak).toBe(3);
  });

  it("a habit created earlier in the current month still accrues a normal streak after creation", () => {
    const habit = makeHabit({ createdAt: "2026-06-01T00:00:00.000Z" });
    const checkIns = ["2026-06-13", "2026-06-14", "2026-06-15"].map((d) => makeCheckIn(habit.id, d));
    const stats = calculateHabitStats(habit, checkIns, "2026-06-15");
    expect(stats.currentStreak).toBe(3);
  });

  it("editing (toggling off) a historical completion recalculates the current streak downward", () => {
    const habit = makeHabit({ createdAt: "2026-06-01T00:00:00.000Z" });
    const checkIns = [
      makeCheckIn(habit.id, "2026-06-15"),
      makeCheckIn(habit.id, "2026-06-14"),
      makeCheckIn(habit.id, "2026-06-13"),
    ];
    const before = calculateHabitStats(habit, checkIns, "2026-06-15");
    expect(before.currentStreak).toBe(3);

    // Toggle off the middle day (simulating an edit to historical check-in data).
    const edited = checkIns.filter((c) => c.date !== "2026-06-14");
    const after = calculateHabitStats(habit, edited, "2026-06-15");
    expect(after.currentStreak).toBe(1);
  });

  it("is stable across a month boundary (habit created in the previous month)", () => {
    const habit = makeHabit({ createdAt: "2026-05-28T00:00:00.000Z" });
    const checkIns = ["2026-05-29", "2026-05-30", "2026-05-31", "2026-06-01", "2026-06-02"].map((d) =>
      makeCheckIn(habit.id, d)
    );
    const stats = calculateHabitStats(habit, checkIns, "2026-06-02");
    expect(stats.currentStreak).toBe(5);
  });

  it("uses local midnight date keys consistently (timezone/midnight boundary sanity check)", () => {
    const habit = makeHabit({ createdAt: "2026-06-10T23:59:00.000Z" });
    // formatLocalDateKey/parseDateKey round-trip via local Date components, not UTC,
    // so the derived start key must match what getHabitStartDateKey produces.
    const startKey = getHabitStartDateKey(habit);
    expect(startKey).toBe("2026-06-10");
    const parsedBack = formatLocalDateKey(parseDateKey(startKey));
    expect(parsedBack).toBe(startKey);
  });

  it("existing habits with no customization fields (color/category/sortOrder) still compute stats normally", () => {
    const legacyHabit: Habit = {
      id: "legacy",
      name: "Legacy habit",
      scheduleType: "everyday",
      customDays: [0, 1, 2, 3, 4, 5, 6],
      archived: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const stats = calculateHabitStats(legacyHabit, [makeCheckIn(legacyHabit.id, "2026-06-15")], "2026-06-15");
    expect(stats.currentStreak).toBe(1);
  });
});
