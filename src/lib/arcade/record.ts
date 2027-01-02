/**
 * What the arcade remembers of each question a class answered, and what it does with it (research review, 11 Dec
 * 2026, Phase 1 "protect the learning principles"):
 *
 *   1. SPACED RETURN. A question the class missed comes back in the class's NEXT game, and a question the class got
 *      right comes back about a week later (6 to 13 days), so a word is met again across lessons and not only
 *      inside one game. About three questions in ten of a game are these, never more than four, mixed in early so
 *      every mode reaches them. (Report rules 25-27: spacing [Strong]; "missed comes back next lesson, everything
 *      about a week later" [Moderate]; the numbers are starting settings.)
 *   2. EACH CHILD, FOR THE TEACHER ONLY. Every answer is kept with the child who gave it (arcade_plays.summary.items,
 *      which only staff of the class can read). The teacher's page shows each child's own record in A to Z order,
 *      never a ranking, and never on the class screen. (Report rules 15 and 41.)
 *   3. THE CLASS'S RIGHT-FIRST-TIME RATE against the 70-85 % the review names, so "Easier" and "Harder" follow the
 *      class's answers and not a feeling. (Report rule 28.)
 *
 * Pure: imports only types; the suite loads it (scripts/pgtest/arcade-record.test.mjs).
 */
import type { Question } from "./types";

/** One answered question, as kept in a play's summary. Short keys: a game keeps up to a few dozen of these. */
export interface ItemResult {
  /** the question set it came from (null for a sample set) */
  s: string | null;
  /** the question's id inside that set */
  q: string;
  ok: boolean;
  /** the try it ended on: 1 first try, 2 after the hint */
  t: number;
  /** 1 = said together with the screen */
  g?: 1;
  /** 1 = the teacher skipped it */
  x?: 1;
  /** the child who answered (a student id), when the game knew */
  k?: string;
  /** seconds spent on this question (Phase 2 item 2.10 pacing telemetry) */
  sec?: number;
  /** 1 = all crews answered simultaneously (Phase 2 item 2.7) */
  sim?: 1;
}

/** A kept class game, as the spacing and the progress read it. */
export interface PlayRecord { playedAt: string; setId: string | null; items: ItemResult[] }

export const SPACING = {
  /** part of a game's questions that come back from earlier games */
  share: 0.3,
  /** never more than this many in one game */
  max: 4,
  /** a question answered right comes back this many days later... */
  weekMin: 6,
  /** ...up to this many (after that it waits for the teacher's next use of its set) */
  weekMax: 13,
  /** a missed question is brought back for this many days */
  missedFor: 21,
  /** a question met this many times already is not brought back for the week rule */
  enough: 4,
  /** the right-first-time band the review aims for */
  low: 0.7,
  high: 0.85,
};

/** Right first time, by itself: not after a hint, not said together, not skipped. */
export const clean = (r: Pick<ItemResult, "ok" | "t" | "g" | "x">) => r.ok && r.t <= 1 && !r.g && !r.x;

export interface ReviewPick { setId: string; q: string; why: "missed" | "week" }

const DAY = 86_400_000;

/**
 * Which earlier questions come back in a game that asks `slots` questions. `history` in any order. `current` is the
 * set about to be played: its own missed questions are picked too, so that mixIn brings them forward (a long set could
 * end before it reached them); its week-old right ones are not, they are in the game anyway. `usable` says whether a
 * question can still be asked (its set may be gone): one that cannot never takes the place of one that can.
 */
export function reviewPicks(history: PlayRecord[], now: Date, slots: number, current: { setId: string | null } = { setId: null }, usable: (p: { setId: string; q: string }) => boolean = () => true): ReviewPick[] {
  const seen = new Map<string, { setId: string; q: string; last: number; lastClean: boolean; times: number }>();
  const plays = history.slice().sort((a, b) => Date.parse(a.playedAt) - Date.parse(b.playedAt));
  for (const p of plays) {
    const at = Date.parse(p.playedAt);
    if (!Number.isFinite(at)) continue;
    for (const r of p.items) {
      const setId = r.s ?? p.setId;
      if (!setId || r.x) continue;
      const key = `${setId}|${r.q}`;
      const was = seen.get(key) ?? { setId, q: r.q, last: at, lastClean: false, times: 0 };
      was.last = at; was.lastClean = clean(r); was.times++;
      seen.set(key, was);
    }
  }
  const t = now.getTime();
  const missed: { p: ReviewPick; at: number }[] = [];
  const week: { p: ReviewPick; at: number }[] = [];
  for (const v of seen.values()) {
    const age = (t - v.last) / DAY;
    if (age < 0) continue;
    if (!v.lastClean && age <= SPACING.missedFor) missed.push({ p: { setId: v.setId, q: v.q, why: "missed" }, at: v.last });
    else if (v.setId !== current.setId && v.lastClean && age >= SPACING.weekMin && age <= SPACING.weekMax && v.times < SPACING.enough) week.push({ p: { setId: v.setId, q: v.q, why: "week" }, at: v.last });
  }
  const ready = [...missed.sort((a, b) => a.at - b.at), ...week.sort((a, b) => a.at - b.at)].map((x) => x.p).filter(usable);
  const n = Math.min(SPACING.max, Math.max(1, Math.round(slots * SPACING.share)));
  return ready.slice(0, n);
}

/** Where a question in a mixed game came from, by the id it plays under. */
export type Origins = Map<string, { s: string | null; q: string; why?: ReviewPick["why"] }>;

/**
 * The game's questions: the set's own, with the earlier ones mixed in near the front (the 2nd, 5th, 8th ... place),
 * so a short game reaches them in every mode. A returning question plays under a new id ("r1-q4") so it never
 * clashes with the set's own; one of the set's own that was missed last time is moved forward under its own id, never
 * asked twice. Each is marked `back`, for the engines that order the questions themselves (order.ts backNowIndex).
 */
export function mixIn(own: Question[], setId: string | null, back: { pick: ReviewPick; q: Question }[]): { questions: Question[]; origins: Origins } {
  const origins: Origins = new Map();
  for (const q of own) origins.set(q.id, { s: setId, q: q.id });
  const mine = (b: { pick: ReviewPick; q: Question }) => setId !== null && b.pick.setId === setId;
  const moved = new Set(back.filter(mine).map((b) => b.q.id));
  const out = own.filter((q) => !moved.has(q.id));
  back.forEach((b, i) => {
    const id = mine(b) ? b.q.id : `r${i + 1}-${b.q.id}`;
    origins.set(id, { s: b.pick.setId, q: b.q.id, why: b.pick.why });
    out.splice(Math.min(out.length, 1 + i * 3), 0, { ...b.q, id, back: true });
  });
  return { questions: out, origins };
}

/** One child's own record, for the teacher. */
export interface ChildRecord {
  id: string;
  name: string;
  /** questions this child answered in class games */
  turns: number;
  /** right first time, by themselves */
  firstTry: number;
  /** right after the hint, or said together */
  helped: number;
  /** questions this child has not yet got right first time (their latest try), newest first */
  toGoOver: { setId: string; q: string }[];
  /** home missions kept: games, questions asked, right */
  missions: { games: number; asked: number; right: number };
}

/** Every child of the class in A to Z order, with their own record. Never sorted by score. */
export function childRecords(children: { id: string; name: string }[], history: PlayRecord[], missions: { studentId: string; asked: number; right: number }[]): ChildRecord[] {
  const by = new Map<string, ChildRecord>();
  for (const c of children) by.set(c.id, { id: c.id, name: c.name, turns: 0, firstTry: 0, helped: 0, toGoOver: [], missions: { games: 0, asked: 0, right: 0 } });
  const latest = new Map<string, Map<string, { setId: string; q: string; ok: boolean; at: number }>>();
  for (const p of history) {
    const at = Date.parse(p.playedAt) || 0;
    for (const r of p.items) {
      if (!r.k || r.x) continue;
      const c = by.get(r.k);
      if (!c) continue;
      c.turns++;
      if (clean(r)) c.firstTry++; else if (r.ok) c.helped++;
      const setId = r.s ?? p.setId;
      if (!setId) continue;
      const mine = latest.get(r.k) ?? new Map();
      const key = `${setId}|${r.q}`;
      const was = mine.get(key);
      if (!was || was.at <= at) mine.set(key, { setId, q: r.q, ok: clean(r), at });
      latest.set(r.k, mine);
    }
  }
  for (const [kid, items] of latest) {
    const c = by.get(kid)!;
    c.toGoOver = [...items.values()].filter((v) => !v.ok).sort((a, b) => b.at - a.at).map((v) => ({ setId: v.setId, q: v.q }));
  }
  for (const m of missions) {
    const c = by.get(m.studentId);
    if (!c) continue;
    c.missions.games++; c.missions.asked += m.asked; c.missions.right += m.right;
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** The class's right-first-time rate over its latest answers, and what it suggests. Null with fewer than 10. */
export function classRate(history: PlayRecord[], last = 20): { rate: number; n: number; advice: "easier" | "right" | "harder" } | null {
  const items = history.slice().sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt)).flatMap((p) => p.items.filter((r) => !r.x)).slice(0, last);
  if (items.length < 10) return null;
  const rate = items.filter(clean).length / items.length;
  return { rate, n: items.length, advice: rate < SPACING.low - 0.1 ? "easier" : rate > SPACING.high + 0.05 ? "harder" : "right" };
}

/** Read a play's kept items back, ignoring anything malformed. */
export function itemsOf(summary: unknown): ItemResult[] {
  const raw = (summary as { items?: unknown } | null)?.items;
  if (!Array.isArray(raw)) return [];
  const out: ItemResult[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (typeof o.q !== "string" || typeof o.ok !== "boolean") continue;
    out.push({
      s: typeof o.s === "string" ? o.s : null, q: o.q, ok: o.ok, t: typeof o.t === "number" ? o.t : 1,
      ...(o.g ? { g: 1 as const } : {}), ...(o.x ? { x: 1 as const } : {}), ...(typeof o.k === "string" ? { k: o.k } : {}),
      ...(typeof o.sec === "number" && Number.isFinite(o.sec) && o.sec > 0 ? { sec: o.sec } : {}),
      ...(o.sim ? { sim: 1 as const } : {}),
    });
  }
  return out;
}
