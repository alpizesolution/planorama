"use client";

import { useMemo } from "react";
import type { Habit, HabitCheckIn } from "@/lib/habits/types";
import { buildHeatmapCells } from "@/lib/habits/streak-calendar-utils";
import styles from "./habit-tracker.module.css";

const STATUS_LABEL: Record<string, string> = {
  complete: "fully completed",
  partial: "partially completed",
  pending: "pending (today)",
  missed: "missed",
  unscheduled: "no habits scheduled",
  future: "upcoming",
  not_started: "before this habit existed",
};

export function ActivityHeatmap({
  habits,
  checkIns,
  todayKey,
  weeks = 18,
}: {
  habits: Habit[];
  checkIns: HabitCheckIn[];
  todayKey: string;
  weeks?: number;
}) {
  const cells = useMemo(() => buildHeatmapCells(habits, checkIns, todayKey, weeks), [habits, checkIns, todayKey, weeks]);

  const textSummary = useMemo(() => {
    const scheduledDays = cells.filter((c) => c.scheduledCount > 0).length;
    const completeDays = cells.filter((c) => c.status === "complete").length;
    return `Activity over the last ${cells.length} days: ${completeDays} fully completed day${
      completeDays === 1 ? "" : "s"
    } out of ${scheduledDays} scheduled day${scheduledDays === 1 ? "" : "s"}.`;
  }, [cells]);

  return (
    <div>
      <div className={styles.heatmapScroll}>
        <div className={styles.heatmapGrid} role="img" aria-label={textSummary}>
          {cells.map((cell) => {
            const title = `${cell.dateKey}: ${STATUS_LABEL[cell.status]}${
              cell.scheduledCount > 0 ? ` — ${cell.completedCount}/${cell.scheduledCount} habits` : ""
            }`;
            return (
              <div
                key={cell.dateKey}
                className={styles.heatmapCell}
                data-status={cell.status}
                title={title}
                aria-hidden="true"
              />
            );
          })}
        </div>
      </div>
      <p className={styles.visuallyHidden}>{textSummary}</p>
      <div className={styles.calendarLegend}>
        <span><i className={styles.legendDot} style={{ background: "var(--dopamine-green, #268c56)" }} />Full</span>
        <span><i className={styles.legendDot} style={{ background: "var(--yellow)" }} />Partial</span>
        <span><i className={styles.legendDot} style={{ background: "#ffd9d9" }} />Missed</span>
        <span><i className={styles.legendDot} style={{ background: "#f2ede3" }} />Not scheduled</span>
        <span><i className={styles.legendDot} style={{ background: "#f2ede3", opacity: .5 }} />Not started yet</span>
      </div>
    </div>
  );
}
