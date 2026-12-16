"use client";

import { useMemo, useState } from "react";
import type { Habit, HabitCheckIn } from "@/lib/habits/types";
import { calculateHabitsOverview } from "@/lib/habits/streak-calendar-utils";
import { getHabitStartDateKey, getPastDays, isHabitScheduledForDate } from "@/lib/habits/streak-utils";
import { HabitStreakCard } from "./habit-streak-card";
import { StreakCalendar } from "./streak-calendar";
import { ActivityHeatmap } from "./activity-heatmap";
import styles from "./habit-tracker.module.css";

export function StreaksHistoryTab({
  habits,
  checkIns,
  todayKey,
  weekStartsOn,
  showAnalytics,
  onToggleCheckIn,
}: {
  habits: Habit[];
  checkIns: HabitCheckIn[];
  todayKey: string;
  weekStartsOn: 0 | 1 | 6;
  showAnalytics: boolean;
  onToggleCheckIn: (habitId: string, dateKey: string) => Promise<void> | void;
}) {
  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(activeHabits[0]?.id || null);
  const selectedHabit = useMemo(
    () => habits.find((h) => h.id === selectedHabitId) || null,
    [habits, selectedHabitId]
  );

  const overview = useMemo(() => calculateHabitsOverview(habits, checkIns, todayKey), [habits, checkIns, todayKey]);

  const past30Days = useMemo(() => getPastDays(30, todayKey), [todayKey]);
  const selectedCompletedDates = useMemo(() => {
    if (!selectedHabit) return new Set<string>();
    return new Set(
      checkIns.filter((c) => c.habitId === selectedHabit.id && c.completed).map((c) => c.date)
    );
  }, [checkIns, selectedHabit]);

  if (activeHabits.length === 0 && habits.length === 0) {
    return <p className={styles.emptyState}>Create a habit to start tracking streaks and history.</p>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {showAnalytics && (
        <div className={styles.overviewGrid} aria-label="Streak overview">
          <div className={styles.overviewTile}>
            <span className={styles.overviewTileNum}>{overview.bestCurrentStreak}</span>
            Best current streak
          </div>
          <div className={styles.overviewTile}>
            <span className={styles.overviewTileNum}>{overview.bestLongestStreak}</span>
            Longest streak
          </div>
          <div className={styles.overviewTile}>
            <span className={styles.overviewTileNum}>{overview.totalCheckIns}</span>
            Total check-ins
          </div>
          <div className={styles.overviewTile}>
            <span className={styles.overviewTileNum}>{overview.weeklyConsistency}%</span>
            Weekly consistency
          </div>
          <div className={styles.overviewTile}>
            <span className={styles.overviewTileNum}>{overview.monthlyConsistency}%</span>
            Monthly consistency
          </div>
        </div>
      )}

      <div>
        <h3>Habit streaks</h3>
        <div className={styles.streakCardGrid}>
          {habits.map((habit) => (
            <HabitStreakCard
              key={habit.id}
              habit={habit}
              checkIns={checkIns}
              todayKey={todayKey}
              selected={selectedHabitId === habit.id}
              onSelect={() => setSelectedHabitId(habit.id)}
            />
          ))}
        </div>
      </div>

      {showAnalytics && (
        <div>
          <h3>Monthly streak calendar</h3>
          <StreakCalendar
            habits={selectedHabit ? [selectedHabit] : activeHabits}
            checkIns={checkIns}
            todayKey={todayKey}
            weekStartsOn={weekStartsOn}
          />
        </div>
      )}

      {showAnalytics && (
        <div>
          <h3>Habit activity heatmap</h3>
          <ActivityHeatmap habits={activeHabits} checkIns={checkIns} todayKey={todayKey} />
        </div>
      )}

      {selectedHabit && (
        <div>
          <h3>
            {selectedHabit.icon || "✨"} {selectedHabit.name} — history
          </h3>
          <p className={styles.habitCardMeta}>
            Tap a day to toggle its check-in. Streaks recalculate automatically from check-in history.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(10, 1fr)", gap: 4 }}>
            {(() => {
              const startKey = getHabitStartDateKey(selectedHabit);
              return past30Days.map((dateKey) => {
                const notStarted = Boolean(startKey && dateKey < startKey);
                const scheduled = !notStarted && isHabitScheduledForDate(selectedHabit, dateKey);
                const done = selectedCompletedDates.has(dateKey);
                const day = Number(dateKey.slice(-2));
                const status = notStarted
                  ? "not_started"
                  : done
                  ? "complete"
                  : scheduled
                  ? dateKey === todayKey
                    ? "pending"
                    : "missed"
                  : "unscheduled";
                return (
                  <button
                    type="button"
                    key={dateKey}
                    className={styles.calendarCell}
                    data-status={status}
                    data-today={dateKey === todayKey}
                    disabled={notStarted}
                    onClick={() => void onToggleCheckIn(selectedHabit.id, dateKey)}
                    aria-label={`${dateKey}: ${
                      notStarted
                        ? "before this habit existed"
                        : done
                        ? "completed, tap to undo"
                        : scheduled
                        ? "tap to mark complete"
                        : "not scheduled, tap to log anyway"
                    }`}
                    title={dateKey}
                  >
                    {day}
                  </button>
                );
              });
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
