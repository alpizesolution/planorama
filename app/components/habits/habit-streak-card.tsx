"use client";

import { useMemo } from "react";
import type { Habit, HabitCheckIn } from "@/lib/habits/types";
import { calculateHabitStats, getPastDays, isHabitScheduledForDate } from "@/lib/habits/streak-utils";
import styles from "./habit-tracker.module.css";

export function HabitStreakCard({
  habit,
  checkIns,
  todayKey,
  selected,
  onSelect,
}: {
  habit: Habit;
  checkIns: HabitCheckIn[];
  todayKey: string;
  selected?: boolean;
  onSelect: () => void;
}) {
  const stats = calculateHabitStats(habit, checkIns, todayKey);

  const lastCompletedDate = useMemo(() => {
    const dates = checkIns
      .filter((c) => c.habitId === habit.id && c.completed)
      .map((c) => c.date)
      .sort();
    return dates.length > 0 ? dates[dates.length - 1] : null;
  }, [checkIns, habit.id]);

  const last7Days = useMemo(() => getPastDays(7, todayKey), [todayKey]);
  const completedSet = useMemo(
    () => new Set(checkIns.filter((c) => c.habitId === habit.id && c.completed).map((c) => c.date)),
    [checkIns, habit.id]
  );

  return (
    <button
      type="button"
      className={`${styles.streakCard} ${selected ? styles.selected : ""}`}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <div className={styles.streakCardTop}>
        <span className={styles.habitCardIcon} style={{ borderColor: habit.color || "var(--ink)" }}>
          {habit.icon || "✨"}
        </span>
        <div>
          <div className={styles.habitCardName}>{habit.name}</div>
          <div className={styles.habitCardMeta}>
            {lastCompletedDate ? `Last completed ${lastCompletedDate}` : "Not completed yet"}
          </div>
        </div>
      </div>

      <div className={styles.streakCardMetrics}>
        <div className={styles.miniMetric}>
          <b>🔥 {stats.currentStreak}</b>
          Current
        </div>
        <div className={styles.miniMetric}>
          <b>🏆 {stats.longestStreak}</b>
          Longest
        </div>
        <div className={styles.miniMetric}>
          <b>{stats.completionRate}%</b>
          30d rate
        </div>
        <div className={styles.miniMetric}>
          <b>{stats.totalCompletions}</b>
          Total check-ins
        </div>
      </div>

      <div style={{ display: "flex", gap: 3 }} aria-hidden="true">
        {last7Days.map((dateKey) => {
          const scheduled = isHabitScheduledForDate(habit, dateKey);
          const done = completedSet.has(dateKey);
          return (
            <span
              key={dateKey}
              style={{
                flex: 1,
                height: 6,
                borderRadius: 3,
                background: !scheduled ? "#f2ede3" : done ? "var(--dopamine-green, #268c56)" : "#ffd9d9",
              }}
            />
          );
        })}
      </div>
    </button>
  );
}
