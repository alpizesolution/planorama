"use client";

import { useEffect, useMemo, useState } from "react";
import { ChartBar, ListChecks, SquaresFour } from "@phosphor-icons/react";
import type { Habit, HabitCheckIn } from "@/lib/habits/types";
import {
  archiveHabit,
  createHabit,
  deleteHabit,
  reorderHabits,
  toggleCheckIn,
  unarchiveHabit,
  updateHabit,
} from "@/lib/habits/habit-service";
import { HABITS_TABS, type HabitsTabId } from "@/lib/calendar/view-routing";
import {
  ANALYTICS_SECTION_IDS,
  DEFAULT_HABITS_UI_PREFERENCES,
  readHabitsUiPreferences,
  writeHabitsUiPreferences,
  type AnalyticsSectionId,
  type HabitsDensity,
  type HabitsViewMode,
} from "@/lib/habits/ui-preferences";
import { TodayTab } from "./today-tab";
import { AllHabitsTab } from "./all-habits-tab";
import { StreaksHistoryTab } from "./streaks-history-tab";
import { HabitFormModal, type HabitFormSubmitValues } from "./habit-form-modal";
import styles from "./habit-tracker.module.css";

const TAB_ICONS: Record<HabitsTabId, typeof SquaresFour> = {
  today: SquaresFour,
  all: ListChecks,
  streaks: ChartBar,
};

const ANALYTICS_SECTION_LABELS: Record<AnalyticsSectionId, string> = {
  matrix: "Matrix",
  dailyProgress: "Daily progress",
  weeklyProgress: "Weekly progress",
  weeklyHabits: "Weekly habits",
  heatmap: "Heatmap",
};

export function HabitTrackerPage({
  habits,
  checkIns,
  todayKey,
  weekStartsOn,
  activeTab,
  onTabChange,
  onRefresh,
  showToast,
  onError,
}: {
  habits: Habit[];
  checkIns: HabitCheckIn[];
  todayKey: string;
  weekStartsOn: 0 | 1 | 6;
  activeTab: HabitsTabId;
  onTabChange: (tab: HabitsTabId) => void;
  onRefresh: () => void | Promise<void>;
  showToast: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [uiPrefs, setUiPrefs] = useState(DEFAULT_HABITS_UI_PREFERENCES);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);

  useEffect(() => {
    setUiPrefs(readHabitsUiPreferences());
  }, []);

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

  const handleToggleToday = async (habit: Habit) => {
    try {
      await toggleCheckIn(habit.id, todayKey);
      await onRefresh();
    } catch {
      onError("Could not update habit check-in. Please try again.");
    }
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
        <div className={styles.tabBar} role="tablist" aria-label="Habit Tracker sections">
          {HABITS_TABS.map((tab) => {
            const TabIcon = TAB_ICONS[tab.id];
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                className={`${styles.tabBtn} ${activeTab === tab.id ? styles.active : ""}`}
                onClick={() => onTabChange(tab.id)}
              >
                <TabIcon size={15} weight="bold" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeTab === "today" && (
        <TodayTab
          habits={habits}
          checkIns={checkIns}
          todayKey={todayKey}
          density={uiPrefs.density}
          viewMode={uiPrefs.viewMode}
          onToggle={(habit) => void handleToggleToday(habit)}
          onEdit={openEditModal}
          onQuickAdd={openAddModal}
        />
      )}

      {activeTab === "all" && (
        <AllHabitsTab
          habits={habits}
          checkIns={checkIns}
          todayKey={todayKey}
          viewMode={uiPrefs.viewMode}
          density={uiPrefs.density}
          onSetViewMode={(viewMode: HabitsViewMode) => updatePrefs({ viewMode })}
          onSetDensity={(density: HabitsDensity) => updatePrefs({ density })}
          onAdd={openAddModal}
          onEdit={openEditModal}
          onArchive={(h) => void handleArchive(h)}
          onUnarchive={(h) => void handleUnarchive(h)}
          onDelete={(h) => void handleDelete(h)}
          onReorder={(ids) => void handleReorder(ids)}
        />
      )}

      {activeTab === "streaks" && (
        <>
          <div className={styles.filterRow} style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className={`${styles.prefToggleBtn} ${uiPrefs.density === "compact" ? "active" : ""}`}
              onClick={() => updatePrefs({ density: uiPrefs.density === "compact" ? "comfortable" : "compact" })}
              aria-pressed={uiPrefs.density === "compact"}
            >
              {uiPrefs.density === "compact" ? "Comfortable density" : "Compact density"}
            </button>
            {uiPrefs.showAnalytics &&
              ANALYTICS_SECTION_IDS.map((id) => (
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
            <button
              type="button"
              className={`${styles.prefToggleBtn} ${uiPrefs.showAnalytics ? "active" : ""}`}
              onClick={() => updatePrefs({ showAnalytics: !uiPrefs.showAnalytics })}
              aria-pressed={uiPrefs.showAnalytics}
            >
              {uiPrefs.showAnalytics ? "Hide analytics" : "Show analytics"}
            </button>
          </div>
          <StreaksHistoryTab
            habits={habits}
            checkIns={checkIns}
            todayKey={todayKey}
            weekStartsOn={weekStartsOn}
            showAnalytics={uiPrefs.showAnalytics}
            density={uiPrefs.density}
            visibleAnalyticsSections={uiPrefs.visibleAnalyticsSections}
            onToggleCheckIn={handleToggleCheckIn}
          />
        </>
      )}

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
