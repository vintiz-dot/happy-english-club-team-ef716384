/**
 * Shared pure game engine & metadata registry for HEC's 10 Conceptual Language Games.
 *
 * Rules honoured across all 10 games:
 *   - Every question is asked through QuestionGate (preserving think time, retry hints,
 *     trap explanations, ages 4-6 tap/say floor, and GateLog spaced return).
 *   - Accuracy pays first (`gemsFor` from crews.ts). Solving the conceptual thinking challenge
 *     earns a capped bonus (`<= 30%` of the question's gems), never outweighing language accuracy.
 *   - Zero speed bonuses, zero catch-up doubling, crews ranked never children.
 *   - Missed questions return 3+ turns later.
 *   - Cooperative class resonance meter unlocks a Golden-Hour 3D world transformation together!
 *
 * Pure module: zero React, zero DOM, zero Three.js imports (fully testable in Node & Bun).
 */
import { CREW_LOOKS, gemsFor } from "./crews";
import { shuffled } from "./judge";
import { answerKey, pickBestIndex, pickDueIndex, separateAdjacentAnswers, spaceAnswers } from "./order";
import type { Plan } from "./levels";
import type { AnswerBy, GameAnswers, Question } from "./types";
import { pickConceptPrompt, type ConceptGameId, type ConceptPrompt } from "./conceptPrompts";

export type { ConceptGameId, ConceptPrompt } from "./conceptPrompts";

export const CONCEPT_RULES = {
  /** Conceptual bonus is capped at 30% of what the language answer earned (matches Lane Dash / Boom Shot). */
  bonusShare: 0.3,
  /** Missed questions return after at least 3 turns. */
  backAfter: 3,
} as const;

export type BiomeKind =
  | "harbour_domino"
  | "skyline_prism"
  | "neon_foundry"
  | "verdict_scales"
  | "suspension_bridge"
  | "chrono_maglev"
  | "morph_biodome"
  | "plaza_rings"
  | "cinema_lot"
  | "lighthouse_vault";

export interface ConceptGameSpec {
  id: ConceptGameId;
  order: number;
  name: string;
  tagline: string;
  about: string;
  bloomVerb: "Analyze" | "Evaluate" | "Synthesize";
  skillLabel: string;
  actionTitle: string;
  successVerb: string;
  biome: BiomeKind;
  /** Primary & secondary GTA-VI neon palette hexes for 3D lights, sky glow, and glass HUD */
  palette: {
    skyTop: string;
    skyMid: string;
    skyHorizon: string;
    sun: string;
    accent: string;
    secondary: string;
    waterDeep: string;
    waterShallow: string;
    fog: string;
    hasOcean: boolean;
    hasRain: boolean;
  };
}

export const CONCEPT_GAMES: Record<ConceptGameId, ConceptGameSpec> = {
  cause_chain: {
    id: "cause_chain",
    order: 80,
    name: "Domino Harbour",
    tagline: "CONNECT CAUSES & EFFECTS ACROSS THE SUNSET BAY",
    about: "Answer a question to raise a neon domino arch, then pick the true cause-and-effect link to send a light cascade across the sunset harbour.",
    bloomVerb: "Analyze",
    skillLabel: "Cause & Effect Chains",
    actionTitle: "Connect the Cause & Effect Link",
    successVerb: "Harbour Cascade Triggered!",
    biome: "harbour_domino",
    palette: {
      skyTop: "#1f2a44",
      skyMid: "#4d5e7a",
      skyHorizon: "#e88b5a",
      sun: "#f4c96b",
      accent: "#e06d53",
      secondary: "#52a68c",
      waterDeep: "#14293a",
      waterShallow: "#2b6378",
      fog: "#3a3848",
      hasOcean: true,
      hasRain: false,
    },
  },
  perspective_shift: {
    id: "perspective_shift",
    order: 90,
    name: "Mirror Skyline",
    tagline: "ROTATE THE PRISM · SEE THROUGH EVERY VIEWPOINT",
    about: "Answer to power the rooftop crystal prism, then evaluate how a story, listener, or word choice shifts perspective across a rain-slick skyline.",
    bloomVerb: "Evaluate",
    skillLabel: "Perspective & Point of View",
    actionTitle: "Shift Perspective & Align the Prism",
    successVerb: "Skyline Prism Aligned!",
    biome: "skyline_prism",
    palette: {
      skyTop: "#182438",
      skyMid: "#334d6e",
      skyHorizon: "#e07a5f",
      sun: "#f2cc8f",
      accent: "#5ea8db",
      secondary: "#e8a838",
      waterDeep: "#121f30",
      waterShallow: "#264663",
      fog: "#24344d",
      hasOcean: false,
      hasRain: true,
    },
  },
  concept_forge: {
    id: "concept_forge",
    order: 100,
    name: "Spectrum Foundry",
    tagline: "SORT CONCEPTS · SPOT THE ODD IDEA OUT",
    about: "Earn glowing plasma ingots through right answers, then categorize concepts and spot which idea breaks the pattern inside a volumetric neon foundry.",
    bloomVerb: "Analyze",
    skillLabel: "Categorization & Odd-One-Out",
    actionTitle: "Forge the Concept Match",
    successVerb: "Crucible Ignited!",
    biome: "neon_foundry",
    palette: {
      skyTop: "#120918",
      skyMid: "#361433",
      skyHorizon: "#ff6b2b",
      sun: "#ffbe55",
      accent: "#ff9b30",
      secondary: "#2ee6ff",
      waterDeep: "#140b14",
      waterShallow: "#381c14",
      fog: "#261024",
      hasOcean: false,
      hasRain: false,
    },
  },
  argument_court: {
    id: "argument_court",
    order: 110,
    name: "Verdict Tower",
    tagline: "WEIGH REAL EVIDENCE · TIP THE GOLDEN SCALES",
    about: "Earn the courtroom spotlight with right answers, then weigh factual proof against weak opinions to tip the monumental rooftop Scales of Justice.",
    bloomVerb: "Evaluate",
    skillLabel: "Claim, Evidence & Reasoning",
    actionTitle: "Pick the Strongest Proof",
    successVerb: "Golden Verdict Locked!",
    biome: "verdict_scales",
    palette: {
      skyTop: "#13173a",
      skyMid: "#5b2f5c",
      skyHorizon: "#ff9d47",
      sun: "#ffe082",
      accent: "#ffd15c",
      secondary: "#5ef2ff",
      waterDeep: "#0d1630",
      waterShallow: "#283f6b",
      fog: "#3a2548",
      hasOcean: true,
      hasRain: false,
    },
  },
  metaphor_bridge: {
    id: "metaphor_bridge",
    order: 120,
    name: "Skyline Spans",
    tagline: "LINK ANALOGIES & METAPHORS ACROSS THE BAY",
    about: "Win neon suspension cables through right answers, then complete analogies and decode figurative language to bridge the twilight canyon.",
    bloomVerb: "Synthesize",
    skillLabel: "Analogies & Figurative Meaning",
    actionTitle: "Lock the Conceptual Bridge",
    successVerb: "Suspension Span Lit!",
    biome: "suspension_bridge",
    palette: {
      skyTop: "#1c263b",
      skyMid: "#3c5273",
      skyHorizon: "#e59866",
      sun: "#f6d186",
      accent: "#64c4a8",
      secondary: "#e8a838",
      waterDeep: "#122338",
      waterShallow: "#26526e",
      fog: "#2b3a52",
      hasOcean: true,
      hasRain: false,
    },
  },
  time_architect: {
    id: "time_architect",
    order: 130,
    name: "Chrono Express",
    tagline: "MASTER TIME SEQUENCE & TENSE LOGIC",
    about: "Power the elevated maglev line with right answers, then solve before-and-after sequence and tense puzzles to launch the glowing express train.",
    bloomVerb: "Analyze",
    skillLabel: "Temporal & Tense Logic",
    actionTitle: "Set the Time Track Switch",
    successVerb: "Maglev Express Launched!",
    biome: "chrono_maglev",
    palette: {
      skyTop: "#060d24",
      skyMid: "#132952",
      skyHorizon: "#27c8ff",
      sun: "#9bf2ff",
      accent: "#38f2ff",
      secondary: "#ffb84d",
      waterDeep: "#050d1e",
      waterShallow: "#0f2e4f",
      fog: "#0f2042",
      hasOcean: false,
      hasRain: true,
    },
  },
  word_alchemy: {
    id: "word_alchemy",
    order: 140,
    name: "Morph Lab",
    tagline: "FUSE PREFIXES, ROOTS & WORD NUANCE",
    about: "Unlock specimen energy with right answers, then fuse prefixes, suffixes, roots, and shade-of-meaning intensity inside a glowing coastal bio-dome.",
    bloomVerb: "Synthesize",
    skillLabel: "Morphology & Word Nuance",
    actionTitle: "Synthesize the Word Formula",
    successVerb: "Crystal Formula Fused!",
    biome: "morph_biodome",
    palette: {
      skyTop: "#13292a",
      skyMid: "#26544c",
      skyHorizon: "#78c6a3",
      sun: "#f2e2b3",
      accent: "#52b788",
      secondary: "#e8a838",
      waterDeep: "#0e2426",
      waterShallow: "#1f5754",
      fog: "#1a3b38",
      hasOcean: true,
      hasRain: false,
    },
  },
  dilemma_council: {
    id: "dilemma_council",
    order: 150,
    name: "Crossroads Plaza",
    tagline: "WEIGH CONSEQUENCES · POWER THE CITY",
    about: "Unlock a civic crossroads with right answers, then evaluate real-life dilemmas and logical connectives to light up downtown districts.",
    bloomVerb: "Evaluate",
    skillLabel: "Consequences & Connectives",
    actionTitle: "Choose the Wisest Decision",
    successVerb: "City District Powered!",
    biome: "plaza_rings",
    palette: {
      skyTop: "#110d2e",
      skyMid: "#43225e",
      skyHorizon: "#ff8c52",
      sun: "#ffd972",
      accent: "#ffc857",
      secondary: "#4bf0ff",
      waterDeep: "#0a1026",
      waterShallow: "#202e54",
      fog: "#2d1a46",
      hasOcean: false,
      hasRain: false,
    },
  },
  story_director: {
    id: "story_director",
    order: 160,
    name: "Cinema Coast",
    tagline: "READ BETWEEN THE LINES · DIRECT THE SCENE",
    about: "Earn film reels with right answers, then infer character motives, hidden feelings, and tone on an open-air coastal studio lot.",
    bloomVerb: "Synthesize",
    skillLabel: "Narrative Inference & Tone",
    actionTitle: "Direct the Hidden Meaning",
    successVerb: "Spotlight Scene Captured!",
    biome: "cinema_lot",
    palette: {
      skyTop: "#241c2c",
      skyMid: "#5c3d4e",
      skyHorizon: "#e8835c",
      sun: "#f5d07a",
      accent: "#e8a838",
      secondary: "#e06d53",
      waterDeep: "#172033",
      waterShallow: "#32496b",
      fog: "#3d2c3d",
      hasOcean: true,
      hasRain: false,
    },
  },
  logic_vault: {
    id: "logic_vault",
    order: 170,
    name: "Paradox Island",
    tagline: "SPOT LOGICAL FLAWS · CRACK THE LIGHTHOUSE VAULT",
    about: "Earn golden vault keys with right answers, then uncover hidden contradictions, false causes, and unfair generalizations on a twilight lighthouse island.",
    bloomVerb: "Evaluate",
    skillLabel: "Deductive Logic & Spotting Flaws",
    actionTitle: "Crack the Logical Flaw",
    successVerb: "Vault Ring Unlocked!",
    biome: "lighthouse_vault",
    palette: {
      skyTop: "#080f24",
      skyMid: "#1e2e5c",
      skyHorizon: "#ff874d",
      sun: "#ffd670",
      accent: "#ffd15c",
      secondary: "#3de8ff",
      waterDeep: "#051021",
      waterShallow: "#123859",
      fog: "#162447",
      hasOcean: true,
      hasRain: false,
    },
  },
};

export const CONCEPT_GAME_LIST: readonly ConceptGameSpec[] = Object.values(CONCEPT_GAMES).sort((a, b) => a.order - b.order);

/* ------------------------------------------------------------------ Pure Engine */

export interface ConceptRider {
  id: string;
  name: string;
  turns: number;
  right: number;
}

export interface ConceptCrew {
  id: number;
  name: string;
  colour: string;
  riders: ConceptRider[];
  next: number;
  gems: number;
  fromAnswers: number;
  fromConcepts: number;
  breakthroughs: number;
  streak: number;
}

export type ConceptPhase = "ready" | "ask" | "concept" | "feedback" | "held" | "podium";

export interface ConceptAnswer {
  ok: boolean;
  tryNo: number;
  together: boolean;
  by: AnswerBy;
  teacher: boolean;
  skipped: boolean;
}

export interface ConceptLog {
  q: string;
  rider: string;
  crew: number;
  ok: boolean;
  tryNo: number;
  by: AnswerBy;
  together: boolean;
  teacher: boolean;
  skipped: boolean;
  conceptOk: boolean | null;
  bonusGems: number;
}

export interface ConceptConfig {
  gameId: ConceptGameId;
  players: { id: string; name: string }[];
  crews: number;
  questions: Question[];
  plan: Plan;
  gates: number;
  answers: GameAnswers;
  seed: number;
}

export interface ConceptState {
  gameId: ConceptGameId;
  phase: ConceptPhase;
  plan: Plan;
  answers: GameAnswers;
  questions: Question[];
  crews: ConceptCrew[];
  turn: number;
  asked: number;
  total: number;
  pool: string[];
  missed: { id: string; at: number }[];
  usedPrompts: string[];
  current: { q: Question; crew: number; rider: string } | null;
  activePrompt: { prompt: ConceptPrompt; answerGems: number; picked: number | null; ok: boolean | null; bonusGems: number } | null;
  /** Cooperative class progress (0 to 1): lights up the whole 3D world together */
  resonance: number;
  breakthroughs: number;
  last: { ok: boolean; answerGems: number; bonusGems: number; conceptOk: boolean | null } | null;
  log: ConceptLog[];
  rs: number;
}

const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function rand(s: { rs: number }): number {
  s.rs = (s.rs + 0x6d2b79f5) >>> 0;
  let t = s.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function start(cfg: ConceptConfig): ConceptState {
  const s: ConceptState = {
    gameId: cfg.gameId,
    phase: "ready",
    plan: cfg.plan,
    answers: cfg.answers,
    questions: cfg.questions,
    crews: [],
    turn: 0,
    asked: 0,
    total: Math.max(1, Math.min(Math.round(cfg.gates) || 12, 40, Math.max(1, cfg.questions.length))),
    pool: [],
    missed: [],
    usedPrompts: [],
    current: null,
    activePrompt: null,
    resonance: 0,
    breakthroughs: 0,
    last: null,
    log: [],
    rs: (cfg.seed >>> 0) || 1,
  };

  // Level ramp with adjacent matching answers spaced apart
  const order = shuffled(cfg.questions, () => rand(s));
  const poolItems: Question[] = [];
  let tailKey = "";
  for (const lv of [1, 2, 3]) {
    const spaced = spaceAnswers(order.filter((q) => q.level === lv), undefined, tailKey);
    poolItems.push(...spaced);
    for (let i = spaced.length - 1; i >= 0; i--) {
      const k = answerKey(spaced[i]);
      if (k) { tailKey = k; break; }
    }
  }
  const rest = order.filter((q) => ![1, 2, 3].includes(q.level));
  if (rest.length) poolItems.push(...spaceAnswers(rest, undefined, tailKey));
  s.pool = separateAdjacentAnswers(poolItems).map((q) => q.id);

  const n = Math.max(1, Math.min(4, Math.round(cfg.crews) || 2, Math.max(1, cfg.players.length)));
  for (let i = 0; i < n; i++) {
    s.crews.push({
      id: i,
      ...CREW_LOOKS[i],
      riders: [],
      next: 0,
      gems: 0,
      fromAnswers: 0,
      fromConcepts: 0,
      breakthroughs: 0,
      streak: 0,
    });
  }
  shuffled(cfg.players, () => rand(s)).forEach((p, i) => {
    s.crews[i % n].riders.push({ id: p.id, name: p.name, turns: 0, right: 0 });
  });
  for (const c of s.crews) {
    if (!c.riders.length) c.riders.push({ id: `crew-${c.id}`, name: c.name, turns: 0, right: 0 });
  }
  return s;
}

const byId = (s: ConceptState, id: string) => s.questions.find((q) => q.id === id);

function nextTurn(s: ConceptState): ConceptState {
  if (s.asked >= s.total) {
    s.phase = "podium";
    s.current = null;
    s.activePrompt = null;
    return s;
  }
  const prevKey = answerKey(s.current?.q ?? byId(s, s.log[s.log.length - 1]?.q ?? ""));
  const dueIx = pickDueIndex(s.missed, (id) => byId(s, id), prevKey, (m) => s.asked - m.at >= CONCEPT_RULES.backAfter);
  let qId: string | undefined;
  if (dueIx >= 0) {
    qId = s.missed.splice(dueIx, 1)[0].id;
  } else {
    if (!s.pool.length) s.pool = separateAdjacentAnswers(shuffled(s.questions, () => rand(s))).map((q) => q.id);
    const pickIx = pickBestIndex(s.pool, (id) => byId(s, id), prevKey, (_q, i) => i);
    qId = s.pool.splice(pickIx, 1)[0];
  }
  const q = byId(s, qId ?? "") ?? s.questions[0];
  const crew = s.crews[s.turn % s.crews.length];
  const rider = crew.riders[crew.next % crew.riders.length];
  crew.next++;
  s.asked++;
  s.current = { q, crew: crew.id, rider: rider.id };
  s.activePrompt = null;
  s.phase = "ask";
  return s;
}

export function begin(state: ConceptState): ConceptState {
  if (state.phase !== "ready") return state;
  return nextTurn(copy(state));
}

export function answered(state: ConceptState, r: ConceptAnswer): ConceptState {
  if (state.phase !== "ask" || !state.current) return state;
  const s = copy(state);
  const { q, crew: crewId, rider: riderId } = s.current!;
  const crew = s.crews[crewId];
  const rider = crew.riders.find((x) => x.id === riderId);
  if (rider) {
    rider.turns++;
    if (r.ok && r.tryNo === 1) rider.right++;
  }

  const earned = r.skipped
    ? 0
    : gemsFor(q, { ok: r.ok || r.together, tryNo: r.tryNo, together: r.together }, crew.streak);

  crew.gems += earned;
  crew.fromAnswers += earned;
  crew.streak = r.ok && !r.skipped ? crew.streak + 1 : 0;

  if (!r.ok && !r.skipped && !s.missed.some((m) => m.id === q.id)) {
    s.missed.push({ id: q.id, at: s.asked });
  }

  s.log.push({
    q: q.id,
    rider: riderId,
    crew: crewId,
    ok: r.ok,
    tryNo: r.tryNo,
    by: r.by,
    together: r.together,
    teacher: r.teacher,
    skipped: r.skipped,
    conceptOk: null,
    bonusGems: 0,
  });

  if ((r.ok || r.together) && !r.skipped && earned > 0) {
    const rawPrompt = pickConceptPrompt(s.gameId, s.plan.band, s.usedPrompts, () => rand(s));
    const order = shuffled([0, 1, 2] as const, () => rand(s));
    const prompt: ConceptPrompt = {
      ...rawPrompt,
      options: [rawPrompt.options[order[0]], rawPrompt.options[order[1]], rawPrompt.options[order[2]]],
      correctIndex: order.indexOf(rawPrompt.correctIndex) as 0 | 1 | 2,
    };
    s.usedPrompts.push(rawPrompt.id);
    s.activePrompt = { prompt, answerGems: earned, picked: null, ok: null, bonusGems: 0 };
    s.last = { ok: true, answerGems: earned, bonusGems: 0, conceptOk: null };
    s.phase = "concept";
    return s;
  }

  s.last = { ok: false, answerGems: 0, bonusGems: 0, conceptOk: null };
  s.phase = "held";
  return s;
}

export function chooseConcept(state: ConceptState, optionIndex: 0 | 1 | 2): ConceptState {
  if (state.phase !== "concept" || !state.activePrompt || !state.current) return state;
  const s = copy(state);
  const ap = s.activePrompt!;
  const ok = optionIndex === ap.prompt.correctIndex;
  const maxBonus = Math.floor(ap.answerGems * CONCEPT_RULES.bonusShare);
  const bonusGems = ok ? Math.max(5, maxBonus) : 0;
  // Strictly honor the 30% cap even for small base rewards
  const cappedBonus = Math.min(bonusGems, Math.floor(ap.answerGems * CONCEPT_RULES.bonusShare));

  ap.picked = optionIndex;
  ap.ok = ok;
  ap.bonusGems = cappedBonus;

  const crew = s.crews[s.current!.crew];
  crew.gems += cappedBonus;
  crew.fromConcepts += cappedBonus;
  if (ok) {
    crew.breakthroughs++;
    s.breakthroughs++;
  }
  s.resonance = Math.min(1, s.breakthroughs / Math.max(1, Math.ceil(s.total * 0.7)));

  const lastLog = s.log[s.log.length - 1];
  if (lastLog) {
    lastLog.conceptOk = ok;
    lastLog.bonusGems = cappedBonus;
  }
  s.last = { ok: true, answerGems: ap.answerGems, bonusGems: cappedBonus, conceptOk: ok };
  s.phase = "feedback";
  return s;
}

export function continueTurn(state: ConceptState): ConceptState {
  if (state.phase !== "feedback" && state.phase !== "held") return state;
  const s = copy(state);
  s.turn++;
  return nextTurn(s);
}

export function riderOf(state: ConceptState, riderId: string): ConceptRider | null {
  for (const c of state.crews) {
    const r = c.riders.find((x) => x.id === riderId);
    if (r) return r;
  }
  return null;
}

export function standings(state: ConceptState): { crew: ConceptCrew; place: number }[] {
  const sorted = [...state.crews].sort((a, b) => b.gems - a.gems || a.id - b.id);
  let place = 1;
  return sorted.map((crew, i) => {
    if (i > 0 && crew.gems < sorted[i - 1].gems) place = i + 1;
    return { crew, place };
  });
}

export function summary(state: ConceptState) {
  const seen = new Set<string>();
  let asked = 0;
  let right = 0;
  for (const l of state.log) {
    if (l.skipped || seen.has(l.q)) continue;
    seen.add(l.q);
    asked++;
    if (l.ok && l.tryNo === 1) right++;
  }
  return {
    asked,
    right,
    crews: state.crews.map((c) => ({ name: c.name, gems: c.gems })),
    breakthroughs: state.breakthroughs,
    resonance: Math.round(state.resonance * 100),
  };
}
