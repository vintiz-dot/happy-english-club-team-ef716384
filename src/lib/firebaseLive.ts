/**
 * Zero-dependency Firebase Realtime Database (Spark free tier) live client.
 *
 * Uses Firebase RTDB's native HTTPS REST + Server-Sent Events (`EventSource`) API so:
 *   - 0 KB added npm SDK bloat (no lockfile churn).
 *   - Works identically across desktop Chrome/Edge, iOS Safari, Android Chrome, and Reception TV.
 *   - Automatically pauses when the browser tab is hidden and re-syncs when visible,
 *     conserving free-tier concurrent connections and battery.
 *   - Gracefully returns `isFirebaseLiveEnabled() === false` when VITE_FIREBASE_DATABASE_URL
 *     is unset, allowing every screen to fall back seamlessly to Supabase.
 *
 * Privacy guarantee:
 *   - Browser clients are strictly READ-ONLY (enforced by firebase/database.rules.json).
 *   - Only non-PII live invalidation pulses (timestamps/counters) and public Reception TV
 *     scene metadata travel through RTDB; all student/staff records stay behind Supabase RLS.
 */

const RAW_FIREBASE_DB_URL =
  typeof import.meta !== "undefined" && import.meta.env
    ? String((import.meta.env as Record<string, string | undefined>).VITE_FIREBASE_DATABASE_URL || "").trim()
    : "";

export function normalizeFirebaseDbUrl(raw: string): string | null {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  if (!/^https:\/\/[a-z0-9.-]+\.(?:firebaseio\.com|firebasedatabase\.app)$/i.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export const FIREBASE_DB_URL = normalizeFirebaseDbUrl(RAW_FIREBASE_DB_URL);

export function isFirebaseLiveEnabled(): boolean {
  return FIREBASE_DB_URL !== null;
}

export function firebaseLiveRestUrl(path: string, baseUrl: string | null = FIREBASE_DB_URL): string | null {
  if (!baseUrl) return null;
  const cleanPath = path.replace(/^\/+|\/+$/g, "");
  return `${baseUrl}/${cleanPath}.json`;
}

/** One-shot JSON read from Firebase Realtime Database. */
export async function readFirebaseLive<T = unknown>(
  path: string,
  baseUrl: string | null = FIREBASE_DB_URL,
): Promise<T | null> {
  const url = firebaseLiveRestUrl(path, baseUrl);
  if (!url) return null;
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export interface FirebaseStreamEvent<T = unknown> {
  path: string;
  data: T;
}

/**
 * Subscribe to a Firebase Realtime Database path via native Server-Sent Events (SSE).
 * Returns an unsubscribe cleanup function. Automatically pauses while tab is hidden.
 */
export function subscribeFirebaseLive<T = unknown>(
  path: string,
  onValue: (value: T | null) => void,
  opts: {
    baseUrl?: string | null;
    onError?: () => void;
    pauseWhenHidden?: boolean;
  } = {},
): () => void {
  const url = firebaseLiveRestUrl(path, opts.baseUrl ?? FIREBASE_DB_URL);
  if (!url || typeof window === "undefined" || typeof EventSource === "undefined") {
    return () => {};
  }

  let closed = false;
  let es: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let latest: unknown = null;
  const pauseWhenHidden = opts.pauseWhenHidden !== false;

  const applyPatch = (evPath: string, data: unknown) => {
    if (evPath === "/" || !evPath) {
      latest = data;
      onValue(latest as T | null);
      return;
    }
    const base = latest && typeof latest === "object" && !Array.isArray(latest)
      ? { ...(latest as Record<string, unknown>) }
      : {};
    const key = evPath.replace(/^\/+/, "");
    if (data === null) delete base[key];
    else base[key] = data;
    latest = base;
    onValue(latest as T | null);
  };

  const disconnect = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (es) {
      es.close();
      es = null;
    }
  };

  const connect = () => {
    if (closed) return;
    if (pauseWhenHidden && typeof document !== "undefined" && document.hidden) return;
    disconnect();
    try {
      const source = new EventSource(url);
      es = source;

      const handlePut = (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data) as FirebaseStreamEvent<unknown>;
          applyPatch(parsed.path || "/", parsed.data);
        } catch { /* ignore malformed frame */ }
      };

      const handlePatch = (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data) as FirebaseStreamEvent<Record<string, unknown>>;
          if (parsed.data && typeof parsed.data === "object") {
            const base = latest && typeof latest === "object" && !Array.isArray(latest)
              ? { ...(latest as Record<string, unknown>) }
              : {};
            latest = { ...base, ...parsed.data };
            onValue(latest as T | null);
          }
        } catch { /* ignore */ }
      };

      source.addEventListener("put", handlePut as EventListener);
      source.addEventListener("patch", handlePatch as EventListener);
      source.onerror = () => {
        opts.onError?.();
        disconnect();
        if (!closed && (!pauseWhenHidden || !document.hidden)) {
          reconnectTimer = setTimeout(connect, 5_000);
        }
      };
    } catch {
      opts.onError?.();
    }
  };

  const handleVisibility = () => {
    if (!pauseWhenHidden) return;
    if (document.hidden) disconnect();
    else connect();
  };

  connect();
  if (pauseWhenHidden && typeof document !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibility);
  }

  return () => {
    closed = true;
    disconnect();
    if (pauseWhenHidden && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibility);
    }
  };
}
