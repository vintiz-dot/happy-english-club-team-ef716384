/**
 * Speaking games: the child's record, read and written. The database does every sum that matters (class points
 * and their caps, coins, the day streak, each task's box: migration 20261211100000_speak_games.sql); this file
 * only carries the answers there and the record back.
 *
 * `SpeakStore` is the one shape the screens talk to, so the no-sign-in preview page can hand them a record kept
 * in the page's memory (`memoryStore`), run by the same arithmetic (ladder.ts) and never saved anywhere.
 */
import { supabase } from "@/integrations/supabase/client";
import { MASTERED_BOX, START_SKILL, nextMastery, nextSkill, type MasteryMap } from "./ladder";

export type HomeGame = "sprint" | "treasure" | "grammar";

export interface SpeakLimits {
  secondsADay: number;
  pointsPerRight: number;
  pointsPerPlay: number;
  pointsADay: number;
  coinsPerRight: number;
  answersPerPlay: number;
}

export const DEFAULT_LIMITS: SpeakLimits = { secondsADay: 900, pointsPerRight: 5, pointsPerPlay: 40, pointsADay: 100, coinsPerRight: 60, answersPerPlay: 80 };

export interface SpeakState {
  skill: number;
  coins: number;
  streak: number;
  bestStreak: number;
  playedToday: boolean;
  best: Partial<Record<HomeGame | "showdown" | "talk", number>>;
  limits: SpeakLimits;
  secondsToday: number;
  pointsToday: number;
  plays: number;
  saidRight: number;
  mastery: MasteryMap;
}

/** One spoken answer, as the database files it: the task, how hard it was, right or not, how well. */
export interface SpeakAnswer { id: string; level: number; ok: boolean; stars: number }

export interface FinishResult {
  tasks: number;
  rights: number;
  skill: number;
  skillBefore: number;
  coinsEarned: number;
  coins: number;
  pointsAwarded: number;
  pointsToday: number;
  streak: number;
  streakGrew: boolean;
  newBest: boolean;
  secondsToday: number;
}

export interface SpeakStore {
  /** false on the preview page: nothing is saved and no class points are given */
  saves: boolean;
  load(): Promise<SpeakState>;
  /** `playId`: this game's own id, the same each time it is sent, so "Save again" after a lost answer never counts it twice */
  finish(game: HomeGame, seconds: number, score: number, coins: number, answers: SpeakAnswer[], playId?: string): Promise<FinishResult>;
  /** pay for a power-up from the saved coins; resolves to the coins left, rejects when there are too few */
  spend(coins: number): Promise<number>;
  /** how many things the whole class has said right this week, or null when it cannot be read */
  classWeek(): Promise<number | null>;
}

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function parseLimits(v: unknown): SpeakLimits {
  const o = obj(v);
  return {
    secondsADay: num(o.seconds_a_day, DEFAULT_LIMITS.secondsADay),
    pointsPerRight: num(o.points_per_right, DEFAULT_LIMITS.pointsPerRight),
    pointsPerPlay: num(o.points_per_play, DEFAULT_LIMITS.pointsPerPlay),
    pointsADay: num(o.points_a_day, DEFAULT_LIMITS.pointsADay),
    coinsPerRight: num(o.coins_per_right, DEFAULT_LIMITS.coinsPerRight),
    answersPerPlay: num(o.answers_per_play, DEFAULT_LIMITS.answersPerPlay),
  };
}

export function parseState(v: unknown): SpeakState {
  const o = obj(v);
  const mastery: MasteryMap = {};
  for (const [id, m] of Object.entries(obj(o.mastery))) {
    const r = obj(m);
    mastery[id] = { box: num(r.box), tries: num(r.tries), right: num(r.right), due: typeof r.due === "string" ? r.due : new Date(0).toISOString() };
  }
  const best: SpeakState["best"] = {};
  for (const [g, s] of Object.entries(obj(o.best))) best[g as HomeGame] = num(s);
  return {
    skill: num(o.skill, START_SKILL), coins: num(o.coins), streak: num(o.streak), bestStreak: num(o.best_streak),
    playedToday: o.played_today === true, best, limits: parseLimits(o.limits), secondsToday: num(o.seconds_today),
    pointsToday: num(o.points_today), plays: num(o.plays), saidRight: num(o.said_right), mastery,
  };
}

export function parseFinish(v: unknown): FinishResult {
  const o = obj(v);
  return {
    tasks: num(o.tasks), rights: num(o.rights), skill: num(o.skill, START_SKILL), skillBefore: num(o.skill_before, START_SKILL),
    coinsEarned: num(o.coins_earned), coins: num(o.coins), pointsAwarded: num(o.points_awarded), pointsToday: num(o.points_today),
    streak: num(o.streak), streakGrew: o.streak_grew === true, newBest: o.new_best === true, secondsToday: num(o.seconds_today),
  };
}

// Not in the generated types until the migration is applied and the types are regenerated. Each call below names its
// function inside db.rpc("…") so the money audit (scripts/pgtest/money-write-paths.test.mjs) sees and pins it.
type Answer = { data: unknown; error: { code?: string; message?: string } | null };
const db = supabase as unknown as { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<Answer> };
async function got(answer: PromiseLike<Answer>): Promise<unknown> {
  const { data, error } = await answer;
  if (error) throw new Error(error.message || "The request failed");
  return data;
}

/** One finished game's own id. */
export const newPlayId = (): string => crypto.randomUUID();

/** The database does not know the play id yet (the update that brings it is not in): nothing was run, send it the old way. */
export const noPlayIdYet = (error: { code?: string; message?: string } | null): boolean =>
  !!error && (error.code === "PGRST202" || /could not find the function/i.test(error.message ?? ""));

/** The record of one child in one class, kept by the school's database. */
export function databaseStore(studentId: string, classId: string): SpeakStore {
  return {
    saves: true,
    load: async () => parseState(await got(db.rpc("speak_state", { p_student: studentId, p_class: classId }))),
    finish: async (game, seconds, score, coins, answers, playId) => {
      const send = (id?: string) => db.rpc("speak_finish", {
        p_student: studentId, p_class: classId, p_game: game, p_seconds: Math.round(seconds), p_score: Math.round(score),
        p_coins: Math.round(coins), p_answers: answers, ...(id ? { p_play: id } : {}),
      });
      let answer = await send(playId);
      if (playId && noPlayIdYet(answer.error)) answer = await send();
      return parseFinish(await got(Promise.resolve(answer)));
    },
    spend: async (coins) => num(await got(db.rpc("speak_spend", { p_student: studentId, p_class: classId, p_coins: coins }))),
    classWeek: async () => {
      try { return num(obj(await got(db.rpc("speak_class_week", { p_class: classId, p_student: studentId }))).class_said_right); } catch { return null; }
    },
  };
}

/**
 * A record that lives only in this page (the preview): the same arithmetic as the database, nothing saved,
 * no class points. A reload starts it again.
 */
export function memoryStore(start: Partial<SpeakState> = {}): SpeakStore {
  const s: SpeakState = {
    skill: START_SKILL, coins: 0, streak: 0, bestStreak: 0, playedToday: false, best: {}, limits: DEFAULT_LIMITS,
    secondsToday: 0, pointsToday: 0, plays: 0, saidRight: 0, mastery: {}, ...start,
  };
  return {
    saves: false,
    load: async () => ({ ...s, mastery: { ...s.mastery }, best: { ...s.best } }),
    finish: async (game, seconds, score, coins, answers) => {
      const before = s.skill;
      let rights = 0;
      const now = new Date();
      for (const a of answers) {
        s.skill = nextSkill(s.skill, a.level, a.ok);
        s.mastery[a.id] = nextMastery(s.mastery[a.id], a.ok, now);
        if (a.ok) rights++;
      }
      const earned = Math.min(Math.max(0, Math.round(coins)), rights * s.limits.coinsPerRight);
      const grew = rights > 0 && !s.playedToday;
      if (grew) { s.streak += 1; s.bestStreak = Math.max(s.bestStreak, s.streak); s.playedToday = true; }
      const newBest = answers.length > 0 && score > (s.best[game] ?? 0);
      if (newBest) s.best[game] = Math.round(score);
      s.coins += earned; s.plays += 1; s.saidRight += rights; s.secondsToday += Math.round(seconds);
      return {
        tasks: answers.length, rights, skill: s.skill, skillBefore: before, coinsEarned: earned, coins: s.coins,
        pointsAwarded: 0, pointsToday: 0, streak: s.streak, streakGrew: grew, newBest, secondsToday: s.secondsToday,
      };
    },
    spend: async (coins) => {
      if (coins <= 0 || s.coins < coins) throw new Error("Not enough coins");
      s.coins -= coins;
      return s.coins;
    },
    classWeek: async () => null,
  };
}

/** Tasks of a bank the child has said right often enough to count as learned. */
export function learnedCount(mastery: MasteryMap): number {
  let n = 0;
  for (const m of Object.values(mastery)) if (m && m.box >= MASTERED_BOX) n++;
  return n;
}
