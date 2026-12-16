"use client";

import { useEffect, useMemo, useState } from "react";
import { CaretLeft, CaretRight, Gear, Plus } from "@phosphor-icons/react";
import type { Habit, HabitCheckIn } from "@/lib/habits/types";
import {
  archiveHabit,
  createHabit,
  deleteHabit,
  reorderHabits,
  setCheckInProgress,
  toggleCheckIn,
  unarchiveHabit,
  updateHabit,
} from "@/lib/habits/habit-service";
import { buildMonthlyMatrix } from "@/lib/habits/monthly-matrix-utils";
import { calculateHabitsOverview } from "@/lib/habits/streak-calendar-utils";
import { getHabitStartDateKey, getPastDays, isHabitScheduledForDate, parseDateKey } from "@/lib/habits/streak-utils";
import {
  ANALYTICS_SECTION_IDS,
  DEFAULT_HABITS_UI_PREFERENCES,
  readHabitsUiPreferences,
  writeHabitsUiPreferences,
  type AnalyticsSectionId,
} from "@/lib/habits/ui-preferences";
import { AllHabitsTab } from "./all-habits-tab";
import { HabitFormModal, type HabitFormSubmitValues } from "./habit-form-modal";
import { MonthlyMatrix } from "./monthly-matrix";
import { DailyProgressChart, WeeklyProgressChart } from "./progress-charts";
import { WeeklyHabitsSection } from "./weekly-habits-section";
import { HabitStreakCard } from "./habit-streak-card";
import { StreakCalendar } from "./streak-calendar";
import { ActivityHeatmap } from "./activity-heatmap";
import { WaterGlassTracker } from "./water-glass-tracker";
import styles from "./habit-tracker.module.css";

const ANALYTICS_SECTION_LABELS: Record<AnalyticsSectionId, string> = {
  matrix: "Matrix",
  dailyProgress: "Daily progress",
  weeklyProgress: "Weekly progress",
  weeklyHabits: "Weekly habits",
  heatmap: "Heatmap",
};

export type HabitTrackerScrollTarget = "streaks";

export function HabitTrackerPage({
  habits,
  checkIns,
  todayKey,
  weekStartsOn,
  scrollTarget,
  onScrollTargetHandled,
  onRefresh,
  showToast,
  onError,
}: {
  habits: Habit[];
  checkIns: HabitCheckIn[];
  todayKey: string;
  weekStartsOn: 0 | 1 | 6;
  scrollTarget?: HabitTrackerScrollTarget | null;
  onScrollTargetHandled?: () => void;
  onRefresh: () => void | Promise<void>;
  showToast: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [uiPrefs, setUiPrefs] = useState(DEFAULT_HABITS_UI_PREFERENCES);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);

  useEffect(() => {
    setUiPrefs(readHabitsUiPreferences());
  }, []);

  useEffect(() => {
    if (!scrollTarget) return;
    const id = scrollTarget === "streaks" ? "habit-tracker-streaks" : null;
    const el = id ? document.getElementById(id) : null;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    onScrollTargetHandled?.();
  }, [scrollTarget, onScrollTargetHandled]);

  const updatePrefs = (patch: Partial<typeof uiPrefs>) => {
    setUiPrefs((prev) => {
      const next = { ...prev, ...patch };
      writeHabitsUiPreferences(next);
      return next;
    });
  };

  const toggleAnalyticsSection = (id: AnalyticsSectionId) => {
    const current = uiPrefs.visibleAnalyticsSections;
    const next = current.includes(id) ? current.filter((s) => s !== id) : [...current, id];
    updatePrefs({ visibleAnalyticsSections: next });
  };

  const sectionVisible = (id: AnalyticsSectionId) => uiPrefs.showAnalytics && uiPrefs.visibleAnalyticsSections.includes(id);

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const [selectedHabitId, setSelectedHabitId] = useState<string | null>(null);
  const selectedHabit = useMemo(
    () => habits.find((h) => h.id === selectedHabitId) || activeHabits[0] || null,
    [habits, selectedHabitId, activeHabits]
  );

  const today = useMemo(() => parseDateKey(todayKey), [todayKey]);
  const viewDate = useMemo(() => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1), [today, monthOffset]);
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const monthLabel = viewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });

  const matrix = useMemo(
    () => buildMonthlyMatrix(activeHabits, checkIns, year, month, todayKey, weekStartsOn),
    [activeHabits, checkIns, year, month, todayKey, weekStartsOn]
  );

  const overview = useMemo(() => calculateHabitsOverview(habits, checkIns, todayKey), [habits, checkIns, todayKey]);

  const monthTotals = useMemo(() => {
    let scheduled = 0;
    let completed = 0;
    for (const col of matrix.columns) {
      scheduled += col.scheduledCount;
      completed += col.completedCount;
    }
    return {
      scheduled,
      completed,
      percent: scheduled > 0 ? Math.round((completed / scheduled) * 100) : 0,
    };
  }, [matrix]);

  const past30Days = useMemo(() => getPastDays(30, todayKey), [todayKey]);
  const selectedCompletedDates = useMemo(() => {
    if (!selectedHabit) return new Set<string>();
    return new Set(checkIns.filter((c) => c.habitId === selectedHabit.id && c.completed).map((c) => c.date));
  }, [checkIns, selectedHabit]);

  const selectedTodayProgress = useMemo(() => {
    if (!selectedHabit) return 0;
    const todayCheckIn = checkIns.find((c) => c.habitId === selectedHabit.id && c.date === todayKey);
    if (typeof todayCheckIn?.progress === "number") return todayCheckIn.progress;
    return todayCheckIn?.completed ? selectedHabit.goalCount ?? 8 : 0;
  }, [checkIns, selectedHabit, todayKey]);

  const existingCategories = useMemo(() => {
    const set = new Set<string>();
    for (const h of habits) if (h.category) set.add(h.category);
    return Array.from(set).sort();
  }, [habits]);

  const openAddModal = () => {
    setEditingHabit(null);
    setIsModalOpen(true);
  };
  const openEditModal = (habit: Habit) => {
    setEditingHabit(habit);
    setIsModalOpen(true);
  };

  const handleToggleCheckIn = async (habitId: string, dateKey: string) => {
    try {
      const { completed } = await toggleCheckIn(habitId, dateKey);
      await onRefresh();
      showToast(completed ? `Completed for ${dateKey}` : `Undone for ${dateKey}`);
    } catch {
      onError("Failed to update check-in history.");
    }
  };

  const handleSetProgress = async (habitId: string, dateKey: string, nextProgress: number) => {
    try {
      const result = await setCheckInProgress(habitId, dateKey, nextProgress);
      await onRefresh();
      if (result.completed) showToast(`Goal reached for ${dateKey}`);
    } catch {
      onError("Failed to update habit progress.");
    }
  };

  const handleSubmitForm = async (values: HabitFormSubmitValues) => {
    if (editingHabit) {
      await updateHabit(editingHabit.id, values);
      showToast(`Updated habit "${values.name}"`);
    } else {
      await createHabit(values);
      showToast(`Created new habit "${values.name}"`);
    }
    await onRefresh();
    setIsModalOpen(false);
  };

  const handleArchive = async (habit: Habit) => {
    try {
      await archiveHabit(habit.id);
      await onRefresh();
      showToast(`Archived habit "${habit.name}". History is preserved.`);
    } catch {
      onError("Could not archive habit.");
    }
  };

  const handleUnarchive = async (habit: Habit) => {
    try {
      await unarchiveHabit(habit.id);
      await onRefresh();
      showToast(`Restored habit "${habit.name}"`);
    } catch {
      onError("Could not restore habit.");
    }
  };

  const handleDelete = async (habit: Habit) => {
    if (typeof window !== "undefined" && !window.confirm(`Delete habit "${habit.name}"? Historical check-ins will remain saved.`)) {
      return;
    }
    try {
      await deleteHabit(habit.id);
      await onRefresh();
      showToast(`Deleted habit "${habit.name}"`);
    } catch {
      onError("Could not delete habit.");
    }
  };

  const handleReorder = async (orderedIds: string[]) => {
    try {
      await reorderHabits(orderedIds);
      await onRefresh();
    } catch {
      onError("Could not save habit order.");
    }
  };

  return (
    <div className={styles.page} id="habit-tracker-page">
      <div className={styles.header}>
        <div className={styles.headerTitle}>
          <span className="section-kicker">LIFE SPACES</span>
          <h1>
            Habit Tracker <span className="heading-period">.</span>
          </h1>
        </div>

        <div className={styles.headerActions}>
          <div className={styles.calendarNav} style={{ marginBottom: 0 }}>
            <button type="button" className="icon-button" onClick={() => setMonthOffset((v) => v - 1)} aria-label="Previous month">
              <CaretLeft size={16} weight="bold" />
            </button>
            <strong>{monthLabel}</strong>
            <button type="button" className="icon-button" onClick={() => setMonthOffset((v) => v + 1)} aria-label="Next month">
              <CaretRight size={16} weight="bold" />
            </button>
            {monthOffset !== 0 && (
              <button type="button" className={styles.prefToggleBtn} onClick={() => setMonthOffset(0)}>
                This month
              </button>
            )}
          </div>

          <button type="button" className="habits-add-btn" onClick={openAddModal} aria-label="Add new habit">
            <Plus size={16} weight="bold" />
            <span>Add Habit</span>
          </button>

          <div className={styles.customizeAnchor}>
            <button
              type="button"
              className={`${styles.prefToggleBtn} ${isCustomizeOpen ? styles.active : ""}`}
              onClick={() => setIsCustomizeOpen((v) => !v)}
              aria-pressed={isCustomizeOpen}
              aria-label="Customize Habit Tracker display"
              title="Customize display"
            >
              <Gear size={15} weight="bold" />
            </button>

            {isCustomizeOpen && (
              <div className={styles.customizePanel} aria-label="Habit Tracker display settings">
                <button
                  type="button"
                  className={`${styles.prefToggleBtn} ${uiPrefs.density === "compact" ? "active" : ""}`}
                  onClick={() => updatePrefs({ density: uiPrefs.density === "compact" ? "comfortable" : "compact" })}
                  aria-pressed={uiPrefs.density === "compact"}
                >
                  {uiPrefs.density === "compact" ? "Comfortable density" : "Compact density"}
                </button>
                <button
                  type="button"
                  className={`${styles.prefToggleBtn} ${uiPrefs.showAnalytics ? "active" : ""}`}
                  onClick={() => updatePrefs({ showAnalytics: !uiPrefs.showAnalytics })}
                  aria-pressed={uiPrefs.showAnalytics}
                >
                  {uiPrefs.showAnalytics ? "Hide analytics sections" : "Show analytics sections"}
                </button>
                {uiPrefs.showAnalytics &&
                  ANALYTICS_SECTION_IDS.filter((id) => id !== "matrix").map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`${styles.categoryChip} ${uiPrefs.visibleAnalyticsSections.includes(id) ? "active" : ""}`}
                      onClick={() => toggleAnalyticsSection(id)}
                      aria-pressed={uiPrefs.visibleAnalyticsSections.includes(id)}
                    >
                      {ANALYTICS_SECTION_LABELS[id]}
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fixed-height, no-page-scroll grid on desktop: stats strip on top, matrix + aside side-by-side below.
          Falls back to normal stacked/scrollable flow on tablet/mobile (see CSS). */}
      <div className={styles.mainGrid}>
        {/* Section B — Progress overview */}
        <div className={styles.overviewGrid} aria-label="Habit progress overview">
          <div className={styles.overviewTile}>
            <span className={styles.overviewTileNum}>{monthTotals.percent}%</span>
            This month
          </div>
          <div className={styles.overviewTile}>
            <span className={styles.overviewTileNum}>
              {monthTotals.completed}/{monthTotals.scheduled}
            </span>
            Completed / scheduled
          </div>
          <div className={styles.overviewTile}>
            <span className={styles.overviewTileNum}>{overview.bestCurrentStreak}</span>
            Current streak
          </div>
          <div className={styles.overviewTile}>
            <span className={styles.overviewTileNum}>{overview.bestLongestStreak}</span>
            Longest streak
          </div>
          <div className={styles.overviewTile}>
            <span className={styles.overviewTileNum}>{overview.weeklyConsistency}%</span>
            Weekly consistency
          </div>
        </div>

        {/* Section C — Monthly habit tracking matrix (centerpiece, internally scrollable both axes) */}
        <div className={styles.matrixPanel} id="habit-tracker-matrix">
          <h3>Monthly habit matrix</h3>
          {activeHabits.length === 0 ? (
            <p className={styles.emptyState}>Create a habit to see the monthly tracking matrix.</p>
          ) : (
            <MonthlyMatrix
              habits={activeHabits}
              matrix={matrix}
              monthLabel={monthLabel}
              todayKey={todayKey}
              density={uiPrefs.density}
              onToggleCheckIn={handleToggleCheckIn}
            />
          )}
        </div>

        {/* Aside — everything else (charts, weekly habits, streaks/history, habit management),
            stacked in one internally scrollable column so the page itself never scrolls. */}
        <div className={styles.asideStack}>
          {/* Section D & E — Daily / weekly progress */}
          {(sectionVisible("dailyProgress") || sectionVisible("weeklyProgress")) && (
            <div className={styles.chartsGrid}>
              {sectionVisible("dailyProgress") && <DailyProgressChart columns={matrix.columns} />}
              {sectionVisible("weeklyProgress") && <WeeklyProgressChart weekGroups={matrix.weekGroups} />}
            </div>
          )}

          {sectionVisible("weeklyHabits") && (
            <div>
              <h3>Weekly habits</h3>
              <WeeklyHabitsSection habits={activeHabits} checkIns={checkIns} todayKey={todayKey} />
            </div>
          )}

          {/* Section F — Streaks & History */}
          <div id="habit-tracker-streaks" className={styles.streaksSection}>
            <h3>Streaks &amp; history</h3>

            {habits.length === 0 ? (
              <p className={styles.emptyState}>Create a habit to start tracking streaks and history.</p>
            ) : (
              <>
                <div className={styles.streakCardGrid}>
                  {habits.map((habit) => (
                    <HabitStreakCard
                      key={habit.id}
                      habit={habit}
                      checkIns={checkIns}
                      todayKey={todayKey}
                      selected={selectedHabit?.id === habit.id}
                      onSelect={() => setSelectedHabitId(habit.id)}
                    />
                  ))}
                </div>

                {selectedHabit && selectedHabit.habitType === "counter" && (
                  <div>
                    <h4>
                      {selectedHabit.icon || "💧"} {selectedHabit.name} — today
                    </h4>
                    <WaterGlassTracker
                      habit={selectedHabit}
                      progress={selectedTodayProgress}
                      goal={selectedHabit.goalCount ?? 8}
                      onChange={(next) => void handleSetProgress(selectedHabit.id, todayKey, next)}
                      size="lg"
                    />
                  </div>
                )}

                {selectedHabit && (
                  <div>
                    <h4>
                      Focused habit calendar — {selectedHabit.icon || "✨"} {selectedHabit.name}
                    </h4>
                    <StreakCalendar habits={[selectedHabit]} checkIns={checkIns} todayKey={todayKey} weekStartsOn={weekStartsOn} />
                  </div>
                )}

                {sectionVisible("heatmap") && (
                  <div>
                    <h4>Habit activity heatmap</h4>
                    <ActivityHeatmap habits={activeHabits} checkIns={checkIns} todayKey={todayKey} />
                  </div>
                )}

                {selectedHabit && (
                  <div>
                    <h4>
                      {selectedHabit.icon || "✨"} {selectedHabit.name} — history
                    </h4>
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
                              onClick={() => void handleToggleCheckIn(selectedHabit.id, dateKey)}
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
              </>
            )}
          </div>

          {/* Section G — Habit management */}
          <div id="habit-tracker-management">
            <h3>Habit management</h3>
            <AllHabitsTab
              habits={habits}
              checkIns={checkIns}
              todayKey={todayKey}
              viewMode={uiPrefs.viewMode}
              density={uiPrefs.density}
              onSetViewMode={(viewMode) => updatePrefs({ viewMode })}
              onSetDensity={(density) => updatePrefs({ density })}
              onAdd={openAddModal}
              onEdit={openEditModal}
              onArchive={(h) => void handleArchive(h)}
              onUnarchive={(h) => void handleUnarchive(h)}
              onDelete={(h) => void handleDelete(h)}
              onReorder={(ids) => void handleReorder(ids)}
            />
          </div>
        </div>
      </div>

      {isModalOpen && (
        <HabitFormModal
          editingHabit={editingHabit}
          existingCategories={existingCategories}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleSubmitForm}
        />
      )}
    </div>
  );
}
