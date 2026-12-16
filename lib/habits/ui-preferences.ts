export type HabitsDensity = "comfortable" | "compact";
export type HabitsViewMode = "list" | "card";

export type HabitsUiPreferences = {
  density: HabitsDensity;
  viewMode: HabitsViewMode;
  showAnalytics: boolean;
};

export const DEFAULT_HABITS_UI_PREFERENCES: HabitsUiPreferences = {
  density: "comfortable",
  viewMode: "card",
  showAnalytics: true,
};

const HABITS_UI_PREFS_KEY = "planorama:habits:ui-preferences:v1";

let memoryPrefs: HabitsUiPreferences | null = null;

function getStorage(): Storage | null {
  if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  if (typeof localStorage !== "undefined") return localStorage;
  return null;
}

function normalize(parsed: Partial<HabitsUiPreferences>): HabitsUiPreferences {
  return {
    density: parsed.density === "compact" ? "compact" : "comfortable",
    viewMode: parsed.viewMode === "list" ? "list" : "card",
    showAnalytics: typeof parsed.showAnalytics === "boolean" ? parsed.showAnalytics : true,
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
  memoryPrefs = next;
  try {
    const storage = getStorage();
    storage?.setItem(HABITS_UI_PREFS_KEY, JSON.stringify(next));
  } catch {
    // Non-fatal: UI preferences are a nice-to-have, not core data.
  }
}
