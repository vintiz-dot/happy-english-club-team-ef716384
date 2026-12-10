/**
 * Admin > Fix it, the database server's memory line (owner, 8 Dec 2026: the app froze at 19:20 Hanoi because the
 * free "Nano" server, 0.5 GB of memory, had been borrowing ~0.9 GB of slow disk all day; a restart cleared it).
 * Pure: the server's own memory figures (edge function ops-db-memory, from Supabase's metrics) in, plain words out.
 */
export interface DbMemory { memTotal: number; memAvailable: number; swapTotal: number; swapFree: number }
export type DbMemoryLevel = "ok" | "watch" | "act";
export interface DbMemoryWords { level: DbMemoryLevel; title: string; why: string; fix: string | null }

/** Borrowed disk ("swap") above this: pages slow down in busy lessons. */
export const SWAP_WATCH_MB = 150;
/** Above this, the server is close to freezing (8 Dec 2026 it froze with ~900 MB borrowed on a 0.5 GB server). */
export const SWAP_ACT_MB = 400;

const mb = (b: number) => Math.round(b / 1048576);

export const RESTART_URL = "https://supabase.com/dashboard/project/aswgmbefikhsnhogtryv/settings/general";

export function dbMemoryWords(m: DbMemory): DbMemoryWords {
  const swapUsed = Math.max(0, m.swapTotal - m.swapFree);
  const sizeWords = `The server has ${mb(m.memTotal)} MB of memory; ${mb(m.memAvailable)} MB is free`;
  if (mb(swapUsed) >= SWAP_ACT_MB) {
    return {
      level: "act",
      title: "The database server is out of memory",
      why: `${sizeWords}, and it is borrowing ${mb(swapUsed)} MB of slow disk to make up the rest. In this state the app slows down and can stop answering (it froze on 8 Dec at 7:20 PM).`,
      fix: "Restart it when no lesson is running: Supabase > Settings > General > Restart project (about 4 minutes offline). For good: a bigger server.",
    };
  }
  if (mb(swapUsed) >= SWAP_WATCH_MB) {
    return {
      level: "watch",
      title: "The database server is short of memory",
      why: `${sizeWords}, and it is borrowing ${mb(swapUsed)} MB of slow disk. Pages may load slowly in busy lessons.`,
      fix: "If it gets past 400 MB, restart it between lessons.",
    };
  }
  return { level: "ok", title: "Database server has enough memory", why: `${sizeWords}.`, fix: null };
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
  if (row.outcome === "skipped") return { ok: true, text: `The nightly restart was skipped ${when}: ${row.detail ?? "something was busy"}` };
  return { ok: false, text: `The nightly restart failed ${when}: ${row.detail ?? "no reason given"}` };
}
