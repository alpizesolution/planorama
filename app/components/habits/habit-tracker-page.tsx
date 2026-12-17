"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CaretLeft, CaretRight, Gear, Plus, X } from "@phosphor-icons/react";
import type { Habit, HabitCheckIn, HabitTrackingType } from "@/lib/habits/types";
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
import { calculateHabitStats, parseDateKey } from "@/lib/habits/streak-utils";
import {
  DEFAULT_HABITS_UI_PREFERENCES,
  readHabitsUiPreferences,
  writeHabitsUiPreferences,
} from "@/lib/habits/ui-preferences";
import { AllHabitsTab } from "./all-habits-tab";
import { HabitFormModal, type HabitFormSubmitValues } from "./habit-form-modal";
import { MonthlyMatrix, type MatrixHabitStreak } from "./monthly-matrix";
import { WaterGlassTracker } from "./water-glass-tracker";
import styles from "./habit-tracker.module.css";

/** Side slots for daily-count habits shown as glasses beside the matrix. */
const COUNTER_SLOTS = 2;

export type HabitTrackerScrollTarget = "streaks";

/**
 * Habit Tracker workspace: compact header, one summary strip, the full-month
 * habit matrix as the primary surface, and a small water-intake glass for the
 * configured counter habit. Habit management (edit / archive / delete /
 * reorder) lives behind the existing Settings control and the habit names in
 * the matrix, so the page itself stays one screen on desktop.
 */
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
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);
  const [counterSlotIds, setCounterSlotIds] = useState<(string | null)[]>([]);
  const [newHabitType, setNewHabitType] = useState<HabitTrackingType | undefined>(undefined);
  const customizeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setUiPrefs(readHabitsUiPreferences());
  }, []);

  useEffect(() => {
    if (!scrollTarget) return;
    const el = scrollTarget === "streaks" ? document.getElementById("habit-tracker-streaks") : null;
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
    onScrollTargetHandled?.();
  }, [scrollTarget, onScrollTargetHandled]);

  // Close the settings popover on outside click or Escape.
  useEffect(() => {
    if (!isCustomizeOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (customizeRef.current && !customizeRef.current.contains(e.target as Node)) setIsCustomizeOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsCustomizeOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isCustomizeOpen]);

  useEffect(() => {
    if (!isManageOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      // The habit form opens on top of this dialog and handles its own Escape.
      if (e.key === "Escape" && !isModalOpen) setIsManageOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isManageOpen, isModalOpen]);

  const updatePrefs = (patch: Partial<typeof uiPrefs>) => {
    setUiPrefs((prev) => {
      const next = { ...prev, ...patch };
      writeHabitsUiPreferences(next);
      return next;
    });
  };

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);

  const counterHabits = useMemo(() => activeHabits.filter((h) => h.habitType === "counter"), [activeHabits]);
  // Two side slots for daily-count habits (the water glass and one more).
  // A slot shows the habit picked for it, else the next unused count habit,
  // else an "Add a count habit" button.
  const counterSlots = useMemo(() => {
    const picked: (Habit | null)[] = [];
    const used = new Set<string>();
    for (let slot = 0; slot < COUNTER_SLOTS; slot++) {
      const chosen = counterHabits.find((h) => h.id === counterSlotIds[slot] && !used.has(h.id));
      const next = chosen ?? counterHabits.find((h) => !used.has(h.id)) ?? null;
      if (next) used.add(next.id);
      picked.push(next);
    }
    return picked;
  }, [counterHabits, counterSlotIds]);
  const counterProgress = (habit: Habit) => {
    const goal = habit.goalCount ?? 8;
    const todayCheckIn = checkIns.find((c) => c.habitId === habit.id && c.date === todayKey);
    if (typeof todayCheckIn?.progress === "number") return todayCheckIn.progress;
    return todayCheckIn?.completed ? goal : 0;
  };
  const chooseCounterForSlot = (slot: number, habitId: string) => {
    setCounterSlotIds((prev) => {
      const next = [...prev];
      next[slot] = habitId;
      return next;
    });
  };

  const today = useMemo(() => parseDateKey(todayKey), [todayKey]);
  const viewDate = useMemo(() => new Date(today.getFullYear(), today.getMonth() + monthOffset, 1), [today, monthOffset]);
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const monthLabel = viewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const monthShort = viewDate.toLocaleDateString("en-US", { month: "long" });

  const matrix = useMemo(
    () => buildMonthlyMatrix(activeHabits, checkIns, year, month, todayKey, weekStartsOn),
    [activeHabits, checkIns, year, month, todayKey, weekStartsOn]
  );

  const overview = useMemo(() => calculateHabitsOverview(habits, checkIns, todayKey), [habits, checkIns, todayKey]);

  const streaks = useMemo(() => {
    const map: Record<string, MatrixHabitStreak> = {};
    for (const habit of activeHabits) {
      const stats = calculateHabitStats(habit, checkIns, todayKey);
      map[habit.id] = { current: stats.currentStreak, longest: stats.longestStreak };
    }
    return map;
  }, [activeHabits, checkIns, todayKey]);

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

  const existingCategories = useMemo(() => {
    const set = new Set<string>();
    for (const h of habits) if (h.category) set.add(h.category);
    return Array.from(set).sort();
  }, [habits]);

  const openAddModal = () => {
    setEditingHabit(null);
    setNewHabitType(undefined);
    setIsModalOpen(true);
  };
  const openAddCounterModal = () => {
    setEditingHabit(null);
    setNewHabitType("counter");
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
      <header className={styles.header}>
        <div className={styles.headerTitle}>
          <span className="section-kicker">LIFE SPACES</span>
          <h1>
            Habit Tracker <span className="heading-period">.</span>
          </h1>
        </div>

        <div className={styles.headerActions}>
          <div className={styles.monthNav}>
            <button type="button" className="icon-button" onClick={() => setMonthOffset((v) => v - 1)} aria-label="Previous month">
              <CaretLeft size={16} weight="bold" />
            </button>
            <strong aria-live="polite">{monthLabel}</strong>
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

          <div className={styles.customizeAnchor} ref={customizeRef}>
            <button
              type="button"
              className={`${styles.prefToggleBtn} ${styles.gearBtn} ${isCustomizeOpen ? styles.active : ""}`}
              onClick={() => setIsCustomizeOpen((v) => !v)}
              aria-expanded={isCustomizeOpen}
              aria-haspopup="true"
              aria-label="Habit Tracker settings"
              title="Settings"
            >
              <Gear size={15} weight="bold" />
            </button>

            {isCustomizeOpen && (
              <div className={styles.customizePanel} role="group" aria-label="Habit Tracker settings">
                <button
                  type="button"
                  className={styles.menuItem}
                  onClick={() => {
                    setIsCustomizeOpen(false);
                    setIsManageOpen(true);
                  }}
                >
                  Manage habits
                  <span>Edit, reorder, archive or delete</span>
                </button>
                <button
                  type="button"
                  className={styles.menuItem}
                  onClick={() => updatePrefs({ density: uiPrefs.density === "compact" ? "comfortable" : "compact" })}
                  aria-pressed={uiPrefs.density === "compact"}
                >
                  {uiPrefs.density === "compact" ? "Roomier rows" : "Compact rows"}
                  <span>Matrix row height</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className={styles.summaryStrip} aria-label={`Habit summary for ${monthLabel}`}>
        <div className={`${styles.summaryItem} ${styles.summaryMain}`}>
          <span className={styles.summaryValue}>{monthTotals.percent}%</span>
          <div className={styles.summaryMainBody}>
            <span className={styles.summaryLabel}>{monthShort} completion</span>
            <div
              className={styles.summaryTrack}
              role="progressbar"
              aria-label={`${monthShort} completion`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={monthTotals.percent}
            >
              <span style={{ width: `${monthTotals.percent}%` }} />
            </div>
          </div>
        </div>
        <div className={styles.summaryItem}>
          <span className={styles.summaryValue}>
            {monthTotals.completed}
            <small>/{monthTotals.scheduled}</small>
          </span>
          <span className={styles.summaryLabel}>Check-ins done</span>
        </div>
        <div className={styles.summaryItem}>
          <span className={styles.summaryValue}>
            <span aria-hidden="true">🔥</span> {overview.bestCurrentStreak}
            <small>d</small>
          </span>
          <span className={styles.summaryLabel}>Best current streak</span>
        </div>
        <div className={styles.summaryItem}>
          <span className={styles.summaryValue}>
            <span aria-hidden="true">🏆</span> {overview.bestLongestStreak}
            <small>d</small>
          </span>
          <span className={styles.summaryLabel}>Longest streak</span>
        </div>
      </div>

      <div className={styles.workspace}>
        <section className={styles.matrixPanel} id="habit-tracker-streaks" aria-label="Monthly habit matrix">
          {activeHabits.length === 0 ? (
            <div className={styles.matrixWrap}>
              <p className={styles.emptyState}>Create a habit to see the monthly tracking matrix.</p>
            </div>
          ) : (
            <MonthlyMatrix
              habits={activeHabits}
              matrix={matrix}
              monthLabel={monthLabel}
              todayKey={todayKey}
              density={uiPrefs.density}
              streaks={streaks}
              onToggleCheckIn={handleToggleCheckIn}
              onEditHabit={openEditModal}
            />
          )}
        </section>

        <aside className={styles.counterStack} aria-label="Daily counts">
          {counterSlots.map((habit, slot) =>
            habit ? (
              <section key={habit.id} className={styles.waterCard} aria-label={`${habit.name}, today`}>
                <div className={styles.waterHead}>
                  <span className={styles.waterTitle} title={habit.name}>
                    <span aria-hidden="true">{habit.icon || "💧"}</span> {habit.name}
                  </span>
                  {counterHabits.length > COUNTER_SLOTS && (
                    <select
                      className={styles.waterSelect}
                      value={habit.id}
                      onChange={(e) => chooseCounterForSlot(slot, e.target.value)}
                      aria-label={`Choose the count habit for slot ${slot + 1}`}
                    >
                      {counterHabits.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <WaterGlassTracker
                  habit={habit}
                  progress={counterProgress(habit)}
                  goal={habit.goalCount ?? 8}
                  onChange={(next) => void handleSetProgress(habit.id, todayKey, next)}
                  size="md"
                />
                {counterProgress(habit) < (habit.goalCount ?? 8) && (
                  <span className={styles.waterMeta}>
                    {(habit.goalCount ?? 8) - counterProgress(habit)} to go today
                  </span>
                )}
              </section>
            ) : (
              <button
                key={`empty-${slot}`}
                type="button"
                className={styles.counterEmptySlot}
                onClick={openAddCounterModal}
                aria-label="Add a count habit, like glasses of water or vitamins"
              >
                <span className={styles.counterEmptyPlus} aria-hidden="true">+</span>
                <span className={styles.counterEmptyTitle}>Add a count habit</span>
                <span className={styles.counterEmptyHint}>Vitamins, steps, pages…</span>
              </button>
            )
          )}
        </aside>
      </div>

      {isManageOpen && (
        <div className="modal-overlay" onClick={() => setIsManageOpen(false)} role="presentation">
          <div
            className={`modal-card habit-modal ${styles.manageModal}`}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Manage habits"
          >
            <div className="modal-header">
              <h3>Manage Habits</h3>
              <button type="button" className="modal-close" onClick={() => setIsManageOpen(false)} aria-label="Close">
                <X size={20} />
              </button>
            </div>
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
      )}

      {isModalOpen && (
        <HabitFormModal
          editingHabit={editingHabit}
          defaultHabitType={newHabitType}
          existingCategories={existingCategories}
          onClose={() => setIsModalOpen(false)}
          onSubmit={handleSubmitForm}
        />
      )}
    </div>
  );
}
