/**
 * Admin > Fix it, the database server's memory line (owner, 8 Dec 2026: the app froze at 19:20 Hanoi because the
 * free "Nano" server, 0.4 GB of memory, had about 0.9 GB of slow disk borrowed all day; a restart cleared it).
 * Pure: the server's own memory figures (edge function ops-db-memory, from Supabase's metrics) in, plain words out.
 *
 * The levels were measured, 10 Dec 2026 (owner: "i restarted already but no change"; Supabase's own charts for
 * 9-10 Dec): this server ALWAYS borrows disk. A restart took it from about 400 MB to 285 MB, and 20 minutes later it
 * was back at about 370 MB; it sat between 320 and 440 MB for the whole day before, with one-minute peaks near
 * 500 MB, through every lesson, with the disk idle (2 to 4 operations a second). So borrowed disk is not a fault by
 * itself and a restart does not lower it; leaving that band is the fault.
 */
export interface DbMemory { memTotal: number; memAvailable: number; swapTotal: number; swapFree: number }
export type DbMemoryLevel = "ok" | "watch" | "act";
export interface DbMemoryWords { level: DbMemoryLevel; title: string; why: string; fix: string | null }

/** Borrowed disk ("swap") above this is past anything seen in normal running: restart between lessons. */
export const SWAP_WATCH_MB = 600;
/** Above this, the server is close to freezing (8 Dec 2026 it froze with ~900 MB borrowed of the 1,024 MB there is). */
export const SWAP_ACT_MB = 800;

const mb = (b: number) => Math.round(b / 1048576);

export const RESTART_URL = "https://supabase.com/dashboard/project/aswgmbefikhsnhogtryv/settings/general";

const HOW = "Supabase > Settings > General > Restart project (about 4 minutes offline)";

export function dbMemoryWords(m: DbMemory): DbMemoryWords {
  const swapUsed = mb(Math.max(0, m.swapTotal - m.swapFree));
  if (swapUsed >= SWAP_ACT_MB) {
    return {
      level: "act",
      title: "The database server is nearly out of memory",
      why: `It is borrowing ${swapUsed} MB of slow disk out of ${mb(m.swapTotal)} MB, and has ${mb(m.memAvailable)} MB of its own memory free. Near 900 MB it stops answering (it froze on 8 Dec at 7:20 PM).`,
      fix: `Restart it as soon as no lesson is running: ${HOW}. For good: a bigger server.`,
    };
  }
  if (swapUsed >= SWAP_WATCH_MB) {
    return {
      level: "watch",
      title: "The database server's memory is filling up",
      why: `It is borrowing ${swapUsed} MB of slow disk. Its usual level is 300 to 500 MB, and it froze on 8 Dec near 900 MB.`,
      fix: `Restart it between lessons today: ${HOW}. A restart brings it back to about 350 MB.`,
    };
  }
  return {
    level: "ok",
    title: "Database server memory is at its usual level",
    why: `The server has ${mb(m.memTotal)} MB of memory and always borrows 300 to 500 MB of slow disk on top, even right after a restart, so a restart does not lower it. It is borrowing ${swapUsed} MB now. Trouble starts past ${SWAP_WATCH_MB} MB.`,
    fix: null,
  };
}

/** "8:03 AM", in the school's time (Hanoi). */
export function clockWords(at: number | string): string {
  const t = typeof at === "number" ? at : Date.parse(at);
  if (!Number.isFinite(t)) return "";
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Ho_Chi_Minh", hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(t));
  const get = (k: string) => parts.find((p) => p.type === k)?.value ?? "";
  return `${get("hour")}:${get("minute")} ${get("dayPeriod").toUpperCase()}`;
}

/**
 * When the figures on the line were read. The line used to read once, when the page opened, and say nothing about
 * when: on 10 Dec 2026 it went on showing a reading from before the owner's restart. Now it reads every minute.
 * `failing` is true when the newest try did not get an answer: the line keeps the last figures and says so.
 */
export function readWords(readAt: string | null, now: number, failing: boolean): string {
  const t = readAt ? Date.parse(readAt) : NaN;
  if (!Number.isFinite(t)) return "";
  const mins = Math.max(0, Math.round((now - t) / 60_000));
  if (failing || mins >= 5) {
    return `Read at ${clockWords(t)}, ${mins} minutes ago; the server has not given newer figures since. The page keeps asking.`;
  }
  return `Read at ${clockWords(t)}. The page reads it again every minute.`;
}

/** The four node_exporter figures out of Supabase's Prometheus text; null when one is missing. */
export function parseMemoryMetrics(text: string): DbMemory | null {
  const pick = (name: string): number | null => {
    const re = new RegExp(`^${name}(?:\\{[^}]*\\})?\\s+([0-9.eE+-]+)`, "m");
    const hit = re.exec(text);
    const n = hit ? Number(hit[1]) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  const memTotal = pick("node_memory_MemTotal_bytes");
  const memAvailable = pick("node_memory_MemAvailable_bytes");
  const swapTotal = pick("node_memory_SwapTotal_bytes");
  const swapFree = pick("node_memory_SwapFree_bytes");
  if (memTotal == null || memAvailable == null || swapTotal == null || swapFree == null) return null;
  return { memTotal, memAvailable, swapTotal, swapFree };
}

/** The newest row of public.ops_db_restarts (migration 20261210100000), written by edge function db-nightly-restart. */
export interface RestartRow { at: string; outcome: "restarting" | "skipped" | "failed"; detail: string | null }

/** One sentence on the nightly restart (04:17 Hanoi), or null when there is nothing to say yet. */
export function restartWords(row: RestartRow | null, now: number): { ok: boolean; text: string } | null {
  if (!row) return null;
  const h = Math.max(0, Math.round((now - Date.parse(row.at)) / 3.6e6));
  const when = h < 1 ? "less than an hour ago" : `${h} hours ago`;
  if (h > 36) return { ok: false, text: `The nightly restart has not run for ${h} hours. Ask Claude to look at it.` };
  if (row.outcome === "restarting") return { ok: true, text: `Restarted by itself ${when}.` };
  if (row.outcome === "skipped") return { ok: true, text: `No restart ${when}: ${row.detail ?? "something was busy"}` };
  return { ok: false, text: `The nightly restart failed ${when}: ${row.detail ?? "no reason given"}` };
}
