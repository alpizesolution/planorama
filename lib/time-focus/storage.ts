/** Safe localStorage helpers: SSR-safe, quota-safe, corruption-safe. */
export const TF_KEYS = {
  prefs: "planorama.timefocus.prefs",
  cities: "planorama.timefocus.cities",
  alarms: "planorama.timefocus.alarms",
  timers: "planorama.timefocus.timers",
  stopwatch: "planorama.timefocus.stopwatch",
  rings: "planorama.timefocus.rings",
  soundLease: "planorama.timefocus.soundLease",
  /** Legacy (base64 in localStorage). Migrated to IndexedDB and removed. */
  legacyCustomSound: "planorama.timefocus.customSound",
  /** Legacy claim-key prefix from the first implementation. Removed on startup. */
  legacyRangPrefix: "planorama.timefocus.rang.",
  tab: "planorama.timefocus.tab",
} as const;

export function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function makeId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `tf-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
