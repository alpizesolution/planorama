import type { StorageLike } from "./storage";

/** In-memory Web Storage for tests. Tabs that share one instance behave like same-origin tabs. */
export class MemoryStorage implements StorageLike {
  private readonly items = new Map<string, string>();
  failWrites = false;
  /** Keys whose writes fail while every other key still saves, to simulate a partial write. */
  readonly failKeys = new Set<string>();

  get length() {
    return this.items.size;
  }

  key(index: number) {
    return Array.from(this.items.keys())[index] ?? null;
  }

  getItem(key: string) {
    return this.items.has(key) ? this.items.get(key) as string : null;
  }

  setItem(key: string, value: string) {
    if (this.failWrites || this.failKeys.has(key)) {
      const error = new Error("The quota has been exceeded.");
      error.name = "QuotaExceededError";
      throw error;
    }
    this.items.set(key, String(value));
  }

  removeItem(key: string) {
    this.items.delete(key);
  }

  keys() {
    return Array.from(this.items.keys());
  }
}

/** A Web Locks stand-in that runs one operation at a time, in order. */
export function createSerialLocks() {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    request<T>(_name: string, _options: { mode: "exclusive" }, callback: () => Promise<T>): Promise<T> {
      const run = tail.then(callback, callback);
      tail = run.catch(() => undefined);
      return run;
    },
  };
}
