import type { Habit, HabitCheckIn } from "./types";
import {
  calculateHabitStats,
  formatLocalDateKey,
  getHabitStartDateKey,
  getPastDays,
  isHabitScheduledForDate,
  parseDateKey,
} from "./streak-utils";

export type DayCompletionStatus =
  | "complete"
  | "partial"
  | "pending"
  | "missed"
  | "unscheduled"
  | "future"
  | "not_started";

export type DayCompletionInfo = {
  dateKey: string;
  status: DayCompletionStatus;
  scheduledCount: number;
  completedCount: number;
  scheduledHabitNames: string[];
  completedHabitNames: string[];
};

/**
 * Classifies a single day's habit completion using the habits scheduled for that
 * day. Does not compute streaks itself — streak math stays in streak-utils.
 */
export function getDayCompletionInfo(
  habits: Habit[],
  checkIns: HabitCheckIn[],
  dateKey: string,
  todayKey: string
): DayCompletionInfo {
  const date = parseDateKey(dateKey);
  const nonArchived = habits.filter((h) => !h.archived);
  const existed = nonArchived.filter((h) => {
    const startKey = getHabitStartDateKey(h);
    return !startKey || dateKey >= startKey;
  });
  const scheduled = existed.filter((h) => isHabitScheduledForDate(h, date));
  const completedIds = new Set(
    checkIns.filter((c) => c.date === dateKey && c.completed).map((c) => c.habitId)
  );
  const completedHabits = scheduled.filter((h) => completedIds.has(h.id));

  const scheduledCount = scheduled.length;
  const completedCount = completedHabits.length;
  const existedCount = existed.length;

  let status: DayCompletionStatus;
  if (dateKey > todayKey) {
    status = "future";
  } else if (nonArchived.length > 0 && existedCount === 0) {
    // There are active habits to track, but none of them had been created yet on this date.
    status = "not_started";
  } else if (scheduledCount === 0) {
    status = "unscheduled";
  } else if (completedCount === scheduledCount) {
    status = "complete";
  } else if (completedCount > 0) {
    status = "partial";
  } else if (dateKey === todayKey) {
    // Scheduled but not completed yet, and today isn't over — not a miss.
    status = "pending";
  } else {
    status = "missed";
  }

  return {
    dateKey,
    status,
    scheduledCount,
    completedCount,
    scheduledHabitNames: scheduled.map((h) => h.name),
    completedHabitNames: completedHabits.map((h) => h.name),
  };
}

export type CalendarDayCell = DayCompletionInfo & { inCurrentMonth: boolean; isToday: boolean };

/**
 * Builds a 6-week (42 day) grid for a given month, padded with adjacent-month
 * days so the grid always fills whole weeks.
 */
export function buildMonthCalendar(
  habits: Habit[],
  checkIns: HabitCheckIn[],
  year: number,
  month: number,
  todayKey: string,
  weekStartsOn: 0 | 1 | 6 = 0
): CalendarDayCell[] {
  const firstOfMonth = new Date(year, month, 1);
  const offset = (firstOfMonth.getDay() - weekStartsOn + 7) % 7;
  const gridStart = new Date(year, month, 1 - offset);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
    const dateKey = formatLocalDateKey(d);
    const info = getDayCompletionInfo(habits, checkIns, dateKey, todayKey);
    cells.push({ ...info, inCurrentMonth: d.getMonth() === month, isToday: dateKey === todayKey });
  }
  return cells;
}

/**
 * Builds a GitHub-style activity heatmap grid: `weeks` columns of 7 days each,
 * oldest first, ending on `todayKey`.
 */
export function buildHeatmapCells(
  habits: Habit[],
  checkIns: HabitCheckIn[],
  todayKey: string,
  weeks = 18
): DayCompletionInfo[] {
  const days = getPastDays(weeks * 7, todayKey);
  return days.map((dateKey) => getDayCompletionInfo(habits, checkIns, dateKey, todayKey));
}

export type HabitsOverviewStats = {
  bestCurrentStreak: number;
  bestLongestStreak: number;
  totalCheckIns: number;
  weeklyConsistency: number;
  monthlyConsistency: number;
};

/**
 * Aggregates across active habits for the Streaks & History overview strip.
 * Reuses calculateHabitStats per habit rather than re-deriving streak math.
 */
export function calculateHabitsOverview(
  habits: Habit[],
  checkIns: HabitCheckIn[],
  todayKey: string
): HabitsOverviewStats {
  const active = habits.filter((h) => !h.archived);

  let bestCurrentStreak = 0;
  let bestLongestStreak = 0;
  for (const habit of active) {
    const stats = calculateHabitStats(habit, checkIns, todayKey);
    bestCurrentStreak = Math.max(bestCurrentStreak, stats.currentStreak);
    bestLongestStreak = Math.max(bestLongestStreak, stats.longestStreak);
  }

  const totalCheckIns = new Set(
    checkIns.filter((c) => c.completed).map((c) => `${c.habitId}:${c.date}`)
  ).size;

  function consistencyOver(days: number): number {
    let scheduledCount = 0;
    let completedCount = 0;
    for (const dateKey of getPastDays(days, todayKey)) {
      const info = getDayCompletionInfo(active, checkIns, dateKey, todayKey);
      scheduledCount += info.scheduledCount;
      completedCount += info.completedCount;
    }
    return scheduledCount > 0 ? Math.round((completedCount / scheduledCount) * 100) : 0;
  }

  return {
    bestCurrentStreak,
    bestLongestStreak,
    totalCheckIns,
    weeklyConsistency: consistencyOver(7),
    monthlyConsistency: consistencyOver(30),
  };
}
