"use client";

import { useMemo, useState } from "react";
import { ArrowCounterClockwise, Archive, CaretDown, CaretUp, PencilSimple, Plus, Trash } from "@phosphor-icons/react";
import type { Habit, HabitCheckIn } from "@/lib/habits/types";
import { calculateHabitStats } from "@/lib/habits/streak-utils";
import type { HabitsDensity, HabitsViewMode } from "@/lib/habits/ui-preferences";
import styles from "./habit-tracker.module.css";

function sortHabits(habits: Habit[]): Habit[] {
  return [...habits].sort((a, b) => {
    const aOrder = a.sortOrder ?? Number.MAX_SAFE_INTEGER;
    const bOrder = b.sortOrder ?? Number.MAX_SAFE_INTEGER;
    if (aOrder !== bOrder) return aOrder - bOrder;
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function AllHabitsTab({
  habits,
  checkIns,
  todayKey,
  viewMode,
  density,
  onSetViewMode,
  onSetDensity,
  onAdd,
  onEdit,
  onArchive,
  onUnarchive,
  onDelete,
  onReorder,
}: {
  habits: Habit[];
  checkIns: HabitCheckIn[];
  todayKey: string;
  viewMode: HabitsViewMode;
  density: HabitsDensity;
  onSetViewMode: (mode: HabitsViewMode) => void;
  onSetDensity: (density: HabitsDensity) => void;
  onAdd: () => void;
  onEdit: (habit: Habit) => void;
  onArchive: (habit: Habit) => void;
  onUnarchive: (habit: Habit) => void;
  onDelete: (habit: Habit) => void;
  onReorder: (orderedIds: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const h of habits) if (h.category) set.add(h.category);
    return Array.from(set).sort();
  }, [habits]);

  const filtered = useMemo(() => {
    const scopeSource = habits.filter((h) => h.archived === showArchived);
    const sorted = sortHabits(scopeSource);
    const q = search.trim().toLowerCase();
    return sorted.filter((h) => {
      if (categoryFilter && h.category !== categoryFilter) return false;
      if (!q) return true;
      return h.name.toLowerCase().includes(q) || (h.description || "").toLowerCase().includes(q);
    });
  }, [habits, showArchived, categoryFilter, search]);

  const move = (habitId: string, direction: -1 | 1) => {
    const activeSorted = sortHabits(habits.filter((h) => !h.archived));
    const idx = activeSorted.findIndex((h) => h.id === habitId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= activeSorted.length) return;
    const next = [...activeSorted];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    onReorder(next.map((h) => h.id));
  };

  return (
    <div>
      <div className={styles.filterRow}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search habits..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search habits"
        />
        <button
          type="button"
          className={`${styles.categoryChip} ${categoryFilter === null ? styles.active : ""}`}
          onClick={() => setCategoryFilter(null)}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c}
            type="button"
            className={`${styles.categoryChip} ${categoryFilter === c ? styles.active : ""}`}
            onClick={() => setCategoryFilter(c)}
          >
            {c}
          </button>
        ))}
        <button type="button" className={styles.prefToggleBtn} onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? "Viewing archived" : "View archived"}
        </button>
        <button
          type="button"
          className={styles.prefToggleBtn}
          onClick={() => onSetViewMode(viewMode === "card" ? "list" : "card")}
        >
          {viewMode === "card" ? "Card view" : "List view"}
        </button>
        <button
          type="button"
          className={styles.prefToggleBtn}
          onClick={() => onSetDensity(density === "comfortable" ? "compact" : "comfortable")}
        >
          {density === "comfortable" ? "Comfortable" : "Compact"}
        </button>
        <button type="button" className="habits-add-btn" onClick={onAdd} aria-label="Add new habit">
          <Plus size={16} weight="bold" />
          <span>Add Habit</span>
        </button>
      </div>

      <div
        className={styles.habitGrid}
        data-view={viewMode}
        data-density={density}
        style={{ marginTop: 12 }}
        role="list"
        aria-label={showArchived ? "Archived habits" : "Active habits"}
      >
        {filtered.length === 0 ? (
          <p className={styles.emptyState}>No habits match this filter.</p>
        ) : (
          filtered.map((habit, i) => {
            const stats = calculateHabitStats(habit, checkIns, todayKey);
            return (
              <div
                key={habit.id}
                role="listitem"
                className={styles.habitCard}
                style={{ borderLeftColor: habit.color || "var(--ink)" }}
              >
                {!showArchived && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <button
                      type="button"
                      className={styles.reorderBtn}
                      disabled={i === 0}
                      onClick={() => move(habit.id, -1)}
                      aria-label={`Move ${habit.name} up`}
                    >
                      <CaretUp size={13} />
                    </button>
                    <button
                      type="button"
                      className={styles.reorderBtn}
                      disabled={i === filtered.length - 1}
                      onClick={() => move(habit.id, 1)}
                      aria-label={`Move ${habit.name} down`}
                    >
                      <CaretDown size={13} />
                    </button>
                  </div>
                )}
                <span className={styles.habitCardIcon}>{habit.icon || "✨"}</span>
                <div className={styles.habitCardBody}>
                  <span className={styles.habitCardName}>{habit.name}</span>
                  <span className={styles.habitCardMeta}>
                    {habit.category ? `${habit.category} · ` : ""}
                    {stats.currentStreak}d streak · {stats.completionRate}% (30d)
                  </span>
                </div>
                <div className={styles.habitCardActions}>
                  <button type="button" className="habit-row-action-btn" onClick={() => onEdit(habit)} aria-label={`Edit ${habit.name}`} title="Edit">
                    <PencilSimple size={14} />
                  </button>
                  {habit.archived ? (
                    <button type="button" className="habit-row-action-btn" onClick={() => onUnarchive(habit)} aria-label={`Restore ${habit.name}`} title="Restore">
                      <ArrowCounterClockwise size={14} />
                    </button>
                  ) : (
                    <button type="button" className="habit-row-action-btn" onClick={() => onArchive(habit)} aria-label={`Archive ${habit.name}`} title="Archive">
                      <Archive size={14} />
                    </button>
                  )}
                  <button type="button" className="habit-row-action-btn danger" onClick={() => onDelete(habit)} aria-label={`Delete ${habit.name}`} title="Delete">
                    <Trash size={14} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
