export type HabitScheduleType = "everyday" | "weekdays" | "weekends" | "custom";

/**
 * How a habit's daily completion is tracked. "boolean" (default) is the existing
 * tap-to-complete behavior. "counter" tracks a numeric 0..goalCount progress per
 * day (e.g. glasses of water) and is considered complete once progress reaches
 * goalCount. This is a stable, explicit flag — never infer counter behavior from
 * a habit's display name.
 */
export type HabitTrackingType = "boolean" | "counter";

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
  /** Defaults to "boolean" when absent. */
  habitType?: HabitTrackingType;
  /** Daily numeric goal for "counter" habits (e.g. 8 for "8 glasses of water"). Ignored for "boolean" habits. */
  goalCount?: number;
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
  habitType?: HabitTrackingType;
  goalCount?: number;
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
  /**
   * Numeric progress for that day, used by "counter" habits (e.g. glasses of
   * water drunk so far). Absent/undefined for plain boolean habits. `completed`
   * stays the single source of truth for streak/calendar math; `progress` is
   * additional detail for counter-habit UI.
   */
  progress?: number;
};

export type HabitStats = {
  currentStreak: number;
  longestStreak: number;
  totalCompletions: number;
  completionRate: number; // 0 to 100 percentage
  isScheduledToday: boolean;
  isCompletedToday: boolean;
};
