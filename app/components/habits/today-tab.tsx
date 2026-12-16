"use client";

import { useMemo } from "react";
import { CheckCircle, Circle, Flame, Plus } from "@phosphor-icons/react";
import type { Habit, HabitCheckIn } from "@/lib/habits/types";
import { calculateHabitStats, isHabitScheduledForDate } from "@/lib/habits/streak-utils";
import type { HabitsDensity, HabitsViewMode } from "@/lib/habits/ui-preferences";
import styles from "./habit-tracker.module.css";

export function TodayTab({
  habits,
  checkIns,
  todayKey,
  density,
  viewMode,
  onToggle,
  onEdit,
  onQuickAdd,
}: {
  habits: Habit[];
  checkIns: HabitCheckIn[];
  todayKey: string;
  density: HabitsDensity;
  viewMode: HabitsViewMode;
  onToggle: (habit: Habit) => void;
  onEdit: (habit: Habit) => void;
  onQuickAdd: () => void;
}) {
  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const scheduledToday = useMemo(
    () => activeHabits.filter((h) => isHabitScheduledForDate(h, todayKey)),
    [activeHabits, todayKey]
  );
  const completedMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const c of checkIns) if (c.date === todayKey) map.set(c.habitId, c.completed);
    return map;
  }, [checkIns, todayKey]);

  const completedCount = scheduledToday.filter((h) => completedMap.get(h.id)).length;
  const progressPercent = scheduledToday.length > 0 ? Math.round((completedCount / scheduledToday.length) * 100) : 0;

  return (
    <div>
      <div className={styles.todaySummaryRow}>
        <div className={styles.summaryTile}>
          <span className={styles.summaryTileNum}>{progressPercent}%</span>
          <span className={styles.summaryTileLabel}>Today&apos;s progress</span>
        </div>
        <div className={styles.summaryTile}>
          <span className={styles.summaryTileNum}>
            {completedCount}/{scheduledToday.length}
          </span>
          <span className={styles.summaryTileLabel}>Completed today</span>
        </div>
        <button type="button" className="habits-add-btn" onClick={onQuickAdd} aria-label="Add new habit">
          <Plus size={16} weight="bold" />
          <span>Add Habit</span>
        </button>
      </div>

      <div
        className={styles.habitGrid}
        data-view={viewMode}
        data-density={density}
        role="list"
        aria-label="Today's scheduled habits"
      >
        {scheduledToday.length === 0 ? (
          <p className={styles.emptyState}>
            {activeHabits.length === 0
              ? 'No habits yet. Tap "Add Habit" to build your routine.'
              : "Nothing scheduled today. Enjoy the break."}
          </p>
        ) : (
          scheduledToday.map((habit) => {
            const isCompleted = completedMap.get(habit.id) === true;
            const stats = calculateHabitStats(habit, checkIns, todayKey);
            return (
              <div
                key={habit.id}
                role="listitem"
                className={`${styles.habitCard} ${isCompleted ? styles.completed : ""}`}
                style={{ borderLeftColor: habit.color || "var(--ink)" }}
              >
                <button
                  type="button"
                  className={styles.checkBtn}
                  data-checked={isCompleted}
                  onClick={() => onToggle(habit)}
                  aria-label={isCompleted ? `Mark ${habit.name} not completed today` : `Check off ${habit.name} for today`}
                >
                  {isCompleted ? (
                    <CheckCircle size={22} weight="fill" color="#16a34a" />
                  ) : (
                    <Circle size={22} color="#78716c" />
                  )}
                </button>
                <button
                  type="button"
                  className={styles.habitCardBody}
                  style={{ textAlign: "left", background: "transparent", border: 0, cursor: "pointer" }}
                  onClick={() => onEdit(habit)}
                >
                  <span className={styles.habitCardName}>
                    {habit.icon || "✨"} {habit.name}
                  </span>
                  <span className={styles.habitCardMeta}>
                    {habit.category ? `${habit.category} · ` : ""}
                    {habit.target || "No target set"}
                  </span>
                </button>
                <div className={styles.habitCardActions}>
                  <span className={styles.streakPill} title={`Current streak: ${stats.currentStreak} day(s)`}>
                    <Flame size={12} weight="fill" color={stats.currentStreak > 0 ? "#ea580c" : "#a8a29e"} />
                    {stats.currentStreak}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
