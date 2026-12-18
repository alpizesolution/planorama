export const POMODORO_STATE_KEY = "planorama.pomodoro.state";
export const POMODORO_HISTORY_KEY = "planorama.pomodoro.history";
export const POMODORO_SETTINGS_KEY = "planorama.pomodoro.settings";
export const POMODORO_NOTIFIED_PREFIX = "planorama.pomodoro.notified.";

/** The parts of the Web Storage API that Pomodoro uses, so tests can pass an in-memory store. */
export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** localStorage, or null where the browser blocks it (for example some private modes). */
export function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Parse a stored JSON value. Missing, unreadable or invalid JSON gives undefined. Never throws. */
export function readStoredJson(storage: StorageLike | null, key: string): unknown {
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(key);
    if (raw === null) return undefined;
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

/** Write a JSON value. Returns false instead of throwing when storage is full or blocked. */
export function writeStoredJson(storage: StorageLike | null, key: string, value: unknown): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Key that records that the completion of one session revision already alerted the user. */
export function notificationKey(sessionId: string, revision: number): string {
  return `${POMODORO_NOTIFIED_PREFIX}${sessionId}:${revision}`;
}

/** Claims that could not be written to storage, so a retry in this tab still alerts only once. */
const unsavedClaims = new Set<string>();
const MAX_UNSAVED_CLAIMS = 50;

/**
 * Mark a completion as alerted. Returns true only the first time for a key, so
 * a completion alerts at most once even if it is retried. When storage cannot be
 * written the claim is remembered in memory instead.
 */
export function claimNotification(storage: StorageLike | null, key: string): boolean {
  if (!storage) return true;
  if (unsavedClaims.has(key)) return false;
  try {
    if (storage.getItem(key) === "1") return false;
    storage.setItem(key, "1");
  } catch {
    // Storage is full or blocked: alert now and remember it for this tab only.
    unsavedClaims.add(key);
    if (unsavedClaims.size > MAX_UNSAVED_CLAIMS) {
      const oldest = unsavedClaims.values().next().value;
      if (oldest !== undefined) unsavedClaims.delete(oldest);
    }
  }
  return true;
}

/**
 * Remove notification records other than the one to keep. These records hold no
 * user data; without cleanup one is left behind for every completed session.
 * Returns the number removed. Never throws.
 */
export function pruneNotificationKeys(storage: StorageLike | null, keepKey: string | null): number {
  if (!storage) return 0;
  const stale: string[] = [];
  try {
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key && key.startsWith(POMODORO_NOTIFIED_PREFIX) && key !== keepKey) stale.push(key);
    }
  } catch {
    return 0;
  }
  let removed = 0;
  for (const key of stale) {
    try {
      storage.removeItem(key);
      removed += 1;
    } catch {
      // Keep going; a record that cannot be removed now is retried on the next cleanup.
    }
  }
  return removed;
}
