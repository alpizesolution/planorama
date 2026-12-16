import type { SettingsSectionId } from "@/app/components/settings/settings-workspace";

export type AppView =
  | "dashboard"
  | "day"
  | "month"
  | "year"
  | "yearline"
  | "agenda"
  | "week"
  | "workWeek"
  | "kanban"
  | "holidays"
  | "settings"
  | "habits";

export const DEFAULT_VIEW: AppView = "dashboard";

export const NAV_VIEWS: { id: AppView; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "workWeek", label: "Work Weeks" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
  { id: "yearline", label: "Yearline" },
  { id: "agenda", label: "Agenda" },
  { id: "kanban", label: "Board" },
  { id: "holidays", label: "Holidays" },
];

export type HabitsTabId = "today" | "all" | "streaks";

export const DEFAULT_HABITS_TAB: HabitsTabId = "today";

export const HABITS_TABS: { id: HabitsTabId; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "all", label: "All Habits" },
  { id: "streaks", label: "Streaks & History" },
];

export function isValidHabitsTab(tab: unknown): tab is HabitsTabId {
  return typeof tab === "string" && HABITS_TABS.some((t) => t.id === tab);
}

/**
 * Validates whether a given string is a supported application view.
 */
export function isValidView(view: unknown): view is AppView {
  if (typeof view !== "string") return false;
  return NAV_VIEWS.some((v) => v.id === view) || view === "settings" || view === "holidays" || view === "habits";
}

/**
 * Resolves the application view, settings section, and habits tab from a URL query string or URLSearchParams.
 * If no view or an invalid view is provided, safely defaults to "dashboard".
 */
export function resolveViewFromUrl(
  search: string | URLSearchParams | null | undefined
): { view: AppView; section?: SettingsSectionId; tab?: HabitsTabId } {
  if (!search) {
    return { view: DEFAULT_VIEW };
  }
  const params = typeof search === "string" ? new URLSearchParams(search.startsWith("?") ? search.slice(1) : search) : search;
  const rawView = params.get("view");
  const rawSection = params.get("section") as SettingsSectionId | null;
  const rawTab = params.get("tab");
  const tab = isValidHabitsTab(rawTab) ? rawTab : undefined;

  if (isValidView(rawView)) {
    return {
      view: rawView,
      section: rawSection || undefined,
      tab,
    };
  }

  return {
    view: DEFAULT_VIEW,
    section: rawSection || undefined,
    tab,
  };
}

/**
 * Builds the URL search parameters string or relative URL path for a target view.
 * Default view ("dashboard") removes the redundant ?view parameter to keep the root URL clean ("/").
 */
export function buildViewRelativeUrl(
  view: AppView,
  options?: {
    section?: SettingsSectionId;
    tab?: HabitsTabId;
    currentSearch?: string;
    pathname?: string;
  }
): string {
  const basePath = options?.pathname || "/";
  const params = new URLSearchParams(options?.currentSearch || "");

  if (view === DEFAULT_VIEW) {
    params.delete("view");
  } else {
    params.set("view", view);
  }

  if (view === "settings" && options?.section) {
    params.set("section", options.section);
  } else {
    params.delete("section");
  }

  if (view === "habits" && options?.tab && options.tab !== DEFAULT_HABITS_TAB) {
    params.set("tab", options.tab);
  } else {
    params.delete("tab");
  }

  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}
