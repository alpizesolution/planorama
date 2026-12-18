import type { StorageLike } from "./storage";

export const POMODORO_LOCK = "planorama-pomodoro-owner";
export const POMODORO_LEASE_KEY = "planorama.pomodoro.lease";
const LEASE_MS = 4000;
const DEFAULT_WAIT_MS = 1000;
const DEFAULT_POLL_MS = 50;

type LockManagerLike = {
  request<T>(name: string, options: { mode: "exclusive" }, callback: () => Promise<T>): Promise<T>;
};

export function hasWebLocks(value: unknown): value is LockManagerLike {
  return Boolean(value && typeof (value as LockManagerLike).request === "function");
}

export interface CoordinationOptions {
  /** Lock manager to use. Defaults to navigator.locks; pass null to force the localStorage fallback. */
  locks?: unknown;
  /** Storage for the fallback lease. Defaults to localStorage. */
  storage?: StorageLike | null;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  /** How long the fallback waits for another holder before going ahead without the lease. */
  waitMs?: number;
  pollMs?: number;
  warn?: (message: string) => void;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

function readLease(storage: StorageLike): { owner: string; expiresAt: number } | null {
  try {
    const raw = storage.getItem(POMODORO_LEASE_KEY);
    if (!raw) return null;
    const lease = JSON.parse(raw) as { owner?: unknown; expiresAt?: unknown };
    if (typeof lease.owner !== "string" || typeof lease.expiresAt !== "number") return null;
    return { owner: lease.owner, expiresAt: lease.expiresAt };
  } catch {
    return null;
  }
}

/**
 * Run `operation` while holding the Pomodoro ownership lock.
 *
 * With Web Locks this is exclusive across tabs. Without Web Locks a localStorage
 * lease is used instead. That fallback is best-effort and NOT atomic: two tabs
 * can both believe they hold it. It waits a short time for another holder, then
 * runs the operation anyway and logs a warning, so a user action is never
 * dropped. Callers still check revisions, which is what keeps history and
 * alerts from being duplicated.
 *
 * If Web Locks exist but `request` rejects before it runs the operation (for
 * example in a sandboxed frame), the fallback is used instead. Once the
 * operation has started it is never run a second time: its own error, or a
 * later lock error, is rethrown.
 */
export async function withPomodoroCoordination<T>(
  operation: () => Promise<T>,
  options: CoordinationOptions = {}
): Promise<T> {
  const warn = options.warn ?? ((message: string) => console.warn(message));
  const locks = options.locks !== undefined
    ? options.locks
    : typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: unknown }).locks : undefined;
  if (hasWebLocks(locks)) {
    let started = false;
    try {
      return await locks.request(POMODORO_LOCK, { mode: "exclusive" }, () => {
        started = true;
        return operation();
      });
    } catch (error) {
      if (started) throw error;
      warn(`Planorama Pomodoro: Web Locks were unavailable (${error instanceof Error ? error.message : "request rejected"}); using the localStorage lease.`);
    }
  }

  const storage = options.storage !== undefined ? options.storage : defaultStorage();
  if (!storage) return operation();

  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const waitMs = options.waitMs ?? DEFAULT_WAIT_MS;
  const pollMs = options.pollMs ?? DEFAULT_POLL_MS;
  const owner = String(now()) + "-" + Math.random().toString(36).slice(2);
  const deadline = now() + waitMs;
  let acquired = false;

  for (;;) {
    const lease = readLease(storage);
    if (!lease || lease.expiresAt <= now()) {
      try {
        storage.setItem(POMODORO_LEASE_KEY, JSON.stringify({ owner, expiresAt: now() + LEASE_MS }));
        acquired = readLease(storage)?.owner === owner;
      } catch {
        acquired = false;
      }
      if (!acquired) warn("Planorama Pomodoro: could not record the coordination lease; continuing best-effort.");
      break;
    }
    if (now() >= deadline) {
      warn("Planorama Pomodoro: another tab is still holding the coordination lease; continuing best-effort.");
      break;
    }
    await sleep(pollMs);
  }

  try {
    return await operation();
  } finally {
    if (acquired) {
      try {
        if (readLease(storage)?.owner === owner) storage.removeItem(POMODORO_LEASE_KEY);
      } catch {
        // The lease expires on its own after a few seconds.
      }
    }
  }
}

export function parseStoredJson<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
