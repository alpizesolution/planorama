"use client";

import type { Habit, HabitCheckIn } from "@/lib/habits/types";
import { calculateHabitStats } from "@/lib/habits/streak-utils";
import styles from "./habit-tracker.module.css";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

function scheduledDaysOf(habit: Habit): number[] {
  switch (habit.scheduleType) {
    case "everyday":
      return [0, 1, 2, 3, 4, 5, 6];
    case "weekdays":
      return [1, 2, 3, 4, 5];
    case "weekends":
      return [0, 6];
    case "custom":
      return Array.isArray(habit.customDays) ? habit.customDays : [];
    default:
      return [];
  }
}

/**
 * Compact section for habits that don't run every day. Reuses the existing
 * scheduleType/customDays model (no new weekly-frequency concept) — it's a
 * filtered view of habits whose schedule is sparser than daily.
 */
export function WeeklyHabitsSection({
  habits,
  checkIns,
  todayKey,
}: {
  habits: Habit[];
  checkIns: HabitCheckIn[];
  todayKey: string;
}) {
  const weeklyHabits = habits.filter((h) => !h.archived && h.scheduleType !== "everyday");

  if (weeklyHabits.length === 0) {
    return null;
  }

  return (
    <div className={styles.weeklyHabitsList}>
      {weeklyHabits.map((habit) => {
        const scheduledDays = new Set(scheduledDaysOf(habit));
        const stats = calculateHabitStats(habit, checkIns, todayKey);
        return (
          <div className={styles.weeklyHabitRow} key={habit.id}>
            <span className={styles.matrixHabitIcon} style={{ borderColor: habit.color || "var(--ink)" }} aria-hidden="true">
              {habit.icon || "✨"}
            </span>
            <div>
              <div className={styles.habitCardName}>{habit.name}</div>
              <div className={styles.habitCardMeta}>
                {stats.completionRate}% (30d) · 🔥 {stats.currentStreak}
              </div>
            </div>
            <div className={styles.weeklyHabitDays} aria-label={`${habit.name} scheduled days`}>
              {DAY_LETTERS.map((letter, dayIndex) => (
                <span
                  key={dayIndex}
                  className={styles.weeklyHabitDayDot}
                  data-active={scheduledDays.has(dayIndex)}
                  aria-hidden="true"
                >
                  {letter}
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
