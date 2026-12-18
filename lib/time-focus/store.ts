/**
 * Atomic-as-possible read-modify-write over localStorage, shared by every window.
 *
 * Every mutation re-reads the latest stored value, applies a change function to it, then writes the
 * result — so two windows editing different records, or one window firing many quick actions, never
 * overwrite each other with a stale copy. Where the Web Locks API exists, mutations are also
 * serialized across tabs/windows; otherwise the synchronous read-modify-write is the fallback.
 *
 * Conflict rule (documented, unavoidable): two windows changing the SAME record at nearly the same
 * time resolve as last-writer-wins for that record only; every other record is preserved.
 */
export interface KeyValueStorage { getItem(k: string): string | null; setItem(k: string, v: string): void }

const LOCK_NAME = "planorama.timefocus.store";

export function readStored<T>(key: string, sanitize: (raw: unknown) => T, storage: KeyValueStorage | null = defaultStorage()): T {
  let parsed: unknown = null;
  try {
    const raw = storage?.getItem(key);
    parsed = raw ? JSON.parse(raw) : null;
  } catch { /* corrupt JSON → treated as empty */ }
  return sanitize(parsed);
}

/** Sync read-modify-write. Writes only when the stored text actually changes (this also persists corruption cleanup). */
export function mutateStored<T>(key: string, sanitize: (raw: unknown) => T, change: (current: T) => T, storage: KeyValueStorage | null = defaultStorage()): T {
  const next = change(readStored(key, sanitize, storage));
  try {
    const text = JSON.stringify(next);
    if (storage && storage.getItem(key) !== text) storage.setItem(key, text);
  } catch { /* quota/unavailable: in-memory state still updates */ }
  return next;
}

/** Runs `fn` under the cross-window lock when available, else immediately. FIFO per window. */
export function withStoreLock<R>(fn: () => R): Promise<R> {
  const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
  if (locks?.request) return locks.request(LOCK_NAME, () => fn()) as Promise<R>;
  try { return Promise.resolve(fn()); } catch (e) { return Promise.reject(e); }
}

function defaultStorage(): KeyValueStorage | null {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
}
