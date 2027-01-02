import { shuffled } from "./judge";
import type { Question } from "./types";

/**
 * Normalized answer key used to keep teams from getting the exact same
 * answer back-to-back (e.g. a vocabulary word's picture-choose card followed
 * immediately by its fill-in-the-blank card). Open prompts (`talk`, `act`)
 * return "" so they never collide with one another.
 */
export function answerKey(q: Pick<Question, "answer" | "q" | "type"> | null | undefined): string {
  if (!q || q.type === "talk" || q.type === "act") return "";
  const raw = String(q.answer ?? "")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9\s']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!raw) return "";
  const stripped = raw
    .replace(/^(?:it's|it is|its)\s+/, "")
    .replace(/^(?:a|an|the)\s+/, "")
    .trim();
  return stripped || raw;
}

/**
 * Reorder `items` using most-frequent-valid-key-first selection so questions
 * with the same normalized answer never sit adjacent (and never strand two
 * matching answers at the tail of the pool). Preserves relative order as a
 * tie-breaker when `rng` is omitted.
 */
export function spaceAnswers<T extends Pick<Question, "id" | "answer" | "q" | "type">>(
  items: readonly T[],
  rng?: () => number,
  initialLastKey?: string | null,
): T[] {
  const remaining = rng ? shuffled(items.slice(), rng) : items.slice();
  const out: T[] = [];
  let last = initialLastKey ?? "";
  let prev2 = "";

  const counts = new Map<string, number>();
  for (const it of remaining) {
    const k = answerKey(it);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  while (remaining.length > 0) {
    let bestIdx = -1;
    let bestTier = -1;
    let bestCount = -1;

    for (let i = 0; i < remaining.length; i++) {
      const k = answerKey(remaining[i]);
      const diffLast = !last || k === "" || k !== last;
      const diffPrev2 = !prev2 || k === "" || k !== prev2;
      const count = k ? counts.get(k) ?? 0 : 0;
      const urgent = diffLast && k !== "" && count * 2 >= remaining.length;

      // Priority tiers:
      // 3 = urgent (about to strand if skipped) & not equal to last
      // 2 = outside 2-turn cooldown
      // 1 = different from immediate previous answer
      // 0 = fallback (only when all remaining items match `last`)
      const tier = urgent ? 3 : (diffLast && diffPrev2) ? 2 : diffLast ? 1 : 0;
      if (tier > bestTier || (tier === bestTier && count > bestCount)) {
        bestTier = tier;
        bestCount = count;
        bestIdx = i;
      }
    }

    const [chosen] = remaining.splice(Math.max(0, bestIdx), 1);
    out.push(chosen);
    const k = answerKey(chosen);
    if (k) {
      counts.set(k, (counts.get(k) ?? 1) - 1);
      prev2 = last;
      last = k;
    } else {
      prev2 = last;
      last = "";
    }
  }
  return separateAdjacentAnswers(out, initialLastKey);
}

/**
 * Local repair pass that preserves global progression (e.g. easy -> hard across
 * levels) while eliminating adjacent matching answers via nearest clean swap.
 */
export function separateAdjacentAnswers<T extends Pick<Question, "id" | "answer" | "q" | "type">>(
  items: readonly T[],
  initialLastKey?: string | null,
): T[] {
  const arr = items.slice();
  const keyAt = (i: number) => (i < 0 ? (i === -1 && initialLastKey ? initialLastKey : "") : i >= arr.length ? "" : answerKey(arr[i]));
  const conflictsAt = (i: number) => {
    const k = keyAt(i);
    if (!k) return false;
    return k === keyAt(i - 1) || k === keyAt(i + 1);
  };

  for (let i = 0; i < arr.length; i++) {
    const prevK = keyAt(i - 1);
    const curK = keyAt(i);
    if (!curK || curK !== prevK) continue;

    // Look for nearest index j (preferring nearby j) where swapping i and j leaves neither spot adjacent to a match
    let swapIdx = -1;
    let bestDist = Infinity;
    for (let j = 0; j < arr.length; j++) {
      if (j === i || j === i - 1) continue;
      const tmpI = arr[i];
      const tmpJ = arr[j];
      arr[i] = tmpJ;
      arr[j] = tmpI;
      const ok = !conflictsAt(i) && !conflictsAt(j);
      arr[i] = tmpI;
      arr[j] = tmpJ;
      if (ok) {
        const d = Math.abs(j - i);
        if (d < bestDist) {
          bestDist = d;
          swapIdx = j;
        }
      }
    }
    if (swapIdx >= 0) {
      const tmp = arr[i];
      arr[i] = arr[swapIdx];
      arr[swapIdx] = tmp;
    }
  }
  return arr;
}

/** Pick the lowest-scoring index in `pool`, avoiding `lastKey` and preventing tail stranding. */
export function pickBestIndex(
  pool: readonly string[],
  lookup: (id: string) => Question | null | undefined,
  lastKey: string,
  score: (q: Question, idx: number) => number,
): number {
  const counts = new Map<string, number>();
  for (const id of pool) {
    const k = answerKey(lookup(id));
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }

  let bestAny = 0;
  let scoreAny = Infinity;
  let bestDiff = -1;
  let scoreDiff = Infinity;
  let bestUrgent = -1;
  let scoreUrgent = Infinity;

  for (let i = 0; i < pool.length; i++) {
    const q = lookup(pool[i]);
    if (!q) continue;
    const sc = score(q, i);
    if (sc < scoreAny) {
      scoreAny = sc;
      bestAny = i;
    }
    const k = answerKey(q);
    const diffLast = !lastKey || k === "" || k !== lastKey;
    if (diffLast) {
      if (sc < scoreDiff) {
        scoreDiff = sc;
        bestDiff = i;
      }
      // If a key makes up at least half of what remains in the pool (>=2 left),
      // pick it now so we don't strand two matching copies on the final turns.
      const count = k ? counts.get(k) ?? 0 : 0;
      if (count >= 2 && count * 2 >= pool.length && sc < scoreUrgent) {
        scoreUrgent = sc;
        bestUrgent = i;
      }
    }
  }
  if (bestUrgent >= 0) return bestUrgent;
  return bestDiff >= 0 ? bestDiff : bestAny;
}

/** Pick the first due missed entry whose answer differs from `lastKey` (if any is due). */
export function pickDueIndex<T extends { id: string }>(
  missed: readonly T[],
  lookup: (id: string) => Question | null | undefined,
  lastKey: string,
  isDue: (m: T) => boolean,
): number {
  let fallback = -1;
  for (let i = 0; i < missed.length; i++) {
    if (!isDue(missed[i])) continue;
    if (fallback < 0) fallback = i;
    const k = answerKey(lookup(missed[i].id));
    if (!lastKey || k === "" || k !== lastKey) return i;
  }
  return fallback;
}

/**
 * The index in `pool` of a returning question (record.ts mixIn) to ask NOW, or -1. The engines shuffle and sort their
 * questions, so the early place mixIn gave them is lost; this keeps the promise instead: every returning question is
 * asked in the first half of the game. They take every other turn from the second one on, or sooner when only just
 * enough turns of the half are left, and never straight after a question with the same answer unless it must be.
 * `asked` counts the turns already taken, out of `total`.
 */
export function backNowIndex(
  pool: readonly string[],
  lookup: (id: string) => Question | null | undefined,
  lastKey: string,
  asked: number,
  total: number,
): number {
  const left = Math.floor(total / 2) - asked;
  if (left <= 0) return -1;
  const waiting: number[] = [];
  pool.forEach((id, i) => { if (lookup(id)?.back) waiting.push(i); });
  if (!waiting.length) return -1;
  const must = waiting.length >= left;
  // one turn to spare, so that the last of them can still wait out a question with its own answer
  const soon = asked > 0 && waiting.length >= left - 1;
  if (!must && !soon && asked % 2 === 0) return -1;
  const free = waiting.find((i) => { const k = answerKey(lookup(pool[i])); return !lastKey || k === "" || k !== lastKey; });
  return free ?? (must ? waiting[0] : -1);
}
