/**
 * The pure parts of ops-control (Admin > Control center, owner, 9 Dec 2026): reading a session token's claims,
 * reading the database server's machine figures out of Supabase's metrics text, and deciding whether a restart may
 * go ahead. No Deno, no network: scripts/opsControl.test.ts runs these with bun.
 */

/** The claims ops-control needs from a session token. Null when it is not a signed-in user's token. */
export interface Claims {
  sub: string;
  exp: number;
  role: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function b64urlText(s: string): string {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * The token's claims WITHOUT checking its signature: ops-control runs behind verify_jwt = true, so Supabase has
 * already refused a forged or expired token before the function starts. Only a signed-in user's token
 * (role "authenticated", a user id, an expiry) is answered; the public key and the service key are not.
 */
export function jwtClaims(token: string): Claims | null {
  const parts = String(token ?? "").split(".");
  if (parts.length !== 3) return null;
  try {
    const c = JSON.parse(b64urlText(parts[1]));
    if (!c || typeof c !== "object") return null;
    if (c.role !== "authenticated" || typeof c.sub !== "string" || !UUID.test(c.sub)) return null;
    if (typeof c.exp !== "number" || !Number.isFinite(c.exp)) return null;
    return { sub: c.sub.toLowerCase(), exp: c.exp, role: c.role };
  } catch {
    return null;
  }
}

/** HEC_CONTROL_ADMINS ("id,id"): the admins allowed in while the database cannot be asked. */
export function adminList(raw: string | undefined | null): Set<string> {
  return new Set(String(raw ?? "").split(/[\s,]+/).map((s) => s.trim().toLowerCase()).filter((s) => UUID.test(s)));
}

/** While the database does not answer: is this token's user one of the listed admins, and is it still valid? */
export function listedAdmin(claims: Claims | null, list: Set<string>, nowMs: number): boolean {
  return !!claims && list.has(claims.sub) && claims.exp * 1000 > nowMs;
}

/** The database server's machine, from Supabase's metrics endpoint (Prometheus text). Each figure null when absent. */
export interface Machine {
  memTotal: number | null;
  memAvailable: number | null;
  swapTotal: number | null;
  swapFree: number | null;
  load1: number | null;
  cores: number | null;
  diskSize: number | null;
  diskAvail: number | null;
}

function sample(text: string, name: string, labels: Record<string, string> = {}): number | null {
  const re = new RegExp(`^${name}(\\{[^}]*\\})?\\s+([0-9.eE+-]+)`, "gm");
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const have = m[1] ?? "";
    if (Object.entries(labels).every(([k, v]) => have.includes(`${k}="${v}"`))) {
      const n = Number(m[2]);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

export function parseMachine(text: string): Machine {
  const cpus = new Set<string>();
  const re = /^node_cpu_seconds_total\{([^}]*)\}/gm;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (/mode="idle"/.test(m[1])) {
      const c = /cpu="([^"]+)"/.exec(m[1]);
      if (c) cpus.add(c[1]);
    }
  }
  // The database's own disk is mounted at /data on Supabase's servers; the root disk otherwise.
  const disk = (k: string) => sample(text, k, { mountpoint: "/data" }) ?? sample(text, k, { mountpoint: "/" });
  return {
    memTotal: sample(text, "node_memory_MemTotal_bytes"),
    memAvailable: sample(text, "node_memory_MemAvailable_bytes"),
    swapTotal: sample(text, "node_memory_SwapTotal_bytes"),
    swapFree: sample(text, "node_memory_SwapFree_bytes"),
    load1: sample(text, "node_load1"),
    cores: cpus.size || null,
    diskSize: disk("node_filesystem_size_bytes"),
    diskAvail: disk("node_filesystem_avail_bytes"),
  };
}

/** Supabase's project states in which a restart is already happening, or cannot be asked. */
const MOVING = new Set(["RESTARTING", "COMING_UP", "GOING_DOWN", "PAUSING", "RESTORING", "UPGRADING", "RESIZING", "INIT_FAILED"]);
const ASLEEP = new Set(["INACTIVE", "PAUSED", "PAUSE_FAILED", "REMOVED"]);

/** How long after a restart from the page another one is refused (a restart takes about 4 minutes). */
export const RESTART_GAP_MS = 10 * 60_000;

export interface RestartAsk {
  /** The Management API token is there. */
  hasToken: boolean;
  /** Supabase's state of the project; null when it could not be read. */
  projectStatus: string | null;
  /** When the page last restarted it (ops_fix_log); null when never, or when the database cannot be asked. */
  lastRestartAt: string | null;
  /** A lesson recording now / a Lark upload moving now; null when the database cannot be asked. */
  recording: number | null;
  uploading: number | null;
  /** The owner already said yes to restarting during a lesson. */
  during: boolean;
  nowMs: number;
}

/** go, or why not. One shape (not a union): the functions' type check runs without strict null checks, which does
 *  not narrow a union on `go`. */
export interface RestartVerdict {
  go: boolean;
  reason?: "no_token" | "already_restarting" | "asleep" | "just_restarted" | "lesson_now";
  recording?: number;
  uploading?: number;
  status?: string;
}

export function restartVerdict(a: RestartAsk): RestartVerdict {
  if (!a.hasToken) return { go: false, reason: "no_token" };
  if (a.projectStatus && MOVING.has(a.projectStatus)) return { go: false, reason: "already_restarting", status: a.projectStatus };
  if (a.projectStatus && ASLEEP.has(a.projectStatus)) return { go: false, reason: "asleep", status: a.projectStatus };
  const last = a.lastRestartAt ? Date.parse(a.lastRestartAt) : NaN;
  if (Number.isFinite(last) && a.nowMs - last < RESTART_GAP_MS) return { go: false, reason: "just_restarted" };
  const rec = a.recording ?? 0, up = a.uploading ?? 0;
  // When the database cannot be asked (a freeze), nothing is known to be recording: a server that cannot answer is
  // what the restart is for (the nightly restart does the same, db-restart.yml).
  if ((rec > 0 || up > 0) && !a.during) return { go: false, reason: "lesson_now", recording: rec, uploading: up };
  return { go: true };
}

/** The services the page shows, in its order, with Supabase's names for them. */
export const SERVICES = ["db", "auth", "rest", "storage", "realtime", "pooler"] as const;

/** Supabase's answer to /health, kept to name + status; anything else is dropped. */
export function pickServices(body: unknown): { name: string; status: string }[] | null {
  if (!Array.isArray(body)) return null;
  const out: { name: string; status: string }[] = [];
  for (const s of body) {
    const name = String((s as { name?: unknown })?.name ?? "");
    if (!(SERVICES as readonly string[]).includes(name)) continue;
    const st = (s as { status?: unknown; healthy?: unknown }).status;
    const status = typeof st === "string" ? st : (s as { healthy?: unknown }).healthy === true ? "ACTIVE_HEALTHY" : "UNHEALTHY";
    out.push({ name, status });
  }
  return out.sort((x, y) => SERVICES.indexOf(x.name as never) - SERVICES.indexOf(y.name as never));
}
