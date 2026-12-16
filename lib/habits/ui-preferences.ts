export type HabitsDensity = "comfortable" | "compact";
export type HabitsViewMode = "list" | "card";

export type AnalyticsSectionId = "matrix" | "dailyProgress" | "weeklyProgress" | "weeklyHabits" | "heatmap";

export const ANALYTICS_SECTION_IDS: AnalyticsSectionId[] = [
  "matrix",
  "dailyProgress",
  "weeklyProgress",
  "weeklyHabits",
  "heatmap",
];

export type HabitsUiPreferences = {
  density: HabitsDensity;
  viewMode: HabitsViewMode;
  showAnalytics: boolean;
  visibleAnalyticsSections: AnalyticsSectionId[];
};

export const DEFAULT_HABITS_UI_PREFERENCES: HabitsUiPreferences = {
  density: "comfortable",
  viewMode: "card",
  showAnalytics: true,
  visibleAnalyticsSections: [...ANALYTICS_SECTION_IDS],
};

const HABITS_UI_PREFS_KEY = "planorama:habits:ui-preferences:v1";

let memoryPrefs: HabitsUiPreferences | null = null;

function getStorage(): Storage | null {
  if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  if (typeof localStorage !== "undefined") return localStorage;
  return null;
}

function normalize(parsed: Partial<HabitsUiPreferences>): HabitsUiPreferences {
  const visibleAnalyticsSections = Array.isArray(parsed.visibleAnalyticsSections)
    ? parsed.visibleAnalyticsSections.filter((id): id is AnalyticsSectionId =>
        ANALYTICS_SECTION_IDS.includes(id as AnalyticsSectionId)
      )
    : [...ANALYTICS_SECTION_IDS];

  return {
    density: parsed.density === "compact" ? "compact" : "comfortable",
    viewMode: parsed.viewMode === "list" ? "list" : "card",
    showAnalytics: typeof parsed.showAnalytics === "boolean" ? parsed.showAnalytics : true,
    visibleAnalyticsSections,
  };
}

export function readHabitsUiPreferences(): HabitsUiPreferences {
  try {
    const storage = getStorage();
    if (!storage) return memoryPrefs ?? DEFAULT_HABITS_UI_PREFERENCES;
    const raw = storage.getItem(HABITS_UI_PREFS_KEY);
    if (!raw) return DEFAULT_HABITS_UI_PREFERENCES;
    return normalize(JSON.parse(raw) as Partial<HabitsUiPreferences>);
  } catch {
    return DEFAULT_HABITS_UI_PREFERENCES;
  }
}

export function writeHabitsUiPreferences(next: HabitsUiPreferences): void {
  // Normalize before caching so the in-memory fallback (used when storage is
  // unavailable, e.g. privacy mode or this test environment) can't bypass
  // the same validation applied on every storage-backed read.
  const normalized = normalize(next);
  memoryPrefs = normalized;
  try {
    const storage = getStorage();
    storage?.setItem(HABITS_UI_PREFS_KEY, JSON.stringify(normalized));
  } catch {
    // Non-fatal: UI preferences are a nice-to-have, not core data.
  }
}
