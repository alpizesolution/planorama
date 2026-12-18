/**
 * Custom alarm sound kept in IndexedDB as a Blob (not base64 in localStorage), so it can never
 * crowd out the planner's localStorage fallback. One sound, size-limited, fully optional.
 */
export const MAX_CUSTOM_SOUND_BYTES = 2 * 1024 * 1024;
const DB_NAME = "planorama-time-focus";
const STORE = "sounds";
const KEY = "custom";

export type SoundSaveResult = { ok: true } | { ok: false; error: string };

export function validateSoundFile(file: { type: string; size: number }): SoundSaveResult {
  if (!file.type.startsWith("audio/")) return { ok: false, error: "Choose an audio file (mp3, wav, ogg…)." };
  if (file.size <= 0) return { ok: false, error: "That file is empty." };
  if (file.size > MAX_CUSTOM_SOUND_BYTES) return { ok: false, error: `File is too large. Maximum is ${Math.round(MAX_CUSTOM_SOUND_BYTES / 1024 / 1024)} MB.` };
  return { ok: true };
}

let cachedUrl: string | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("unavailable"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("unavailable"));
    req.onblocked = () => reject(new Error("blocked"));
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

/** Loads the stored sound into memory so playback can start synchronously. Resolves null when none/unavailable. */
export async function loadCustomSound(): Promise<string | null> {
  if (cachedUrl) return cachedUrl;
  try {
    const blob = await tx<Blob | undefined>("readonly", (s) => s.get(KEY));
    if (blob instanceof Blob) cachedUrl = URL.createObjectURL(blob);
  } catch { /* IndexedDB unavailable (private mode, blocked): custom sounds are simply off */ }
  return cachedUrl;
}

export const customSoundUrl = (): string | null => cachedUrl;

export async function saveCustomSound(file: File): Promise<SoundSaveResult> {
  const valid = validateSoundFile(file);
  if (!valid.ok) return valid;
  try {
    await tx("readwrite", (s) => s.put(file.slice(0, file.size, file.type), KEY));
  } catch {
    return { ok: false, error: "Custom sounds aren't available in this browser mode (storage is blocked or full). Built-in sounds still work." };
  }
  if (cachedUrl) URL.revokeObjectURL(cachedUrl);
  cachedUrl = null;
  await loadCustomSound();
  return cachedUrl ? { ok: true } : { ok: false, error: "The sound was saved but could not be read back." };
}

/** One-time move of the first implementation's base64 localStorage sound into IndexedDB, then remove it. */
export async function migrateLegacySound(legacyKey: string): Promise<void> {
  try {
    const data = window.localStorage.getItem(legacyKey);
    if (!data) return;
    if (data.startsWith("data:audio/")) {
      const blob = await (await fetch(data)).blob();
      await tx("readwrite", (s) => s.put(blob, KEY));
    }
    window.localStorage.removeItem(legacyKey);
  } catch { /* leave it; harmless */ }
}
