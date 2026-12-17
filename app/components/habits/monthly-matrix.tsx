"use client";

import { useMemo, type CSSProperties } from "react";
import type { Habit } from "@/lib/habits/types";
import type { MatrixCell, MonthlyMatrix as MonthlyMatrixData } from "@/lib/habits/monthly-matrix-utils";
import type { HabitsDensity } from "@/lib/habits/ui-preferences";
import styles from "./habit-tracker.module.css";

const CELL_STATUS_LABEL: Record<MatrixCell["status"], string> = {
  complete: "completed",
  missed: "missed",
  unscheduled: "not scheduled",
  pre_creation: "before this habit existed",
  future: "upcoming",
  pending: "scheduled, not completed yet (today)",
};

const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];

export type MatrixHabitStreak = { current: number; longest: number };

/**
 * Full-month habit matrix: one row per active habit, one fluid column per day,
 * plus a compact streak and completion-percentage column. Day columns share the
 * available width (minmax(..., 1fr)) so the grid fills its card instead of
 * leaving a blank area, and only scrolls horizontally when the width runs out.
 */
export function MonthlyMatrix({
  habits,
  matrix,
  monthLabel,
  todayKey,
  density,
  streaks,
  onToggleCheckIn,
  onEditHabit,
}: {
  habits: Habit[];
  matrix: MonthlyMatrixData;
  monthLabel: string;
  todayKey: string;
  density: HabitsDensity;
  streaks: Record<string, MatrixHabitStreak>;
  onToggleCheckIn: (habitId: string, dateKey: string) => Promise<void> | void;
  onEditHabit?: (habit: Habit) => void;
}) {
  const gridTemplateColumns = `var(--matrix-name-col) repeat(${matrix.daysInMonth}, minmax(var(--matrix-cell-min), 1fr)) var(--matrix-stat-col) var(--matrix-stat-col)`;

  const weekParityForColumn = useMemo(() => {
    const parity: number[] = new Array(matrix.columns.length).fill(0);
    matrix.weekGroups.forEach((group, groupIndex) => {
      for (let i = group.startIndex; i <= group.endIndex; i++) {
        parity[i] = groupIndex % 2;
      }
    });
    return parity;
  }, [matrix]);

  if (habits.length === 0) {
    return <p className={styles.emptyState}>Create a habit to see the monthly tracking matrix.</p>;
  }

  const habitLabel = (habit: Habit) => (
    <>
      <span className={styles.matrixHabitIcon} style={{ borderColor: habit.color || "var(--ink)" }} aria-hidden="true">
        {habit.icon || "✨"}
      </span>
      <span className={styles.matrixHabitName}>{habit.name}</span>
    </>
  );

  return (
    <div className={styles.matrixWrap}>
      <div className={styles.matrixScroll}>
        <div
          className={styles.matrixGrid}
          data-density={density}
          role="grid"
          aria-label={`Habit matrix for ${monthLabel}`}
          style={{ "--matrix-days": matrix.daysInMonth } as CSSProperties}
        >
          <div className={styles.matrixRowLine} style={{ gridTemplateColumns }} role="row">
            <div className={styles.matrixCornerCell} role="columnheader">
              Habit
            </div>
            {matrix.columns.map((col, i) => (
              <div
                key={col.dateKey}
                role="columnheader"
                className={styles.matrixHeaderCell}
                data-today={col.isToday}
                data-week-parity={weekParityForColumn[i]}
                title={`${col.dateKey}: ${col.completedCount} of ${col.scheduledCount} habits completed`}
              >
                <span>{WEEKDAY_SHORT[col.weekday]}</span>
                <span>{col.day}</span>
              </div>
            ))}
            <div className={`${styles.matrixHeaderTotalCell} ${styles.matrixStatFirst}`} role="columnheader" title="Current streak (days)">
              <span aria-hidden="true">🔥</span>
              <span className={styles.visuallyHidden}>Current streak</span>
            </div>
            <div className={styles.matrixHeaderTotalCell} role="columnheader" title="Completion this month">
              %
            </div>
          </div>

          {matrix.rows.map((row) => {
            const streak = streaks[row.habit.id] ?? { current: 0, longest: 0 };
            return (
              <div className={styles.matrixRowLine} style={{ gridTemplateColumns }} key={row.habit.id} role="row">
                <div className={styles.matrixHabitCell} role="rowheader">
                  {onEditHabit ? (
                    <button
                      type="button"
                      className={styles.matrixHabitBtn}
                      onClick={() => onEditHabit(row.habit)}
                      aria-label={`Edit ${row.habit.name}`}
                      title={`${row.habit.name} (edit)`}
                    >
                      {habitLabel(row.habit)}
                    </button>
                  ) : (
                    habitLabel(row.habit)
                  )}
                </div>
                {row.cells.map((cell, i) => {
                  const interactive = cell.status === "complete" || cell.status === "missed" || cell.status === "pending";
                  const label = `${row.habit.name}, ${cell.dateKey}: ${CELL_STATUS_LABEL[cell.status]}`;
                  return (
                    <button
                      type="button"
                      key={cell.dateKey}
                      role="gridcell"
                      className={styles.matrixDayCell}
                      data-status={cell.status}
                      data-today={cell.dateKey === todayKey}
                      data-week-parity={weekParityForColumn[i]}
                      disabled={!interactive}
                      onClick={() => interactive && void onToggleCheckIn(row.habit.id, cell.dateKey)}
                      aria-label={label}
                      title={label}
                    >
                      {cell.status === "complete" ? <span aria-hidden="true">✓</span> : null}
                    </button>
                  );
                })}
                <div
                  className={`${styles.matrixRowTotalCell} ${styles.matrixStatFirst}`}
                  role="gridcell"
                  data-active={streak.current > 0}
                  title={`Current streak ${streak.current} days, longest ${streak.longest} days`}
                  aria-label={`${row.habit.name}: current streak ${streak.current} days, longest ${streak.longest} days`}
                >
                  {streak.current}
                </div>
                <div
                  className={styles.matrixRowTotalCell}
                  role="gridcell"
                  aria-label={
                    row.scheduledCount > 0
                      ? `${row.habit.name}: ${row.percent}% complete this month, ${row.completedCount} of ${row.scheduledCount}`
                      : `${row.habit.name}: nothing scheduled yet this month`
                  }
                  title={row.scheduledCount > 0 ? `${row.completedCount} of ${row.scheduledCount} scheduled days` : "Nothing scheduled yet"}
                >
                  {row.scheduledCount > 0 ? `${row.percent}%` : "—"}
                </div>
              </div>
            );
          })}

          {/* Blank cells fill the rest of the card so the section keeps its full
              height without stretching the habit rows. Decorative only. */}
          <div className={`${styles.matrixRowLine} ${styles.matrixFillerRow}`} style={{ gridTemplateColumns }} aria-hidden="true">
            <div className={styles.matrixFillerName} />
            {matrix.columns.map((col, i) => (
              <div
                key={col.dateKey}
                className={styles.matrixFillerCell}
                data-today={col.isToday}
                data-week-parity={weekParityForColumn[i]}
              />
            ))}
            <div className={`${styles.matrixFillerStat} ${styles.matrixStatFirst}`} />
            <div className={styles.matrixFillerStat} />
          </div>
        </div>
      </div>

      <div className={styles.matrixLegend}>
        <span><i className={styles.legendDot} data-legend="complete" />Done</span>
        <span><i className={styles.legendDot} data-legend="missed" />Missed</span>
        <span><i className={styles.legendDot} data-legend="pending" />Due today</span>
        <span><i className={styles.legendDot} data-legend="unscheduled" />Not scheduled</span>
        <span><i className={styles.legendDot} data-legend="inactive" />Not started / upcoming</span>
        <span className={styles.matrixLegendHint}>Tap a day to log or undo · 🔥 current streak · % this month</span>
      </div>
    </div>
  );
}
