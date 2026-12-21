/**
 * Handcrafted tactile board metadata and turn-bridge helpers for HEC's 10 Conceptual Thinking Games.
 *
 * Each game pairs its Bloom's thinking skill with a distinct physical tabletop/diorama mechanism
 * so no two games share the same board widget, slot wording, or colour ink.
 *
 * Pure module: zero React, zero DOM, zero Three.js imports. Zero emoji.
 */
import type { ConceptGameId, ConceptPrompt } from "./conceptPrompts";

export type ConceptBoardKind =
  | "domino_cascade"
  | "viewfinder_dial"
  | "crucible_anvil"
  | "balance_scales"
  | "bridge_keystone"
  | "railway_switch"
  | "alembic_flasks"
  | "compass_crossroads"
  | "director_clapper"
  | "astrolabe_rings";

export interface ConceptMechanicMeta {
  id: ConceptGameId;
  boardKind: ConceptBoardKind;
  artifactName: string;
  stepBadge: string;
  boardInstruction: string;
  slotLabels: readonly [string, string, string];
  accentInk: string;
  paperTint: string;
}

export const CONCEPT_MECHANICS: Record<ConceptGameId, ConceptMechanicMeta> = {
  cause_chain: {
    id: "cause_chain",
    boardKind: "domino_cascade",
    artifactName: "Harbour Timber Domino Track",
    stepBadge: "Cedar Pier · Cause to Effect",
    boardInstruction: "Tip the lead cedar tile into Topple Path A, B, or C to complete the harbour chain.",
    slotLabels: ["Topple Path A", "Topple Path B", "Topple Path C"],
    accentInk: "#b84a27",
    paperTint: "#fbf3e6",
  },
  perspective_shift: {
    id: "perspective_shift",
    boardKind: "viewfinder_dial",
    artifactName: "Brass Rooftop Viewfinder Dial",
    stepBadge: "Camera Obscura · Viewpoint Lens",
    boardInstruction: "Rotate the brass optical ring to Lens Angle A, B, or C to frame the truest viewpoint.",
    slotLabels: ["Lens Angle A", "Lens Angle B", "Lens Angle C"],
    accentInk: "#2b5d84",
    paperTint: "#f3f6fa",
  },
  concept_forge: {
    id: "concept_forge",
    boardKind: "crucible_anvil",
    artifactName: "Artisan Kiln & Anvil Bench",
    stepBadge: "Copper Kiln · Pattern Bench",
    boardInstruction: "Stamp Specimen Tray A, B, or C on the artisan bench to sort the group cleanly.",
    slotLabels: ["Specimen Tray A", "Specimen Tray B", "Specimen Tray C"],
    accentInk: "#a63d1e",
    paperTint: "#faeee3",
  },
  argument_court: {
    id: "argument_court",
    boardKind: "balance_scales",
    artifactName: "Carved Marble Balance Scales",
    stepBadge: "Verdict Bench · Proof Weight",
    boardInstruction: "Place Scale Pan Weight A, B, or C onto the brass pan to tip the beam with real proof.",
    slotLabels: ["Scale Pan Weight A", "Scale Pan Weight B", "Scale Pan Weight C"],
    accentInk: "#8c6218",
    paperTint: "#faf5e6",
  },
  metaphor_bridge: {
    id: "metaphor_bridge",
    boardKind: "bridge_keystone",
    artifactName: "Bay Stone Keystone Truss",
    stepBadge: "Stone Span · Keystone Arch",
    boardInstruction: "Lower Keystone Arch A, B, or C into the central span so both halves of the comparison lock.",
    slotLabels: ["Keystone Arch A", "Keystone Arch B", "Keystone Arch C"],
    accentInk: "#236b5c",
    paperTint: "#eef6f2",
  },
  time_architect: {
    id: "time_architect",
    boardKind: "railway_switch",
    artifactName: "Clocktower Tramway Switchboard",
    stepBadge: "Heritage Line · Timeline Switch",
    boardInstruction: "Pull brass Track Lever A, B, or C on the station board to put the events in true order.",
    slotLabels: ["Track Lever A", "Track Lever B", "Track Lever C"],
    accentInk: "#7c4a1d",
    paperTint: "#f8f1e3",
  },
  word_alchemy: {
    id: "word_alchemy",
    boardKind: "alembic_flasks",
    artifactName: "Conservatory Glass Alembics",
    stepBadge: "Glasshouse · Word Tincture",
    boardInstruction: "Open Botanical Flask A, B, or C to distil the exact root, affix, or shade of meaning.",
    slotLabels: ["Botanical Flask A", "Botanical Flask B", "Botanical Flask C"],
    accentInk: "#2a6f4e",
    paperTint: "#eef7ee",
  },
  dilemma_council: {
    id: "dilemma_council",
    boardKind: "compass_crossroads",
    artifactName: "Lantern Plaza Civic Compass",
    stepBadge: "Market Square · Civic Compass",
    boardInstruction: "Steer the brass needle down District Route A, B, or C after weighing who each choice affects.",
    slotLabels: ["District Route A", "District Route B", "District Route C"],
    accentInk: "#9e3b2e",
    paperTint: "#fcf2e8",
  },
  story_director: {
    id: "story_director",
    boardKind: "director_clapper",
    artifactName: "Coastal Stage Clapperboard",
    stepBadge: "Soundstage · Scene Clapper",
    boardInstruction: "Snap the wooden clapperboard on Scene Take A, B, or C to capture what the clues imply.",
    slotLabels: ["Scene Take A", "Scene Take B", "Scene Take C"],
    accentInk: "#94561c",
    paperTint: "#fbf4e8",
  },
  logic_vault: {
    id: "logic_vault",
    boardKind: "astrolabe_rings",
    artifactName: "Lighthouse Brass Astrolabe",
    stepBadge: "Beacon Vault · Cipher Rings",
    boardInstruction: "Turn engraved Astrolabe Ring A, B, or C into place to expose where the reasoning slips.",
    slotLabels: ["Astrolabe Ring A", "Astrolabe Ring B", "Astrolabe Ring C"],
    accentInk: "#23486e",
    paperTint: "#f1f5f9",
  },
};

const PROMPT_PREFIX_TO_GAME: Record<string, ConceptGameId> = {
  cc: "cause_chain",
  ps: "perspective_shift",
  cf: "concept_forge",
  ac: "argument_court",
  mb: "metaphor_bridge",
  ta: "time_architect",
  wa: "word_alchemy",
  dc: "dilemma_council",
  sd: "story_director",
  lv: "logic_vault",
};

function inferGameFromPrompt(prompt: ConceptPrompt): ConceptGameId | null {
  const prefix = (prompt.id ?? "").split("-")[0]?.toLowerCase() ?? "";
  return PROMPT_PREFIX_TO_GAME[prefix] ?? null;
}

function cleanQuestionExcerpt(questionText?: string | null): string {
  if (!questionText) return "";
  const compact = questionText
    .replace(/_{2,}/g, "...")
    .replace(/\s+/g, " ")
    .replace(/^["'\s]+|["'\s]+$/g, "")
    .trim();
  if (!compact) return "";
  if (compact.length <= 46) return compact;
  const cut = compact.slice(0, 44);
  const lastSpace = cut.lastIndexOf(" ");
  const base = (lastSpace >= 24 ? cut.slice(0, lastSpace) : cut).replace(/[.,;:!?-]+$/, "");
  return `${base}...`;
}

const BRIDGE_TEMPLATES: Record<
  ConceptGameId,
  { withQuestion: (q: string) => string; plain: string }
> = {
  cause_chain: {
    withQuestion: (q) => `Your answer on "${q}" stood the harbour tiles upright; now trace which effect topples next.`,
    plain: "The harbour tiles stand upright; trace which effect truly follows from the cause.",
  },
  perspective_shift: {
    withQuestion: (q) => `Solving "${q}" focused the rooftop lens; now turn the dial to see through another viewpoint.`,
    plain: "The rooftop lens is focused; turn the dial to see through another viewpoint.",
  },
  concept_forge: {
    withQuestion: (q) => `Cracking "${q}" warmed the copper kiln; now inspect the trays and spot what fits the rule.`,
    plain: "The copper kiln is warm; inspect the trays and spot what fits the rule.",
  },
  argument_court: {
    withQuestion: (q) => `Clearing "${q}" steadied the marble beam; now set the weight of real proof onto the pan.`,
    plain: "The marble beam stands level; set the weight of real proof onto the pan.",
  },
  metaphor_bridge: {
    withQuestion: (q) => `Your answer to "${q}" anchored both stone piers; now slot the keystone connection into the arch.`,
    plain: "Both stone piers stand firm; slot the keystone connection into the arch.",
  },
  time_architect: {
    withQuestion: (q) => `Answering "${q}" wound the clocktower gears; now pull the switch lever for the true timeline.`,
    plain: "The clocktower gears are turning; pull the switch lever for the true timeline.",
  },
  word_alchemy: {
    withQuestion: (q) => `Solving "${q}" warmed the glasshouse flasks; now distil how the word parts shape the meaning.`,
    plain: "The glasshouse flasks are warm; distil how the word parts shape the meaning.",
  },
  dilemma_council: {
    withQuestion: (q) => `Your answer on "${q}" lit the plaza lantern; now weigh who each route helps before steering.`,
    plain: "The plaza lantern is lit; weigh who each route helps before steering.",
  },
  story_director: {
    withQuestion: (q) => `Getting "${q}" right cued the stage lamps; now read the quiet clues between the lines.`,
    plain: "The coastal stage lamps are up; read the quiet clues between the lines.",
  },
  logic_vault: {
    withQuestion: (q) => `Unlocking "${q}" freed the outer brass ring; now turn the astrolabe to catch the hidden flaw.`,
    plain: "The outer brass ring is free; turn the astrolabe to catch the hidden flaw.",
  },
};

/**
 * Returns a concise 1-line bridge note connecting the turn's language question to the
 * active game's thinking skill so both halves of a turn feel woven together.
 */
export function linkConceptToQuestion(prompt: ConceptPrompt, questionText?: string | null): string {
  const gameId = inferGameFromPrompt(prompt);
  const excerpt = cleanQuestionExcerpt(questionText);
  if (gameId) {
    const tpl = BRIDGE_TEMPLATES[gameId];
    return excerpt ? tpl.withQuestion(excerpt) : tpl.plain;
  }
  return excerpt
    ? `Your answer on "${excerpt}" unlocked the mechanism; now apply the same sharp eye to this puzzle.`
    : "The mechanism is unlocked; look closely at the clues before choosing A, B, or C.";
}
