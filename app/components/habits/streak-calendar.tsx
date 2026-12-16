"use client";

import { useMemo, useState } from "react";
import { CaretLeft, CaretRight } from "@phosphor-icons/react";
import type { Habit, HabitCheckIn } from "@/lib/habits/types";
import { buildMonthCalendar } from "@/lib/habits/streak-calendar-utils";
import { parseDateKey } from "@/lib/habits/streak-utils";
import styles from "./habit-tracker.module.css";

const WEEKDAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const STATUS_LABEL: Record<string, string> = {
  complete: "All scheduled habits completed",
  partial: "Some scheduled habits completed",
  pending: "Scheduled, not completed yet (today)",
  missed: "Scheduled habits missed",
  unscheduled: "No habits scheduled",
  future: "Upcoming",
  not_started: "Before this habit existed",
};

export function StreakCalendar({
  habits,
  checkIns,
  todayKey,
  weekStartsOn = 0,
  onSelectDate,
}: {
  habits: Habit[];
  checkIns: HabitCheckIn[];
  todayKey: string;
  weekStartsOn?: 0 | 1 | 6;
  onSelectDate?: (dateKey: string) => void;
}) {
  const today = parseDateKey(todayKey);
  const [monthOffset, setMonthOffset] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);

  const viewDate = new Date(today.getFullYear(), today.getMonth() + monthOffset, 1);
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const cells = useMemo(
    () => buildMonthCalendar(habits, checkIns, year, month, todayKey, weekStartsOn),
    [habits, checkIns, year, month, todayKey, weekStartsOn]
  );

  const orderedWeekdayNames = useMemo(() => {
    const arr = [...WEEKDAY_NAMES];
    return [...arr.slice(weekStartsOn), ...arr.slice(0, weekStartsOn)];
  }, [weekStartsOn]);

  const monthLabel = viewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const selectDate = (dateKey: string) => {
    setSelected(dateKey);
    onSelectDate?.(dateKey);
  };

  return (
    <div className={styles.calendarWrap}>
      <div className={styles.calendarNav}>
        <button type="button" className="icon-button" onClick={() => setMonthOffset((v) => v - 1)} aria-label="Previous month">
          <CaretLeft size={16} weight="bold" />
        </button>
        <strong>{monthLabel}</strong>
        <button type="button" className="icon-button" onClick={() => setMonthOffset((v) => v + 1)} aria-label="Next month">
          <CaretRight size={16} weight="bold" />
        </button>
      </div>

      <div className={styles.calendarGrid} role="grid" aria-label={`Habit completion calendar for ${monthLabel}`}>
        {orderedWeekdayNames.map((d) => (
          <div key={d} className={styles.calendarWeekday}>
            {d}
          </div>
        ))}
        {cells.map((cell) => {
          const dayNum = Number(cell.dateKey.slice(-2));
          const summary = `${cell.dateKey}: ${STATUS_LABEL[cell.status]}${
            cell.scheduledCount > 0 ? ` (${cell.completedCount} of ${cell.scheduledCount} habits)` : ""
          }`;
          return (
            <button
              type="button"
              key={cell.dateKey}
              role="gridcell"
              className={styles.calendarCell}
              data-status={cell.status}
              data-outside={!cell.inCurrentMonth}
              data-today={cell.isToday}
              data-selected={selected === cell.dateKey || undefined}
              onClick={() => selectDate(cell.dateKey)}
              aria-label={summary}
              title={summary}
            >
              <span>{dayNum}</span>
              <span className={styles.visuallyHidden}>{summary}</span>
            </button>
          );
        })}
      </div>

      <div className={styles.calendarLegend}>
        <span><i className={styles.legendDot} style={{ background: "var(--lime)" }} />Completed</span>
        <span><i className={styles.legendDot} style={{ background: "var(--yellow)" }} />Partial</span>
        <span><i className={styles.legendDot} style={{ background: "#ffd9d9" }} />Missed</span>
        <span><i className={styles.legendDot} style={{ background: "#fff", borderStyle: "dashed" }} />Pending today</span>
        <span><i className={styles.legendDot} style={{ background: "#fff", opacity: .4 }} />Unscheduled</span>
        <span><i className={styles.legendDot} style={{ background: "#f2ede3", opacity: .5 }} />Not started yet</span>
      </div>
    </div>
  );
}
