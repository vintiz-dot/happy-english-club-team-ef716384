/**
 * Team Showdown (owner, 10 Dec 2026: the two-team board game on one big screen, in class): the rules as plain
 * state and arithmetic, so the screen only draws and the suite can play a whole game.
 *
 *   - Two teams, made from the children in the room, as even as the count allows.
 *   - A board of sixteen squares, each a speaking task from the class's own lessons, worth more the harder it is.
 *   - Teams take turns. On a team's turn the NEXT child in its line speaks (never whoever shouts first): every
 *     child gets the same number of turns, so the game is speaking practice for all of them, not for the two
 *     quickest. The child picks a square and says the answer aloud.
 *   - Said right: the team takes the square's points, and the square may hold a twist: double, lucky (+30) or
 *     steal (20 points move from the other team).
 *   - Missed: the other team's next child may steal it for half the points. Missed twice, the square closes and
 *     shows the right words.
 *   - The microphone suggests; the TEACHER decides (a classroom is noisy), so every answer is confirmed by a tap.
 *
 * At the end each child's own answers are filed (speak_class_finish): their boxes and level move exactly as at
 * home, and the class points go to the child who spoke (5 per task said right), not to a team.
 * Pure; imports the bank's and the ladder's types and sums only.
 */
import type { Rung, SpeakItem } from "./bank";
import type { SpeakKind } from "./hear";
import { pickRound, seeded, type MasteryMap } from "./ladder";
import type { SpeakAnswer } from "./api";

export const BOARD_SQUARES = 16;
/** No long talk on the board: one child, one short turn, the class waiting. */
export const SHOWDOWN_KINDS: SpeakKind[] = ["name", "echo", "recall", "fix", "join", "use", "answer"];
export const SQUARE_POINTS: Record<Rung, number> = { 1: 10, 2: 15, 3: 25, 4: 40 };
export const LUCKY_POINTS = 30;
export const STEAL_POINTS = 20;

export type Twist = "double" | "lucky" | "steal";
export type TeamIndex = 0 | 1;

export interface Player { id: string; name: string; label: string; avatarUrl?: string | null }
export interface Square {
  item: SpeakItem;
  points: number;
  /** hidden until the square is won */
  twist: Twist | null;
  state: "open" | "won" | "closed";
  by: TeamIndex | null;
}

export interface Showdown {
  teams: [Player[], Player[]];
  squares: Square[];
  scores: [number, number];
  /** whose pick it is */
  turn: TeamIndex;
  /** each team's place in its line */
  next: [number, number];
  /** the square being played, and whether this go is the other team's steal */
  playing: { square: number; stealing: boolean } | null;
  /** every child's answers, in order, for the database */
  answers: Record<string, SpeakAnswer[]>;
  /** board points each child won for their team (shown at the end; class points are the database's sum) */
  won: Record<string, number>;
  /** what the last confirmed answer did, for the screen to announce */
  last: { square: number; team: TeamIndex; ok: boolean; gained: number; twist: Twist | null; stolen: number } | null;
}

const shuffle = <T,>(xs: T[], rnd: () => number) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

/** Two teams from the children in the room, sizes at most one apart. The same seed gives the same teams. */
export function makeTeams(players: Player[], seed: number): [Player[], Player[]] {
  const mixed = shuffle(players, seeded(seed));
  return [mixed.filter((_, i) => i % 2 === 0), mixed.filter((_, i) => i % 2 === 1)];
}

/** Sixteen squares near the class's level, laid out so easy and hard are spread over the board. */
export function makeBoard(bank: SpeakItem[], o: { skill: number; mastery?: MasteryMap; focusUnit?: number | null; seed: number; now?: Date }): Square[] {
  const items = pickRound(bank, { count: BOARD_SQUARES, skill: o.skill, mastery: o.mastery ?? {}, now: o.now ?? new Date(), focusUnit: o.focusUnit ?? null, kinds: SHOWDOWN_KINDS, seed: o.seed });
  const rnd = seeded(o.seed + 17);
  const placed = shuffle(items, rnd);
  // five twists on a full board: two doubles, two steals, one lucky; fewer squares, fewer twists
  const twists: Twist[] = (["double", "steal", "double", "steal", "lucky"] as Twist[]).slice(0, Math.floor(placed.length / 3));
  const spots = shuffle(placed.map((_, i) => i), rnd).slice(0, twists.length);
  return placed.map((item, i) => ({ item, points: SQUARE_POINTS[item.rung], twist: spots.includes(i) ? twists[spots.indexOf(i)] : null, state: "open", by: null }));
}

export function startShowdown(teams: [Player[], Player[]], squares: Square[]): Showdown {
  return { teams, squares, scores: [0, 0], turn: 0, next: [0, 0], playing: null, answers: {}, won: {}, last: null };
}

const other = (t: TeamIndex): TeamIndex => (t === 0 ? 1 : 0);

/** The team that speaks now: the picking team, or the other one when this go is a steal. */
export function speakingTeam(s: Showdown): TeamIndex {
  return s.playing?.stealing ? other(s.turn) : s.turn;
}

/** The child whose go it is (the next in the speaking team's line), or null for an empty team. */
export function speaker(s: Showdown): Player | null {
  const t = speakingTeam(s);
  const team = s.teams[t];
  return team.length ? team[s.next[t] % team.length] : null;
}

export const isOver = (s: Showdown) => s.squares.every((q) => q.state !== "open");

/** The picking team's child chose a square. */
export function pickSquare(s: Showdown, square: number): Showdown {
  if (s.playing || s.squares[square]?.state !== "open") return s;
  return { ...s, playing: { square, stealing: false }, last: null };
}

/** The teacher confirmed the answer to the square in play. */
export function confirmAnswer(s: Showdown, ok: boolean, stars = 2): Showdown {
  if (!s.playing) return s;
  const { square, stealing } = s.playing;
  const q = s.squares[square];
  const team = speakingTeam(s);
  const child = speaker(s);
  const answers = { ...s.answers };
  const won = { ...s.won };
  if (child) answers[child.id] = [...(answers[child.id] ?? []), { id: q.item.id, level: q.item.level, ok, stars: ok ? Math.max(1, Math.min(3, stars)) : 0 }];
  const next: [number, number] = [...s.next];
  next[team] += 1; // the child has had their go, right or not
  const scores: [number, number] = [...s.scores];
  const squares = [...s.squares];

  if (ok) {
    const base = stealing ? Math.round(q.points / 2) : q.points;
    let gained = q.twist === "double" ? base * 2 : q.twist === "lucky" ? base + LUCKY_POINTS : base;
    let stolen = 0;
    if (q.twist === "steal") {
      stolen = Math.min(STEAL_POINTS, scores[other(team)]);
      scores[other(team)] -= stolen;
      gained += stolen;
    }
    scores[team] += gained;
    if (child) won[child.id] = (won[child.id] ?? 0) + gained;
    squares[square] = { ...q, state: "won", by: team };
    return { ...s, squares, scores, next, answers, won, playing: null, turn: other(s.turn), last: { square, team, ok: true, gained, twist: q.twist, stolen } };
  }
  if (!stealing && s.teams[other(team)].length > 0) {
    // the other team's next child may steal it
    return { ...s, next, answers, won, playing: { square, stealing: true }, last: { square, team, ok: false, gained: 0, twist: null, stolen: 0 } };
  }
  squares[square] = { ...q, state: "closed", by: null };
  return { ...s, squares, next, answers, won, playing: null, turn: other(s.turn), last: { square, team, ok: false, gained: 0, twist: null, stolen: 0 } };
}

/** The winner, or null for a draw. */
export function winner(s: Showdown): TeamIndex | null {
  return s.scores[0] === s.scores[1] ? null : s.scores[0] > s.scores[1] ? 0 : 1;
}

/** What speak_class_finish is sent: each child who spoke, their board points and their answers. */
export function classResults(s: Showdown): { student_id: string; score: number; answers: SpeakAnswer[] }[] {
  return Object.entries(s.answers).map(([student_id, answers]) => ({ student_id, score: s.won[student_id] ?? 0, answers }));
}
