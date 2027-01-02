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
import { answerKey, backNowIndex, pickBestIndex, pickDueIndex, separateAdjacentAnswers, spaceAnswers } from "./order";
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
  /** Warm handcrafted storybook & diorama palette hexes for 3D sky, lighting, water, and tactile HUD */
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
    tagline: "TRACE CAUSES & EFFECTS ALONG THE TIMBER PIER",
    about: "Answer a question to stand carved cedar dominoes upright along the pier, then pick the true cause-and-effect link to send a warm timber cascade across the sunset harbour.",
    bloomVerb: "Analyze",
    skillLabel: "Cause & Effect Chains",
    actionTitle: "Tip the True Cause & Effect Path",
    successVerb: "Cedar Pier Cascade Complete!",
    biome: "harbour_domino",
    palette: {
      skyTop: "#1f2d42",
      skyMid: "#4f647d",
      skyHorizon: "#e8925c",
      sun: "#f6cf78",
      accent: "#d96543",
      secondary: "#4d9e84",
      waterDeep: "#162d3d",
      waterShallow: "#2e687a",
      fog: "#44424f",
      hasOcean: true,
      hasRain: false,
    },
  },
  perspective_shift: {
    id: "perspective_shift",
    order: 90,
    name: "Rooftop Obscura",
    tagline: "TURN THE BRASS LENS · SEE THROUGH ANOTHER VIEWPOINT",
    about: "Answer to focus the brass rooftop camera-obscura prism, then judge how a listener, narrator, or word choice changes the view across rain-washed terracotta roofs.",
    bloomVerb: "Evaluate",
    skillLabel: "Perspective & Point of View",
    actionTitle: "Rotate the Brass Viewfinder",
    successVerb: "Camera Obscura Focused!",
    biome: "skyline_prism",
    palette: {
      skyTop: "#1c2b3d",
      skyMid: "#3b5673",
      skyHorizon: "#df8568",
      sun: "#f3cf94",
      accent: "#d99b38",
      secondary: "#5b8fb8",
      waterDeep: "#162433",
      waterShallow: "#2b4d69",
      fog: "#2c3e54",
      hasOcean: false,
      hasRain: true,
    },
  },
  concept_forge: {
    id: "concept_forge",
    order: 100,
    name: "Artisan Foundry",
    tagline: "SORT SPECIMENS · STAMP THE ODD IDEA OUT",
    about: "Answer right to stoke the master artisan's copper and terracotta kiln, then sort concepts on the wooden bench and stamp the idea that breaks the pattern.",
    bloomVerb: "Analyze",
    skillLabel: "Categorization & Odd-One-Out",
    actionTitle: "Stamp the Artisan Specimen Tray",
    successVerb: "Copper Kiln Fired!",
    biome: "neon_foundry",
    palette: {
      skyTop: "#2b1c17",
      skyMid: "#5c3528",
      skyHorizon: "#e07642",
      sun: "#f5c26b",
      accent: "#d97236",
      secondary: "#5c9c84",
      waterDeep: "#211612",
      waterShallow: "#4a2c20",
      fog: "#3d251c",
      hasOcean: false,
      hasRain: false,
    },
  },
  argument_court: {
    id: "argument_court",
    order: 110,
    name: "Verdict Tower",
    tagline: "WEIGH REAL PROOF · TIP THE MARBLE & BRASS SCALES",
    about: "Open the classical courthouse terrace with right answers, then weigh verifiable proof against loose opinion on the carved marble and brass balance scales.",
    bloomVerb: "Evaluate",
    skillLabel: "Claim, Evidence & Reasoning",
    actionTitle: "Weigh Proof on the Brass Scales",
    successVerb: "Brass Scales Tipped!",
    biome: "verdict_scales",
    palette: {
      skyTop: "#1f2a3c",
      skyMid: "#465870",
      skyHorizon: "#e8a568",
      sun: "#f7dc8e",
      accent: "#cfa03c",
      secondary: "#6e9887",
      waterDeep: "#152233",
      waterShallow: "#2c4966",
      fog: "#354356",
      hasOcean: true,
      hasRain: false,
    },
  },
  metaphor_bridge: {
    id: "metaphor_bridge",
    order: 120,
    name: "Keystone Bay",
    tagline: "SET THE ARCH KEYSTONE · BRIDGE TWO IDEAS",
    about: "Raise stone bridge piers and iron cables with right answers, then complete analogies and unpack figurative language to lock the central keystone above the bay.",
    bloomVerb: "Synthesize",
    skillLabel: "Analogies & Figurative Meaning",
    actionTitle: "Lower the Central Keystone",
    successVerb: "Bay Arch Locked!",
    biome: "suspension_bridge",
    palette: {
      skyTop: "#1d2b3a",
      skyMid: "#3f5b73",
      skyHorizon: "#e59c6b",
      sun: "#f5d38c",
      accent: "#53a68c",
      secondary: "#d99848",
      waterDeep: "#142738",
      waterShallow: "#2a5870",
      fog: "#2f4254",
      hasOcean: true,
      hasRain: false,
    },
  },
  time_architect: {
    id: "time_architect",
    order: 130,
    name: "Clocktower Line",
    tagline: "THROW THE BRASS SWITCH · ORDER EVENTS IN TIME",
    about: "Wind the station clocktower with right answers, then solve sequence and tense puzzles on the brass switchboard to send the heritage wooden tram along the viaduct.",
    bloomVerb: "Analyze",
    skillLabel: "Temporal & Tense Logic",
    actionTitle: "Pull the Timeline Track Lever",
    successVerb: "Heritage Tram Departed!",
    biome: "chrono_maglev",
    palette: {
      skyTop: "#1e2736",
      skyMid: "#43536b",
      skyHorizon: "#de9560",
      sun: "#f4cf82",
      accent: "#cc883a",
      secondary: "#6b8f71",
      waterDeep: "#17202b",
      waterShallow: "#304357",
      fog: "#2e3a4d",
      hasOcean: false,
      hasRain: true,
    },
  },
  word_alchemy: {
    id: "word_alchemy",
    order: 140,
    name: "Conservatory Lab",
    tagline: "DISTIL ROOTS, AFFIXES & SHADES OF MEANING",
    about: "Warm the curved glass botanical conservatory with right answers, then combine prefixes, suffixes, roots, and word intensity across glass alembic flasks.",
    bloomVerb: "Synthesize",
    skillLabel: "Morphology & Word Nuance",
    actionTitle: "Blend the Botanical Word Flask",
    successVerb: "Botanical Tincture Brewed!",
    biome: "morph_biodome",
    palette: {
      skyTop: "#19302c",
      skyMid: "#2e594e",
      skyHorizon: "#8cc49e",
      sun: "#f4e3b2",
      accent: "#4fa87a",
      secondary: "#de9e42",
      waterDeep: "#122624",
      waterShallow: "#245750",
      fog: "#21403b",
      hasOcean: true,
      hasRain: false,
    },
  },
  dilemma_council: {
    id: "dilemma_council",
    order: 150,
    name: "Lantern Crossroads",
    tagline: "STEER THE CIVIC COMPASS · WEIGH REAL CONSEQUENCES",
    about: "Light silk lanterns around the banyan market square with right answers, then weigh real-life choices and logical connectives to guide the neighbourhood.",
    bloomVerb: "Evaluate",
    skillLabel: "Consequences & Connectives",
    actionTitle: "Steer the Crossroads Compass",
    successVerb: "Market Quarter Lit!",
    biome: "plaza_rings",
    palette: {
      skyTop: "#26212e",
      skyMid: "#57434a",
      skyHorizon: "#e68a56",
      sun: "#f7d47c",
      accent: "#e39f42",
      secondary: "#c95b42",
      waterDeep: "#1c1c29",
      waterShallow: "#3b3a4f",
      fog: "#3d3138",
      hasOcean: false,
      hasRain: false,
    },
  },
  story_director: {
    id: "story_director",
    order: 160,
    name: "Cinema Coast",
    tagline: "READ BETWEEN THE LINES · SNAP THE CLAPPERBOARD",
    about: "Cue warm barn-door stage lamps with right answers, then infer unspoken motives, hidden feelings, and tone across an open-air coastal wooden soundstage.",
    bloomVerb: "Synthesize",
    skillLabel: "Narrative Inference & Tone",
    actionTitle: "Snap the Scene Clapperboard",
    successVerb: "Coastal Scene Captured!",
    biome: "cinema_lot",
    palette: {
      skyTop: "#26222e",
      skyMid: "#5e454c",
      skyHorizon: "#e88a60",
      sun: "#f5d27e",
      accent: "#e39c3b",
      secondary: "#d6684f",
      waterDeep: "#192436",
      waterShallow: "#354e70",
      fog: "#40323c",
      hasOcean: true,
      hasRain: false,
    },
  },
  logic_vault: {
    id: "logic_vault",
    order: 170,
    name: "Paradox Island",
    tagline: "ALIGN THE BRASS ASTROLABE · CATCH LOGICAL FLAWS",
    about: "Turn engraved brass gears inside a striped stone lighthouse with right answers, then expose contradictions, false causes, and hasty leaps to light the sea beacon.",
    bloomVerb: "Evaluate",
    skillLabel: "Deductive Logic & Spotting Flaws",
    actionTitle: "Align the Brass Astrolabe Ring",
    successVerb: "Beacon Astrolabe Unlatched!",
    biome: "lighthouse_vault",
    palette: {
      skyTop: "#152238",
      skyMid: "#2c456b",
      skyHorizon: "#e38c59",
      sun: "#f6d47a",
      accent: "#deb048",
      secondary: "#689ab8",
      waterDeep: "#0e1d30",
      waterShallow: "#1f4766",
      fog: "#203352",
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
  const backIx = backNowIndex(s.pool, (id) => byId(s, id), prevKey, s.asked, s.total);
  const dueIx = pickDueIndex(s.missed, (id) => byId(s, id), prevKey, (m) => s.asked - m.at >= CONCEPT_RULES.backAfter);
  let qId: string | undefined;
  if (backIx >= 0) {
    qId = s.pool.splice(backIx, 1)[0];
  } else if (dueIx >= 0) {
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
