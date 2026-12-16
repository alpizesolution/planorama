import type { Habit, HabitCheckIn, HabitStats, NewHabitInput } from "./types";
import {
  readHabitsFromStorage,
  writeHabitsToStorage,
  readCheckInsFromStorage,
  writeCheckInsToStorage,
  validateHabit,
} from "./storage";
import { calculateHabitStats } from "./streak-utils";
import { generateId } from "../schedule/id";

export async function getHabits(): Promise<Habit[]> {
  return readHabitsFromStorage();
}

export async function createHabit(input: NewHabitInput): Promise<Habit> {
  const name = input.name.trim();
  if (!name) {
    throw new Error("Habit name is required.");
  }

  const now = new Date().toISOString();
  const newHabit: Habit = validateHabit({
    id: generateId(),
    name,
    icon: input.icon?.trim() || undefined,
    color: input.color?.trim() || undefined,
    category: input.category?.trim() || undefined,
    description: input.description?.trim() || undefined,
    scheduleType: input.scheduleType || "everyday",
    customDays: input.customDays && input.customDays.length > 0 ? input.customDays : [0, 1, 2, 3, 4, 5, 6],
    target: input.target?.trim() || undefined,
    reminderTime: input.reminderTime?.trim() || undefined,
    sortOrder: input.sortOrder,
    habitType: input.habitType,
    goalCount: input.goalCount,
    archived: false,
    createdAt: now,
    updatedAt: now,
  });

  const habits = readHabitsFromStorage();
  writeHabitsToStorage([...habits, newHabit]);
  return newHabit;
}

export async function updateHabit(id: string, updates: Partial<Habit>): Promise<Habit> {
  const habits = readHabitsFromStorage();
  const existing = habits.find((h) => h.id === id);
  if (!existing) {
    throw new Error(`Habit not found with id: ${id}`);
  }

  const updated: Habit = validateHabit({
    ...existing,
    ...updates,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: new Date().toISOString(),
  });

  const nextList = habits.map((h) => (h.id === id ? updated : h));
  writeHabitsToStorage(nextList);
  return updated;
}

export async function archiveHabit(id: string): Promise<Habit> {
  return updateHabit(id, { archived: true });
}

export async function unarchiveHabit(id: string): Promise<Habit> {
  return updateHabit(id, { archived: false });
}

/**
 * Persists a custom display order for the given habit ids by writing sequential
 * sortOrder values. Habits not included keep their existing sortOrder.
 */
export async function reorderHabits(orderedIds: string[]): Promise<Habit[]> {
  const habits = readHabitsFromStorage();
  const orderMap = new Map(orderedIds.map((id, index) => [id, index]));
  const nextList = habits.map((h) =>
    orderMap.has(h.id) ? { ...h, sortOrder: orderMap.get(h.id), updatedAt: new Date().toISOString() } : h
  );
  writeHabitsToStorage(nextList);
  return nextList;
}

export async function deleteHabit(id: string, purgeCheckIns = false): Promise<void> {
  const habits = readHabitsFromStorage();
  writeHabitsToStorage(habits.filter((h) => h.id !== id));

  if (purgeCheckIns) {
    const checkIns = readCheckInsFromStorage();
    writeCheckInsToStorage(checkIns.filter((c) => c.habitId !== id));
  }
}

export async function getCheckIns(): Promise<HabitCheckIn[]> {
  return readCheckInsFromStorage();
}

export async function toggleCheckIn(
  habitId: string,
  dateKey: string
): Promise<{ checkIn: HabitCheckIn; completed: boolean }> {
  if (!habitId) throw new Error("habitId is required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new Error("dateKey must be in YYYY-MM-DD format");
  }

  const checkIns = readCheckInsFromStorage();
  const existingIndex = checkIns.findIndex((c) => c.habitId === habitId && c.date === dateKey);
  const goalCount = readHabitsFromStorage().find((h) => h.id === habitId)?.goalCount;

  let nextCompleted = true;
  let resultItem: HabitCheckIn;
  const now = new Date().toISOString();

  if (existingIndex >= 0) {
    const existing = checkIns[existingIndex];
    nextCompleted = !existing.completed;
    resultItem = {
      ...existing,
      completed: nextCompleted,
      completedAt: now,
      progress: goalCount !== undefined ? (nextCompleted ? goalCount : 0) : existing.progress,
    };
    checkIns[existingIndex] = resultItem;
  } else {
    resultItem = {
      id: `${habitId}:${dateKey}`,
      habitId,
      date: dateKey,
      completed: true,
      completedAt: now,
      progress: goalCount !== undefined ? goalCount : undefined,
    };
    checkIns.push(resultItem);
  }

  writeCheckInsToStorage(checkIns);
  return { checkIn: resultItem, completed: nextCompleted };
}

export async function setCheckIn(
  habitId: string,
  dateKey: string,
  completed: boolean
): Promise<HabitCheckIn> {
  if (!habitId) throw new Error("habitId is required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new Error("dateKey must be in YYYY-MM-DD format");
  }

  const checkIns = readCheckInsFromStorage();
  const existingIndex = checkIns.findIndex((c) => c.habitId === habitId && c.date === dateKey);
  const goalCount = readHabitsFromStorage().find((h) => h.id === habitId)?.goalCount;
  const now = new Date().toISOString();

  let item: HabitCheckIn;
  if (existingIndex >= 0) {
    item = {
      ...checkIns[existingIndex],
      completed,
      completedAt: now,
      progress: goalCount !== undefined ? (completed ? goalCount : 0) : checkIns[existingIndex].progress,
    };
    checkIns[existingIndex] = item;
  } else {
    item = {
      id: `${habitId}:${dateKey}`,
      habitId,
      date: dateKey,
      completed,
      completedAt: now,
      progress: goalCount !== undefined ? (completed ? goalCount : 0) : undefined,
    };
    checkIns.push(item);
  }

  writeCheckInsToStorage(checkIns);
  return item;
}

/**
 * Sets a counter habit's numeric progress for a given day (e.g. glasses of
 * water drunk so far). Clamps to [0, habit.goalCount] and derives `completed`
 * from whether progress reached the goal, keeping streak/calendar math (which
 * only reads `completed`) correct for free. Falls back to a goal of 8 if the
 * habit has no configured goalCount.
 */
export async function setCheckInProgress(
  habitId: string,
  dateKey: string,
  progress: number
): Promise<HabitCheckIn> {
  if (!habitId) throw new Error("habitId is required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new Error("dateKey must be in YYYY-MM-DD format");
  }

  const habit = readHabitsFromStorage().find((h) => h.id === habitId);
  const goalCount = habit?.goalCount ?? 8;
  const clamped = Math.max(0, Math.min(goalCount, Math.round(progress)));

  const checkIns = readCheckInsFromStorage();
  const existingIndex = checkIns.findIndex((c) => c.habitId === habitId && c.date === dateKey);
  const now = new Date().toISOString();
  const completed = clamped >= goalCount;

  let item: HabitCheckIn;
  if (existingIndex >= 0) {
    item = { ...checkIns[existingIndex], completed, completedAt: now, progress: clamped };
    checkIns[existingIndex] = item;
  } else {
    item = { id: `${habitId}:${dateKey}`, habitId, date: dateKey, completed, completedAt: now, progress: clamped };
    checkIns.push(item);
  }

  writeCheckInsToStorage(checkIns);
  return item;
}

export async function getHabitStats(
  habit: Habit,
  referenceDate?: Date | string
): Promise<HabitStats> {
  const checkIns = readCheckInsFromStorage();
  return calculateHabitStats(habit, checkIns, referenceDate);
}
