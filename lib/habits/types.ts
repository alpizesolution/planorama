export type HabitScheduleType = "everyday" | "weekdays" | "weekends" | "custom";

export type Habit = {
  id: string;
  name: string;
  icon?: string;
  /** Hex color used for category tinting across the dashboard widget and Habit Tracker page. */
  color?: string;
  /** Free-text category label used for grouping/filtering in the All Habits view. */
  category?: string;
  description?: string;
  scheduleType: HabitScheduleType;
  customDays: number[]; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  target?: string;
  reminderTime?: string;
  /** Manual sort order for the All Habits view; lower sorts first. Falls back to createdAt order when absent. */
  sortOrder?: number;
  archived: boolean;
  createdAt: string; // ISO string
  updatedAt: string; // ISO string
};

export type NewHabitInput = {
  name: string;
  icon?: string;
  color?: string;
  category?: string;
  description?: string;
  scheduleType?: HabitScheduleType;
  customDays?: number[];
  target?: string;
  reminderTime?: string;
  sortOrder?: number;
};

/** Approved Dopamine-palette swatches offered for habit category colors. */
export const HABIT_COLOR_SWATCHES: { name: string; value: string }[] = [
  { name: "Pink", value: "#ff3d8b" },
  { name: "Yellow", value: "#ffe14d" },
  { name: "Lime", value: "#b8f04a" },
  { name: "Orange", value: "#ff7a1a" },
  { name: "Blue", value: "#3b5bff" },
  { name: "Purple", value: "#b98cff" },
  { name: "Sky", value: "#7cc4ff" },
  { name: "Habits Green", value: "#268c56" },
  { name: "Coral", value: "#f46a38" },
  { name: "Lavender", value: "#dca4eb" },
];

export type HabitCheckIn = {
  id: string;
  habitId: string;
  date: string; // YYYY-MM-DD local calendar date
  completed: boolean;
  completedAt: string; // ISO string
};

export type HabitStats = {
  currentStreak: number;
  longestStreak: number;
  totalCompletions: number;
  completionRate: number; // 0 to 100 percentage
  isScheduledToday: boolean;
  isCompletedToday: boolean;
};
