/**
 * _lib/db-memory.ts - the database server's memory figures out of Supabase's metrics text (Prometheus format), for
 * the edge function ops-db-memory. Pure, so it is tested (scripts/dbMemoryFigures.test.ts).
 *
 * The four figures the Fix it line needs are required; what the system has promised its programs ("committed") and
 * the most it will promise ("commit limit") are kept when Supabase sends them.
 */
export interface MemoryFigures {
  memTotal: number;
  memAvailable: number;
  swapTotal: number;
  swapFree: number;
  committed: number | null;
  commitLimit: number | null;
}

function pick(text: string, name: string): number | null {
  const hit = new RegExp(`^${name}(?:\\{[^}]*\\})?\\s+([0-9.eE+-]+)`, "m").exec(text);
  const n = hit ? Number(hit[1]) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Null when one of the four needed figures is missing. */
export function memoryFigures(text: string): MemoryFigures | null {
  const memTotal = pick(text, "node_memory_MemTotal_bytes");
  const memAvailable = pick(text, "node_memory_MemAvailable_bytes");
  const swapTotal = pick(text, "node_memory_SwapTotal_bytes");
  const swapFree = pick(text, "node_memory_SwapFree_bytes");
  if (memTotal == null || memAvailable == null || swapTotal == null || swapFree == null) return null;
  return {
    memTotal, memAvailable, swapTotal, swapFree,
    committed: pick(text, "node_memory_Committed_AS_bytes"),
    commitLimit: pick(text, "node_memory_CommitLimit_bytes"),
  };
}

/** One short line for the function's log: megabytes, no names, no keys. */
export function memoryLogLine(m: MemoryFigures): string {
  const mb = (b: number | null) => (b == null ? "-" : String(Math.round(b / 1048576)));
  return `db-memory total=${mb(m.memTotal)} available=${mb(m.memAvailable)} borrowed=${mb(Math.max(0, m.swapTotal - m.swapFree))}` +
    ` of=${mb(m.swapTotal)} committed=${mb(m.committed)} limit=${mb(m.commitLimit)} (MB)`;
}
