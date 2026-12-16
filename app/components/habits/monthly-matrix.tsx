"use client";

import { useMemo, useState } from "react";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import type { Habit, HabitCheckIn } from "@/lib/habits/types";
import { buildMonthlyMatrix, type MatrixCell } from "@/lib/habits/monthly-matrix-utils";
import { parseDateKey } from "@/lib/habits/streak-utils";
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

export function MonthlyMatrix({
  habits,
  checkIns,
  todayKey,
  weekStartsOn,
  density,
  onToggleCheckIn,
}: {
  habits: Habit[];
  checkIns: HabitCheckIn[];
  todayKey: string;
  weekStartsOn: 0 | 1 | 6;
  density: HabitsDensity;
  onToggleCheckIn: (habitId: string, dateKey: string) => Promise<void> | void;
}) {
  const today = parseDateKey(todayKey);
  const [monthOffset, setMonthOffset] = useState(0);

  const viewDate = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const monthLabel = viewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const matrix = useMemo(
    () => buildMonthlyMatrix(habits, checkIns, year, month, todayKey, weekStartsOn),
    [habits, checkIns, year, month, todayKey, weekStartsOn]
  );

  const cellSize = density === "compact" ? 22 : 30;
  const nameColWidth = density === "compact" ? 110 : 150;
  const gridTemplateColumns = `${nameColWidth}px repeat(${matrix.daysInMonth}, ${cellSize}px) 52px`;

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

  return (
    <div className={styles.matrixWrap}>
      <div className={styles.matrixToolbar}>
        <div className={styles.calendarNav} style={{ marginBottom: 0 }}>
          <button
            type="button"
            className="icon-button"
            onClick={() => setMonthOffset((v) => v - 1)}
            aria-label="Previous month"
          >
            <CaretLeft size={16} weight="bold" />
          </button>
          <strong>{monthLabel}</strong>
          <button
            type="button"
            className="icon-button"
            onClick={() => setMonthOffset((v) => v + 1)}
            aria-label="Next month"
          >
            <CaretRight size={16} weight="bold" />
          </button>
        </div>
        {monthOffset !== 0 && (
          <button type="button" className={styles.prefToggleBtn} onClick={() => setMonthOffset(0)}>
            Back to this month
          </button>
        )}
      </div>

      <div className={styles.matrixScroll}>
        <div className={styles.matrixGrid} data-density={density} role="grid" aria-label={`Habit matrix for ${monthLabel}`}>
          <div className={styles.matrixRowLine} style={{ gridTemplateColumns }}>
            <div className={styles.matrixCornerCell}>Habit</div>
            {matrix.columns.map((col, i) => (
              <div
                key={col.dateKey}
                className={styles.matrixHeaderCell}
                data-today={col.isToday}
                title={`${col.dateKey}: ${col.completedCount} of ${col.scheduledCount} habits completed`}
                style={{ backgroundColor: weekParityForColumn[i] === 1 ? "color-mix(in srgb, var(--surface-2) 70%, #fff)" : undefined }}
              >
                <span>{WEEKDAY_SHORT[col.weekday]}</span>
                <span>{col.day}</span>
              </div>
            ))}
            <div className={styles.matrixHeaderTotalCell}>%</div>
          </div>

          {matrix.rows.map((row) => (
            <div className={styles.matrixRowLine} style={{ gridTemplateColumns }} key={row.habit.id}>
              <div className={styles.matrixHabitCell} title={row.habit.name}>
                <span
                  className={styles.matrixHabitIcon}
                  style={{ borderColor: row.habit.color || "var(--ink)" }}
                  aria-hidden="true"
                >
                  {row.habit.icon || "✨"}
                </span>
                <span className={styles.matrixHabitName}>{row.habit.name}</span>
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
                    {cell.status === "complete" ? "✓" : null}
                  </button>
                );
              })}
              <div className={styles.matrixRowTotalCell}>
                {row.scheduledCount > 0 ? `${row.percent}%` : "—"}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.matrixLegend}>
        <span><i className={styles.legendDot} style={{ background: "var(--lime)" }} />Completed</span>
        <span><i className={styles.legendDot} style={{ background: "#ffd9d9" }} />Missed</span>
        <span><i className={styles.legendDot} style={{ background: "#fff", borderStyle: "dashed" }} />Pending today</span>
        <span><i className={styles.legendDot} style={{ background: "#f2ede3", opacity: .45 }} />Unscheduled</span>
        <span><i className={styles.legendDot} style={{ background: "#f8f5ee", opacity: .4 }} />Before habit started / upcoming</span>
      </div>
    </div>
  );
}
