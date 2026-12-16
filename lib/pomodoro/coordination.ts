export const POMODORO_LOCK = "planorama-pomodoro-owner";
export const POMODORO_LEASE_KEY = "planorama.pomodoro.lease";
const LEASE_MS = 4000;

type LockManagerLike = {
  request<T>(name: string, options: { mode: "exclusive" }, callback: () => Promise<T>): Promise<T>;
};

export function hasWebLocks(value: unknown): value is LockManagerLike {
  return Boolean(value && typeof (value as LockManagerLike).request === "function");
}

export async function withPomodoroCoordination<T>(operation: () => Promise<T>): Promise<T> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (hasWebLocks(locks)) {
    return locks.request(POMODORO_LOCK, { mode: "exclusive" }, operation);
  }

  const owner = String(Date.now()) + "-" + Math.random().toString(36).slice(2);
  const now = Date.now();
  const current = localStorage.getItem(POMODORO_LEASE_KEY);
  if (current) {
    try {
      const lease = JSON.parse(current) as { owner: string; expiresAt: number };
      if (lease.expiresAt > now && lease.owner !== owner) {
        throw new Error("Another Planorama tab currently owns the Pomodoro session.");
      }
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Another")) throw error;
    }
  }
  localStorage.setItem(POMODORO_LEASE_KEY, JSON.stringify({ owner, expiresAt: now + LEASE_MS }));
  try {
    return await operation();
  } finally {
    const latest = localStorage.getItem(POMODORO_LEASE_KEY);
    if (latest?.includes(owner)) localStorage.removeItem(POMODORO_LEASE_KEY);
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
