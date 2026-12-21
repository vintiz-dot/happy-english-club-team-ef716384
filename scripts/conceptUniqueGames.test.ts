import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CONCEPT_GAMES, CONCEPT_GAME_LIST } from "../src/lib/arcade/conceptGames";
import {
  CONCEPT_MECHANICS,
  linkConceptToQuestion,
  type ConceptBoardKind,
} from "../src/lib/arcade/conceptMechanics";
import { CONCEPT_PROMPTS } from "../src/lib/arcade/conceptPrompts";

const REPO = resolve(import.meta.dir, "..");
const EMOJI_RE = /\p{Extended_Pictographic}/u;
const VIOLENCE_RE = /\b(kill|blood|stab|gun|knife|corpse|murder|gore)\w*/i;
const BANNED_NEON_HEX_RE = /#(2ee6ff|38f2ff|4bf0ff|5ef2ff|3de8ff|27c8ff|9bf2ff|361433|5b2f5c|43225e|120918|110d2e)\b/i;
const BANNED_SCIFI_COPY_RE = /\b(plasma|volumetric|maglev|bio-dome|cyberpunk|hologram)\b|neon\s+(domino|foundry|suspension)/i;

const EXPECTED_BOARDS: readonly ConceptBoardKind[] = [
  "domino_cascade",
  "viewfinder_dial",
  "crucible_anvil",
  "balance_scales",
  "bridge_keystone",
  "railway_switch",
  "alembic_flasks",
  "compass_crossroads",
  "director_clapper",
  "astrolabe_rings",
];

describe("10 Distinct Handcrafted Concept Thinking Games", () => {
  it("gives every game a unique boardKind, unique artifactName, unique tactile slotLabels, and warm paper/ink colours", () => {
    expect(CONCEPT_GAME_LIST.length).toBe(10);

    const boardKinds = new Set<ConceptBoardKind>();
    const artifactNames = new Set<string>();
    const stepBadges = new Set<string>();
    const instructions = new Set<string>();
    const slotTupleKeys = new Set<string>();
    const allSlotLabels = new Set<string>();
    const accentInks = new Set<string>();
    const paperTints = new Set<string>();

    for (const g of CONCEPT_GAME_LIST) {
      const m = CONCEPT_MECHANICS[g.id];
      expect(m).toBeDefined();
      expect(m.id).toBe(g.id);
      expect(EXPECTED_BOARDS).toContain(m.boardKind);

      boardKinds.add(m.boardKind);
      artifactNames.add(m.artifactName);
      stepBadges.add(m.stepBadge);
      instructions.add(m.boardInstruction);
      slotTupleKeys.add(m.slotLabels.join(" | "));
      accentInks.add(m.accentInk.toLowerCase());
      paperTints.add(m.paperTint.toLowerCase());

      expect(m.slotLabels.length).toBe(3);
      expect(m.slotLabels[0]).toMatch(/\bA$/);
      expect(m.slotLabels[1]).toMatch(/\bB$/);
      expect(m.slotLabels[2]).toMatch(/\bC$/);
      for (const label of m.slotLabels) {
        allSlotLabels.add(label);
      }

      expect(/^#[0-9a-f]{6}$/i.test(m.accentInk)).toBe(true);
      expect(/^#[0-9a-f]{6}$/i.test(m.paperTint)).toBe(true);
      expect(BANNED_NEON_HEX_RE.test(m.accentInk)).toBe(false);
      expect(BANNED_NEON_HEX_RE.test(m.paperTint)).toBe(false);

      const combinedText = [m.artifactName, m.stepBadge, m.boardInstruction, ...m.slotLabels].join(" ");
      expect(EMOJI_RE.test(combinedText)).toBe(false);
      expect(BANNED_SCIFI_COPY_RE.test(combinedText)).toBe(false);
    }

    expect(boardKinds.size).toBe(10);
    expect(artifactNames.size).toBe(10);
    expect(stepBadges.size).toBe(10);
    expect(instructions.size).toBe(10);
    expect(slotTupleKeys.size).toBe(10);
    expect(allSlotLabels.size).toBe(30);
    expect(accentInks.size).toBe(10);
    expect(paperTints.size).toBe(10);
  });

  it("weaves the turn's language question into each game's thinking skill with 10 distinct bridge notes", () => {
    const sampleQuestion = "She ___ to the morning market by bicycle.";
    const bridgesWithQuestion = new Set<string>();
    const bridgesWithoutQuestion = new Set<string>();

    for (const g of CONCEPT_GAME_LIST) {
      const prompt = CONCEPT_PROMPTS[g.id][0];
      const withQ = linkConceptToQuestion(prompt, sampleQuestion);
      const plain = linkConceptToQuestion(prompt, null);

      expect(withQ.includes("\n")).toBe(false);
      expect(withQ.length).toBeGreaterThan(30);
      expect(withQ.length).toBeLessThan(170);
      expect(withQ).toContain("She ... to the morning market by bicycle.");
      expect(EMOJI_RE.test(withQ)).toBe(false);

      expect(plain.includes("\n")).toBe(false);
      expect(plain.length).toBeGreaterThan(25);
      expect(EMOJI_RE.test(plain)).toBe(false);

      bridgesWithQuestion.add(withQ);
      bridgesWithoutQuestion.add(plain);
    }

    expect(bridgesWithQuestion.size).toBe(10);
    expect(bridgesWithoutQuestion.size).toBe(10);

    // Long questions truncate cleanly on a single line
    const longQ =
      "Which connective best joins these two clauses about repairing the town greenhouse roof before autumn storms arrive?";
    const truncated = linkConceptToQuestion(CONCEPT_PROMPTS.dilemma_council[0], longQ);
    expect(truncated.includes("\n")).toBe(false);
    expect(truncated.length).toBeLessThan(170);
    expect(truncated).toContain("...");
  });

  it("eliminates all neon-cyan/cyberpunk-purple palettes and sci-fi jargon from conceptGames.ts", () => {
    const src = readFileSync(resolve(REPO, "src/lib/arcade/conceptGames.ts"), "utf8");
    expect(BANNED_NEON_HEX_RE.test(src)).toBe(false);

    const names = new Set<string>();
    const taglines = new Set<string>();
    const abouts = new Set<string>();
    const actions = new Set<string>();
    const successes = new Set<string>();
    const accents = new Set<string>();
    const secondaries = new Set<string>();

    for (const g of Object.values(CONCEPT_GAMES)) {
      names.add(g.name);
      taglines.add(g.tagline);
      abouts.add(g.about);
      actions.add(g.actionTitle);
      successes.add(g.successVerb);
      accents.add(g.palette.accent.toLowerCase());
      secondaries.add(g.palette.secondary.toLowerCase());

      const copy = [g.name, g.tagline, g.about, g.skillLabel, g.actionTitle, g.successVerb].join(" ");
      expect(BANNED_SCIFI_COPY_RE.test(copy)).toBe(false);
      expect(EMOJI_RE.test(copy)).toBe(false);

      for (const val of Object.values(g.palette)) {
        if (typeof val === "string") {
          expect(/^#[0-9a-f]{6}$/i.test(val)).toBe(true);
          expect(BANNED_NEON_HEX_RE.test(val)).toBe(false);
        }
      }
    }

    expect(names.size).toBe(10);
    expect(taglines.size).toBe(10);
    expect(abouts.size).toBe(10);
    expect(actions.size).toBe(10);
    expect(successes.size).toBe(10);
    expect(accents.size).toBe(10);
    expect(secondaries.size).toBe(10);
  });

  it("curates 60 warm, teacher-crafted prompts with unique IDs, balanced answer slots, and zero AI slop", () => {
    const promptIds = new Set<string>();
    const answerCounts = [0, 0, 0];

    for (const g of CONCEPT_GAME_LIST) {
      const list = CONCEPT_PROMPTS[g.id];
      expect(list.length).toBe(6);
      expect(list.filter((p) => p.tier === "young").length).toBe(3);
      expect(list.filter((p) => p.tier === "older").length).toBe(3);

      for (const p of list) {
        promptIds.add(p.id);
        answerCounts[p.correctIndex]++;
        const full = [p.situation, p.prompt, ...p.options, p.explanation, p.speakFrame].join(" ");
        expect(EMOJI_RE.test(full)).toBe(false);
        expect(VIOLENCE_RE.test(full)).toBe(false);
        expect(BANNED_SCIFI_COPY_RE.test(full)).toBe(false);
        expect(full.includes("—")).toBe(false);
        expect(p.speakFrame.includes("___")).toBe(true);
      }
    }

    expect(promptIds.size).toBe(60);
    expect(answerCounts[0]).toBeGreaterThan(10);
    expect(answerCounts[1]).toBeGreaterThan(10);
    expect(answerCounts[2]).toBeGreaterThan(10);
  });
});
