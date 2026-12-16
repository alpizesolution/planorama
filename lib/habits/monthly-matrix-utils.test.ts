import { describe, expect, it } from "vitest";
import type { Habit, HabitCheckIn } from "./types";
import { buildMonthlyMatrix } from "./monthly-matrix-utils";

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

describe("buildMonthlyMatrix", () => {
  it("produces one column per day of the month (31-day month)", () => {
    const habit = makeHabit();
    const matrix = buildMonthlyMatrix([habit], [], 2026, 6, "2026-07-15"); // July 2026 = 31 days
    expect(matrix.daysInMonth).toBe(31);
    expect(matrix.columns).toHaveLength(31);
    expect(matrix.columns[0].dateKey).toBe("2026-07-01");
    expect(matrix.columns[30].dateKey).toBe("2026-07-31");
  });

  it("produces 28 columns for a non-leap February and 29 for a leap February", () => {
    const habit = makeHabit();
    const nonLeap = buildMonthlyMatrix([habit], [], 2026, 1, "2026-02-15"); // 2026 is not a leap year
    expect(nonLeap.daysInMonth).toBe(28);

    const leap = buildMonthlyMatrix([habit], [], 2028, 1, "2028-02-15"); // 2028 is a leap year
    expect(leap.daysInMonth).toBe(29);
  });

  it("builds one row per habit with per-cell status and row totals", () => {
    const habitA = makeHabit({ id: "a", name: "A" });
    const habitB = makeHabit({ id: "b", name: "B", scheduleType: "weekdays" });
    const checkIns = [makeCheckIn("a", "2026-06-01"), makeCheckIn("a", "2026-06-02")];
    const matrix = buildMonthlyMatrix([habitA, habitB], checkIns, 2026, 5, "2026-06-10");

    const rowA = matrix.rows.find((r) => r.habit.id === "a")!;
    const cell1 = rowA.cells.find((c) => c.dateKey === "2026-06-01")!;
    const cell3 = rowA.cells.find((c) => c.dateKey === "2026-06-03")!;
    expect(cell1.status).toBe("complete");
    expect(cell3.status).toBe("missed");
    expect(rowA.completedCount).toBe(2);
    expect(rowA.scheduledCount).toBeGreaterThan(0);

    // 2026-06-06 is a Saturday: weekday-only habit B should be "unscheduled" there.
    const rowB = matrix.rows.find((r) => r.habit.id === "b")!;
    const saturdayCell = rowB.cells.find((c) => c.dateKey === "2026-06-06")!;
    expect(saturdayCell.status).toBe("unscheduled");
  });

  it("marks dates before a habit's creation as 'pre_creation', not 'missed'", () => {
    const habit = makeHabit({ createdAt: "2026-06-15T00:00:00.000Z" });
    const matrix = buildMonthlyMatrix([habit], [], 2026, 5, "2026-06-20");
    const row = matrix.rows[0];
    const before = row.cells.find((c) => c.dateKey === "2026-06-10")!;
    const onCreation = row.cells.find((c) => c.dateKey === "2026-06-15")!;
    expect(before.status).toBe("pre_creation");
    expect(onCreation.status).toBe("missed");
    // Pre-creation days must not count toward scheduled/completed totals.
    expect(row.scheduledCount).toBeLessThan(15);
  });

  it("marks future dates as 'future' and excludes them from row totals", () => {
    const habit = makeHabit();
    const matrix = buildMonthlyMatrix([habit], [], 2026, 5, "2026-06-10");
    const row = matrix.rows[0];
    const future = row.cells.find((c) => c.dateKey === "2026-06-20")!;
    expect(future.status).toBe("future");
    expect(row.scheduledCount).toBe(10); // 1st through 10th inclusive
  });

  it("marks today's incomplete scheduled cell as 'pending'", () => {
    const habit = makeHabit();
    const matrix = buildMonthlyMatrix([habit], [], 2026, 5, "2026-06-10");
    const row = matrix.rows[0];
    const today = row.cells.find((c) => c.dateKey === "2026-06-10")!;
    expect(today.status).toBe("pending");
  });

  it("computes per-day column totals across habits, excluding archived habits", () => {
    const habitA = makeHabit({ id: "a" });
    const archived = makeHabit({ id: "b", archived: true });
    const checkIns = [makeCheckIn("a", "2026-06-05")];
    const matrix = buildMonthlyMatrix([habitA, archived], checkIns, 2026, 5, "2026-06-10");
    const col = matrix.columns.find((c) => c.dateKey === "2026-06-05")!;
    expect(col.scheduledCount).toBe(1);
    expect(col.completedCount).toBe(1);
    expect(col.percent).toBe(100);
  });

  it("groups columns into weeks and never reports a percent for a week with no scheduled days", () => {
    // Weekend-only habit created well before June: most weekday-only weeks have 0 scheduled days.
    const habit = makeHabit({ scheduleType: "weekends" });
    const matrix = buildMonthlyMatrix([habit], [], 2026, 5, "2026-06-30", 0); // Sunday week start
    const totalDays = matrix.weekGroups.reduce((sum, g) => sum + (g.endIndex - g.startIndex + 1), 0);
    expect(totalDays).toBe(30);
    // Every week group should have scheduled count 0 or 2 (Sat+Sun) for a weekend-only habit;
    // when 0, percent must be null rather than a misleading 0%.
    for (const group of matrix.weekGroups) {
      if (group.scheduledCount === 0) {
        expect(group.percent).toBeNull();
      } else {
        expect(group.percent).not.toBeNull();
      }
    }
  });

  it("respects a Monday week start when grouping weeks", () => {
    const habit = makeHabit();
    const matrix = buildMonthlyMatrix([habit], [], 2026, 5, "2026-06-15", 1);
    // June 1, 2026 is a Monday, so the first week group should start at index 0
    // and end on Sunday June 7 (index 6).
    expect(matrix.weekGroups[0].startIndex).toBe(0);
    expect(matrix.columns[matrix.weekGroups[0].endIndex].dateKey).toBe("2026-06-07");
  });

  it("partial-week handling: the final week group may be shorter than 7 days", () => {
    const habit = makeHabit();
    const matrix = buildMonthlyMatrix([habit], [], 2026, 5, "2026-06-15", 0); // June 2026, Sunday start
    const lastGroup = matrix.weekGroups[matrix.weekGroups.length - 1];
    const lastGroupLength = lastGroup.endIndex - lastGroup.startIndex + 1;
    expect(lastGroupLength).toBeLessThanOrEqual(7);
    expect(lastGroup.endIndex).toBe(matrix.columns.length - 1);
  });
});
