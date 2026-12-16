import type { Habit, HabitCheckIn } from "./types";
import { formatLocalDateKey, getHabitStartDateKey, isHabitScheduledForDate } from "./streak-utils";
import { getDayCompletionInfo } from "./streak-calendar-utils";

export type MatrixCell = {
  dateKey: string;
  /** Per-habit cell status, distinct from the aggregate DayCompletionStatus used for the whole-day column. */
  status: "complete" | "missed" | "unscheduled" | "pre_creation" | "future" | "pending";
  completed: boolean;
};

export type MatrixRow = {
  habit: Habit;
  cells: MatrixCell[];
  scheduledCount: number;
  completedCount: number;
  percent: number; // 0-100, 0 when nothing was scheduled
};

export type MatrixDayColumn = {
  dateKey: string;
  day: number;
  weekday: number; // 0 = Sunday
  isToday: boolean;
  isFuture: boolean;
  scheduledCount: number;
  completedCount: number;
  percent: number; // 0-100, 0 when nothing was scheduled this day
};

export type MatrixWeekGroup = {
  /** Index into the month's columns marking this week's start (inclusive). */
  startIndex: number;
  /** Index into the month's columns marking this week's end (inclusive). */
  endIndex: number;
  scheduledCount: number;
  completedCount: number;
  /** null when no habit was scheduled any day in this week, so callers avoid showing a misleading 0%. */
  percent: number | null;
};

export type MonthlyMatrix = {
  year: number;
  month: number; // 0-indexed, matches Date
  daysInMonth: number;
  columns: MatrixDayColumn[];
  rows: MatrixRow[];
  weekGroups: MatrixWeekGroup[];
};

function cellStatus(
  habit: Habit,
  dateKey: string,
  todayKey: string,
  startKey: string,
  completed: boolean
): MatrixCell["status"] {
  if (startKey && dateKey < startKey) return "pre_creation";
  if (dateKey > todayKey) return "future";
  if (!isHabitScheduledForDate(habit, dateKey)) return "unscheduled";
  if (completed) return "complete";
  if (dateKey === todayKey) return "pending";
  return "missed";
}

/**
 * Builds the habit-rows x date-columns matrix for one calendar month, reusing
 * the existing per-day/per-habit classification (isHabitScheduledForDate,
 * getHabitStartDateKey) and per-day aggregation (getDayCompletionInfo) rather
 * than re-deriving scheduling or completion rules.
 */
export function buildMonthlyMatrix(
  habits: Habit[],
  checkIns: HabitCheckIn[],
  year: number,
  month: number,
  todayKey: string,
  weekStartsOn: 0 | 1 | 6 = 0
): MonthlyMatrix {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const dateKeys: string[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    dateKeys.push(formatLocalDateKey(new Date(year, month, day)));
  }

  const completedByHabit = new Map<string, Set<string>>();
  for (const c of checkIns) {
    if (!c.completed) continue;
    const set = completedByHabit.get(c.habitId) ?? new Set<string>();
    set.add(c.date);
    completedByHabit.set(c.habitId, set);
  }

  const rows: MatrixRow[] = habits.map((habit) => {
    const startKey = getHabitStartDateKey(habit);
    const completedDates = completedByHabit.get(habit.id) ?? new Set<string>();

    let scheduledCount = 0;
    let completedCount = 0;
    const cells: MatrixCell[] = dateKeys.map((dateKey) => {
      const completed = completedDates.has(dateKey);
      const status = cellStatus(habit, dateKey, todayKey, startKey, completed);
      if (status === "complete" || status === "missed" || status === "pending") {
        scheduledCount++;
        if (status === "complete") completedCount++;
      }
      return { dateKey, status, completed };
    });

    return {
      habit,
      cells,
      scheduledCount,
      completedCount,
      percent: scheduledCount > 0 ? Math.round((completedCount / scheduledCount) * 100) : 0,
    };
  });

  const nonArchived = habits.filter((h) => !h.archived);
  const columns: MatrixDayColumn[] = dateKeys.map((dateKey) => {
    const info = getDayCompletionInfo(nonArchived, checkIns, dateKey, todayKey);
    const day = Number(dateKey.slice(-2));
    const weekday = new Date(year, month, day).getDay();
    return {
      dateKey,
      day,
      weekday,
      isToday: dateKey === todayKey,
      isFuture: dateKey > todayKey,
      scheduledCount: info.scheduledCount,
      completedCount: info.completedCount,
      percent: info.scheduledCount > 0 ? Math.round((info.completedCount / info.scheduledCount) * 100) : 0,
    };
  });

  const lastWeekdayOfWeek = (weekStartsOn + 6) % 7;
  const weekGroups: MatrixWeekGroup[] = [];
  let groupStart = 0;
  for (let i = 0; i < columns.length; i++) {
    const isLastColumn = i === columns.length - 1;
    const isWeekBoundary = columns[i].weekday === lastWeekdayOfWeek;
    if (isWeekBoundary || isLastColumn) {
      const slice = columns.slice(groupStart, i + 1);
      const scheduledCount = slice.reduce((sum, c) => sum + c.scheduledCount, 0);
      const completedCount = slice.reduce((sum, c) => sum + c.completedCount, 0);
      weekGroups.push({
        startIndex: groupStart,
        endIndex: i,
        scheduledCount,
        completedCount,
        percent: scheduledCount > 0 ? Math.round((completedCount / scheduledCount) * 100) : null,
      });
      groupStart = i + 1;
    }
  }

  return { year, month, daysInMonth, columns, rows, weekGroups };
}
