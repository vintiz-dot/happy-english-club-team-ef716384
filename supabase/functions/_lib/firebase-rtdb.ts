/**
 * Server-side Firebase Realtime Database (Spark free tier) live pulse publisher.
 *
 * Offloads noisy classroom/monitor live fan-out from Supabase Realtime & polling:
 *   - Writes ONLY non-PII invalidation pulses or public reception TV scene status.
 *   - Never writes student names, emails, grades, test items, or financial data.
 *   - Fails open and silently no-ops whenever FIREBASE_DATABASE_URL / FIREBASE_DATABASE_SECRET
 *     are not configured, so Supabase Edge Functions never slow down or break.
 */

export interface FirebaseRtdbEnv {
  databaseUrl: string | null;
  databaseSecret: string | null;
}

export function firebaseRtdbEnvFromDeno(): FirebaseRtdbEnv {
  const rawUrl = (Deno.env.get("FIREBASE_DATABASE_URL") || "").trim().replace(/\/+$/, "");
  const secret = (Deno.env.get("FIREBASE_DATABASE_SECRET") || "").trim();
  return {
    databaseUrl: rawUrl && /^https:\/\/.+\.firebaseio\.com|^https:\/\/.+\.firebasedatabase\.app/i.test(rawUrl)
      ? rawUrl
      : null,
    databaseSecret: secret || null,
  };
}

export function buildFirebaseRestUrl(databaseUrl: string, path: string, secret?: string | null): string {
  const cleanBase = databaseUrl.replace(/\/+$/, "");
  const cleanPath = path.replace(/^\/+|\/+$/g, "");
  const auth = secret ? `?auth=${encodeURIComponent(secret)}` : "";
  return `${cleanBase}/${cleanPath}.json${auth}`;
}

/**
 * Push a lightweight live pulse to Firebase Realtime Database.
 * Always bounded to 2.5 seconds and never throws so caller latency is protected.
 */
export async function pushFirebaseLive(
  path: string,
  payload: Record<string, unknown>,
  opts: { method?: "PUT" | "PATCH"; env?: FirebaseRtdbEnv } = {},
): Promise<boolean> {
  const env = opts.env ?? firebaseRtdbEnvFromDeno();
  if (!env.databaseUrl || !env.databaseSecret) return false;
  const url = buildFirebaseRestUrl(env.databaseUrl, path, env.databaseSecret);
  try {
    const res = await fetch(url, {
      method: opts.method ?? "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(2500),
    });
    return res.ok;
  } catch {
    return false;
  }
}
