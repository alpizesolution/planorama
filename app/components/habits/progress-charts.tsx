"use client";

import type { MatrixDayColumn, MatrixWeekGroup } from "@/lib/habits/monthly-matrix-utils";
import styles from "./habit-tracker.module.css";

/**
 * Compact daily completion chart: one bar per day of the selected month,
 * driven by the matrix's per-day scheduled/completed aggregates (no new
 * calculation — unscheduled/pre-creation days are already excluded upstream
 * by getDayCompletionInfo).
 */
export function DailyProgressChart({ columns }: { columns: MatrixDayColumn[] }) {
  return (
    <div className={styles.chartCard}>
      <div className={styles.chartCardTitle}>Daily progress</div>
      <div className={styles.barRow} role="img" aria-label="Daily completion percentage by day of month">
        {columns.map((col) => (
          <div
            key={col.dateKey}
            className={styles.bar}
            data-empty={col.scheduledCount === 0}
            data-today={col.isToday}
            style={{ height: col.scheduledCount > 0 ? `${Math.max(col.percent, 4)}%` : "6%" }}
            title={
              col.scheduledCount > 0
                ? `${col.dateKey}: ${col.completedCount}/${col.scheduledCount} completed (${col.percent}%)`
                : `${col.dateKey}: nothing scheduled`
            }
          />
        ))}
      </div>
      <div className={styles.chartAxisRow}>
        {columns.map((col) => (
          <span key={col.dateKey}>{col.day % 5 === 0 || col.isToday ? col.day : ""}</span>
        ))}
      </div>
    </div>
  );
}

/**
 * Weekly completion visualization, one bar per color-coded week group from
 * the monthly matrix. Weeks with zero scheduled occurrences show an empty
 * bar rather than a misleading 0%.
 */
export function WeeklyProgressChart({ weekGroups }: { weekGroups: MatrixWeekGroup[] }) {
  return (
    <div className={styles.chartCard}>
      <div className={styles.chartCardTitle}>Weekly progress</div>
      <div className={styles.barRow} data-variant="weekly" role="img" aria-label="Weekly completion percentage">
        {weekGroups.map((group, i) => (
          <div
            key={`${group.startIndex}-${group.endIndex}`}
            className={styles.bar}
            data-empty={group.percent === null}
            style={{ height: group.percent !== null ? `${Math.max(group.percent, 4)}%` : "6%" }}
            title={
              group.percent !== null
                ? `Week ${i + 1}: ${group.completedCount}/${group.scheduledCount} completed (${group.percent}%)`
                : `Week ${i + 1}: nothing scheduled`
            }
          />
        ))}
      </div>
      <div className={styles.chartAxisRow} data-variant="weekly">
        {weekGroups.map((group, i) => (
          <span key={`${group.startIndex}-${group.endIndex}`}>W{i + 1}</span>
        ))}
      </div>
    </div>
  );
}
