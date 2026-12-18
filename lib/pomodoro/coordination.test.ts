import { describe, expect, it, vi } from "vitest";
import { POMODORO_LEASE_KEY, hasWebLocks, parseStoredJson, withPomodoroCoordination } from "./coordination";
import { MemoryStorage, createSerialLocks } from "./test-utils";

describe("Pomodoro coordination helpers", () => {
  it("detects Web Locks support", () => {
    expect(hasWebLocks({ request: async () => undefined })).toBe(true);
    expect(hasWebLocks(undefined)).toBe(false);
  });
  it("recovers from malformed stored JSON", () => {
    expect(parseStoredJson("{bad", { value: 1 })).toEqual({ value: 1 });
    expect(parseStoredJson(JSON.stringify({ value: 2 }), { value: 1 })).toEqual({ value: 2 });
  });
});

/** A clock that only moves when the fallback sleeps, so waits are instant in tests. */
function fakeClock(start = 1_000_000) {
  let time = start;
  return {
    now: () => time,
    sleep: async (ms: number) => {
      time += ms;
    },
  };
}

describe("Coordination without Web Locks (fix 3)", () => {
  it("uses Web Locks when they exist", async () => {
    const request = vi.fn(async (_name: string, _options: unknown, callback: () => Promise<string>) => callback());
    await expect(withPomodoroCoordination(async () => "ok", { locks: { request } })).resolves.toBe("ok");
    expect(request).toHaveBeenCalledOnce();
  });

  it("takes a free lease, runs the action and releases the lease", async () => {
    const storage = new MemoryStorage();
    const clock = fakeClock();
    await expect(withPomodoroCoordination(async () => {
      expect(storage.getItem(POMODORO_LEASE_KEY)).not.toBeNull();
      return 7;
    }, { locks: null, storage, ...clock })).resolves.toBe(7);
    expect(storage.getItem(POMODORO_LEASE_KEY)).toBeNull();
  });

  it("takes over an expired lease left by a closed tab", async () => {
    const storage = new MemoryStorage();
    const clock = fakeClock();
    storage.setItem(POMODORO_LEASE_KEY, JSON.stringify({ owner: "gone", expiresAt: clock.now() - 1 }));
    const warn = vi.fn();
    await expect(withPomodoroCoordination(async () => "done", { locks: null, storage, warn, ...clock })).resolves.toBe("done");
    expect(warn).not.toHaveBeenCalled();
  });

  it("waits for a held lease to be released, then runs", async () => {
    const storage = new MemoryStorage();
    const clock = fakeClock();
    storage.setItem(POMODORO_LEASE_KEY, JSON.stringify({ owner: "other", expiresAt: clock.now() + 4000 }));
    let polls = 0;
    const sleep = async (ms: number) => {
      polls += 1;
      await clock.sleep(ms);
      if (polls === 3) storage.removeItem(POMODORO_LEASE_KEY);
    };
    const warn = vi.fn();
    await expect(withPomodoroCoordination(async () => "ran", { locks: null, storage, now: clock.now, sleep, warn })).resolves.toBe("ran");
    expect(polls).toBe(3);
    expect(warn).not.toHaveBeenCalled();
  });

  it("goes ahead best-effort with a warning instead of failing when the lease never frees", async () => {
    const storage = new MemoryStorage();
    const clock = fakeClock();
    storage.setItem(POMODORO_LEASE_KEY, JSON.stringify({ owner: "stuck", expiresAt: clock.now() + 60_000 }));
    const warn = vi.fn();
    const operation = vi.fn(async () => "applied");
    await expect(withPomodoroCoordination(operation, { locks: null, storage, warn, waitMs: 1000, ...clock })).resolves.toBe("applied");
    expect(operation).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledOnce();
    // Another tab's lease is left alone.
    expect(JSON.parse(storage.getItem(POMODORO_LEASE_KEY) as string).owner).toBe("stuck");
  });

  it("lets overlapping actions from the same tab both run", async () => {
    const storage = new MemoryStorage();
    const order: string[] = [];
    const first = withPomodoroCoordination(async () => {
      order.push("first");
    }, { locks: null, storage, pollMs: 1 });
    const second = withPomodoroCoordination(async () => {
      order.push("second");
    }, { locks: null, storage, pollMs: 1 });
    await Promise.all([first, second]);
    expect(order).toEqual(["first", "second"]);
  });

  it("still runs when the lease cannot be written", async () => {
    const storage = new MemoryStorage();
    storage.failWrites = true;
    const warn = vi.fn();
    await expect(withPomodoroCoordination(async () => "ok", { locks: null, storage, warn })).resolves.toBe("ok");
    expect(warn).toHaveBeenCalledOnce();
  });

  it("runs directly when there is no storage at all", async () => {
    await expect(withPomodoroCoordination(async () => "ok", { locks: null, storage: null })).resolves.toBe("ok");
  });

  it("serialises operations with a Web Locks implementation", async () => {
    const locks = createSerialLocks();
    const order: string[] = [];
    await Promise.all([
      withPomodoroCoordination(async () => {
        await Promise.resolve();
        order.push("a");
      }, { locks }),
      withPomodoroCoordination(async () => {
        order.push("b");
      }, { locks }),
    ]);
    expect(order).toEqual(["a", "b"]);
  });
});

describe("Web Locks that reject (hardening L3)", () => {
  const denied = () => new DOMException("The lock request is not allowed in this context.", "SecurityError");

  it("falls back to the lease when request rejects before running the operation, and runs it once", async () => {
    const storage = new MemoryStorage();
    const warn = vi.fn();
    const operation = vi.fn(async () => {
      expect(storage.getItem(POMODORO_LEASE_KEY)).not.toBeNull();
      return "done";
    });
    const request = vi.fn(async () => {
      throw denied();
    });
    await expect(withPomodoroCoordination(operation, { locks: { request }, storage, warn, ...fakeClock() })).resolves.toBe("done");
    expect(request).toHaveBeenCalledOnce();
    expect(operation).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("Web Locks were unavailable"));
    expect(storage.getItem(POMODORO_LEASE_KEY)).toBeNull();
  });

  it("falls back when request throws synchronously", async () => {
    const operation = vi.fn(async () => 1);
    const request = vi.fn(() => {
      throw denied();
    });
    await expect(withPomodoroCoordination(operation, { locks: { request }, storage: new MemoryStorage(), warn: () => undefined, ...fakeClock() })).resolves.toBe(1);
    expect(operation).toHaveBeenCalledOnce();
  });

  it("still runs the operation once when the rejection leaves no storage to coordinate with", async () => {
    const operation = vi.fn(async () => "alone");
    const request = vi.fn(async () => {
      throw denied();
    });
    await expect(withPomodoroCoordination(operation, { locks: { request }, storage: null, warn: () => undefined })).resolves.toBe("alone");
    expect(operation).toHaveBeenCalledOnce();
  });

  it("never runs the operation a second time when request rejects after the callback ran", async () => {
    const storage = new MemoryStorage();
    const operation = vi.fn(async () => "ran");
    const request = vi.fn(async (_name: string, _options: unknown, callback: () => Promise<string>) => {
      await callback();
      throw new Error("lock release failed");
    });
    await expect(withPomodoroCoordination(operation, { locks: { request }, storage, warn: () => undefined, ...fakeClock() })).rejects.toThrow("lock release failed");
    expect(operation).toHaveBeenCalledOnce();
    expect(storage.getItem(POMODORO_LEASE_KEY)).toBeNull();
  });

  it("rethrows an error from the operation itself without retrying or using the lease", async () => {
    const storage = new MemoryStorage();
    const operation = vi.fn(async () => {
      throw new Error("operation failed");
    });
    await expect(withPomodoroCoordination(operation, { locks: createSerialLocks(), storage, warn: () => undefined })).rejects.toThrow("operation failed");
    expect(operation).toHaveBeenCalledOnce();
    expect(storage.keys()).toEqual([]);
  });

  it("keeps Web Locks exclusive when they work", async () => {
    const locks = createSerialLocks();
    const order: string[] = [];
    const run = (name: string) => withPomodoroCoordination(async () => {
      order.push(`${name}:start`);
      await Promise.resolve();
      order.push(`${name}:end`);
    }, { locks, storage: new MemoryStorage() });
    await Promise.all([run("a"), run("b")]);
    expect(order).toEqual(["a:start", "a:end", "b:start", "b:end"]);
  });
});
