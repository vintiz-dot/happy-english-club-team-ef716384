/**
 * The teacher's voice profile lives only in this browser: IndexedDB database
 * "hec-voice-award", object store "profiles", key = user id. It is never uploaded.
 */
import { VOICEPRINT_PROFILE_VERSION, type VoiceprintProfile } from "../listenerApi";
import { pingVoiceProfileChanged } from "../device";

const DB = "hec-voice-award";
const STORE = "profiles";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("This browser cannot keep a voice profile (no IndexedDB).")); return; }
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the voice profile store."));
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const r = run(t.objectStore(STORE));
      t.oncomplete = () => resolve(r.result);
      t.onerror = () => reject(t.error ?? r.error);
      t.onabort = () => reject(t.error ?? new Error("The voice profile store was interrupted."));
    });
  } finally {
    db.close();
  }
}

/**
 * The voiceprint saved for this person, and whether it can be used. A version 1
 * profile was recorded with noise suppression on (before 1 Dec 2026); the
 * listener now hears the microphone with all processing off, so it is
 * "outdated": the person sets up again (no voice award was ever saved, so
 * nothing is lost).
 */
export async function loadProfileStatus(
  userId: string,
): Promise<{ profile: VoiceprintProfile | null; status: "ready" | "missing" | "outdated" }> {
  try {
    const v = await tx<unknown>("readonly", (s) => s.get(userId));
    const p = v as { version?: unknown; userId?: unknown; embedding?: unknown; wakeTemplates?: unknown } | undefined;
    if (!p || p.userId !== userId || !Array.isArray(p.embedding) || !Array.isArray(p.wakeTemplates)) return { profile: null, status: "missing" };
    if (p.version !== VOICEPRINT_PROFILE_VERSION) return { profile: null, status: "outdated" };
    return { profile: v as VoiceprintProfile, status: "ready" };
  } catch {
    return { profile: null, status: "missing" };
  }
}

export async function loadProfile(userId: string): Promise<VoiceprintProfile | null> {
  return (await loadProfileStatus(userId)).profile;
}

// Each change is announced to the person's other windows (device.ts), which read the voiceprint again:
// the listening window then opens again with the new one, or stops when it was deleted.
export async function saveProfile(profile: VoiceprintProfile): Promise<void> {
  await tx("readwrite", (s) => s.put(profile, profile.userId));
  pingVoiceProfileChanged(profile.userId);
}

export async function deleteProfile(userId: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(userId));
  pingVoiceProfileChanged(userId);
}
