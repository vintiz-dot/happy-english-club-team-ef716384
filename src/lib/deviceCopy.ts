/**
 * The last good read of a classroom list, kept on this device for the same day (9 Dec 2026, "Classroom works
 * offline"). When the server does not answer, the live grid and the engagement strip show this copy, with a
 * note saying when it was read, instead of an error: the class can still be given points (kept on this device
 * by src/lib/classroomOutbox.ts and sent when the server answers).
 *
 * Kept per person and per day (`hec-device-copy:v1:<userId>:<name>`): another teacher signing in on the same
 * laptop never sees it, and yesterday's copy is never shown. Never throws.
 */
const PREFIX = "hec-device-copy:v1:";

function store(): Storage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function keepDeviceCopy(name: string, userId: string | null | undefined, day: string, data: unknown): void {
  const s = store();
  if (!s || !userId) return;
  dropDeviceCopies((key, v) => v?.day !== day || !key.startsWith(`${PREFIX}${userId}:`));
  try {
    s.setItem(`${PREFIX}${userId}:${name}`, JSON.stringify({ day, at: Date.now(), data }));
  } catch {
    /* storage full or blocked: nothing kept */
  }
}

/**
 * Remove kept copies: all of them (sign-out), or those `which` picks. Only today's copies of the person
 * signed in are ever needed, so the others go whenever a copy is written.
 */
export function dropDeviceCopies(which: (key: string, v: { day?: unknown } | null) => boolean = () => true): void {
  const s = store();
  if (!s) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k && k.startsWith(PREFIX)) keys.push(k);
    }
    for (const k of keys) {
      let v: { day?: unknown } | null = null;
      try {
        v = JSON.parse(s.getItem(k) || "null");
      } catch {
        v = null;
      }
      if (which(k, v)) s.removeItem(k);
    }
  } catch {
    /* blocked storage */
  }
}

export function readDeviceCopy<T>(name: string, userId: string | null | undefined, day: string): { data: T; at: number } | null {
  const s = store();
  if (!s || !userId) return null;
  try {
    const raw = s.getItem(`${PREFIX}${userId}:${name}`);
    if (!raw) return null;
    const v = JSON.parse(raw) as { day?: unknown; at?: unknown; data?: unknown };
    if (v.day !== day || typeof v.at !== "number" || v.data === undefined) return null;
    return { data: v.data as T, at: v.at };
  } catch {
    return null;
  }
}
