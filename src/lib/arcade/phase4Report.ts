/**
 * Phase 4 Evaluation Reports (docs/ENGINEERING_BACKLOG.md item 4.3):
 *   - Week-later retention: compare accuracy on game items asked again ~1 week later (5–14 days) vs first-time items
 *   - Quiet children's turns: flag children receiving far fewer turns than their class median in crew games
 *     (A to Z, staff only, never a ranking)
 *
 * Pure module — imports only types/helpers from record.ts.
 */
import { clean, type PlayRecord } from "./record";

const DAY_MS = 86_400_000;

export interface ArcadeRetentionReport {
  firstTimeTotal: number;
  firstTimeRate: number | null;
  weekLaterTotal: number;
  weekLaterRate: number | null;
  delta: number | null;
  ready: boolean;
  summaryLine: string;
}

/**
 * Compare first-try accuracy on week-later repeated game items (5–14 days after an earlier encounter
 * of the same set+question) against first-time items.
 */
export function arcadeRetentionReport(history: readonly PlayRecord[]): ArcadeRetentionReport {
  const plays = history
    .slice()
    .filter((p) => Number.isFinite(Date.parse(p.playedAt)))
    .sort((a, b) => Date.parse(a.playedAt) - Date.parse(b.playedAt));

  const firstAt = new Map<string, number>();
  let firstOk = 0;
  let firstTotal = 0;
  let weekOk = 0;
  let weekTotal = 0;

  for (const p of plays) {
    const at = Date.parse(p.playedAt);
    for (const r of p.items) {
      if (r.x) continue;
      const setId = r.s ?? p.setId ?? "sample";
      const key = `${setId}|${r.q}`;
      const ok = clean(r);
      const prev = firstAt.get(key);
      if (prev == null) {
        firstAt.set(key, at);
        firstTotal++;
        if (ok) firstOk++;
      } else {
        const gapDays = (at - prev) / DAY_MS;
        if (gapDays >= 5 && gapDays <= 14) {
          weekTotal++;
          if (ok) weekOk++;
        }
      }
    }
  }

  const firstTimeRate = firstTotal > 0 ? firstOk / firstTotal : null;
  const weekLaterRate = weekTotal > 0 ? weekOk / weekTotal : null;
  const ready = firstTotal >= 5 && weekTotal >= 3;
  const delta = firstTimeRate != null && weekLaterRate != null ? weekLaterRate - firstTimeRate : null;

  let summaryLine = "Waiting for at least 3 week-later review items to compare against first-time accuracy.";
  if (ready && firstTimeRate != null && weekLaterRate != null && delta != null) {
    const fPct = Math.round(firstTimeRate * 100);
    const wPct = Math.round(weekLaterRate * 100);
    const diff = Math.round(delta * 100);
    const sign = diff >= 0 ? `+${diff}%` : `${diff}%`;
    summaryLine = `First-time accuracy: ${fPct}% (${firstTotal} items) vs. week-later recall: ${wPct}% (${weekTotal} items, ${sign}).`;
  }

  return { firstTimeTotal: firstTotal, firstTimeRate, weekLaterTotal: weekTotal, weekLaterRate, delta, ready, summaryLine };
}

export interface QuietTurnChild {
  id: string;
  name: string;
  turns: number;
  quiet: boolean;
}

export interface QuietTurnsReport {
  medianTurns: number;
  totalTurns: number;
  children: QuietTurnChild[];
  quietChildren: QuietTurnChild[];
  summaryLine: string;
}

/**
 * Evaluate speaking/answering turn equity across class crew games (Rule 41).
 * Flags children getting fewer than 60% of the class median turns (when median >= 2)
 * so teachers can intentionally call on quieter children first. Returned A to Z, never ranked.
 */
export function quietChildrenTurnsReport(
  children: readonly { id: string; name: string }[],
  history: readonly PlayRecord[],
): QuietTurnsReport {
  const counts = new Map<string, number>();
  for (const c of children) counts.set(c.id, 0);

  let totalTurns = 0;
  for (const p of history) {
    for (const r of p.items) {
      if (r.x || !r.k || !counts.has(r.k)) continue;
      counts.set(r.k, (counts.get(r.k) ?? 0) + 1);
      totalTurns++;
    }
  }

  const sortedVals = [...counts.values()].sort((a, b) => a - b);
  const mid = Math.floor(sortedVals.length / 2);
  const medianTurns =
    sortedVals.length === 0
      ? 0
      : sortedVals.length % 2 === 1
        ? sortedVals[mid]
        : Math.round(((sortedVals[mid - 1] + sortedVals[mid]) / 2) * 10) / 10;

  const threshold = medianTurns >= 2 ? medianTurns * 0.6 : -1;
  const rows: QuietTurnChild[] = children
    .map((c) => {
      const turns = counts.get(c.id) ?? 0;
      return { id: c.id, name: c.name, turns, quiet: threshold >= 0 && turns < threshold };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const quietChildren = rows.filter((r) => r.quiet);
  const summaryLine =
    totalTurns === 0 || medianTurns < 2
      ? "Not enough class-game turns yet to check turn balance across quiet children."
      : quietChildren.length === 0
        ? `Turn balance looks even across the class (median ${medianTurns} turns per child).`
        : `${quietChildren.length} quieter ${quietChildren.length === 1 ? "child has" : "children have"} fewer turns than the class median (${medianTurns}): ${quietChildren.map((c) => `${c.name} (${c.turns})`).join(", ")}.`;

  return { medianTurns, totalTurns, children: rows, quietChildren, summaryLine };
}
