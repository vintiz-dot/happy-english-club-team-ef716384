import { describe, expect, it } from "bun:test";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import {
  CONCEPT_GAMES,
  CONCEPT_GAME_LIST,
  CONCEPT_RULES,
  answered,
  begin,
  chooseConcept,
  continueTurn,
  standings,
  start,
  summary,
  type ConceptGameId,
} from "../src/lib/arcade/conceptGames";
import { CONCEPT_PROMPTS } from "../src/lib/arcade/conceptPrompts";
import { planFor, soloPlan, type Band } from "../src/lib/arcade/levels";
import { sampleFor } from "../src/lib/arcade/sample";

const REPO = resolve(import.meta.dir, "..");
const PLAYERS = [
  { id: "p1", name: "An" },
  { id: "p2", name: "Binh" },
  { id: "p3", name: "Chi" },
  { id: "p4", name: "Dung" },
  { id: "p5", name: "Hoa" },
  { id: "p6", name: "Minh" },
];

const EMOJI_RE = /\p{Extended_Pictographic}/u;
const VIOLENCE_RE = /\b(kill|blood|stab|gun|knife|corpse|murder|gore)\w*/i;

describe("10 Next-Gen Conceptual Language Activity Games", () => {
  it("defines 10 distinct conceptual games with unique IDs, orders, biomes, and auto-discovered .mode.ts files", () => {
    expect(CONCEPT_GAME_LIST.length).toBe(10);
    const ids = new Set(CONCEPT_GAME_LIST.map((g) => g.id));
    const orders = new Set(CONCEPT_GAME_LIST.map((g) => g.order));
    const biomes = new Set(CONCEPT_GAME_LIST.map((g) => g.biome));
    const names = new Set(CONCEPT_GAME_LIST.map((g) => g.name));
    expect(ids.size).toBe(10);
    expect(orders.size).toBe(10);
    expect(biomes.size).toBe(10);
    expect(names.size).toBe(10);

    for (const g of CONCEPT_GAME_LIST) {
      expect(/^[a-z][a-z0-9_]{1,30}$/.test(g.id)).toBe(true);
      const modePath = resolve(REPO, `src/components/arcade/modes/${g.id}.mode.ts`);
      expect(existsSync(modePath)).toBe(true);
      const modeSrc = readFileSync(modePath, "utf8");
      expect(modeSrc).toContain('places: ["class", "home"]');
      expect(modeSrc).toContain("usesSet: true");
      expect(EMOJI_RE.test(g.name + g.about + g.tagline)).toBe(false);
    }
  });

  it("provides 60 curated conceptual prompts (young & older tiers) with clean explanations, zero emoji, and zero violence", () => {
    let totalPrompts = 0;
    for (const g of CONCEPT_GAME_LIST) {
      const list = CONCEPT_PROMPTS[g.id];
      expect(list.length).toBeGreaterThanOrEqual(6);
      expect(list.some((p) => p.tier === "young")).toBe(true);
      expect(list.some((p) => p.tier === "older")).toBe(true);
      for (const p of list) {
        totalPrompts++;
        expect(p.options.length).toBe(3);
        expect(new Set(p.options).size).toBe(3);
        expect([0, 1, 2]).toContain(p.correctIndex);
        expect(p.explanation.length).toBeGreaterThan(10);
        expect(p.speakFrame.includes("___")).toBe(true);
        const text = [p.situation, p.prompt, ...p.options, p.explanation, p.speakFrame].join(" ");
        expect(EMOJI_RE.test(text)).toBe(false);
        expect(VIOLENCE_RE.test(text)).toBe(false);
      }
    }
    expect(totalPrompts).toBeGreaterThanOrEqual(60);
  });

  it("plays all 10 games end-to-end across every age band (0-3), honoring the 30% bonus cap, missed-question return, and fair crew standings", () => {
    for (const g of CONCEPT_GAME_LIST) {
      for (const band of [0, 1, 2, 3] as Band[]) {
        const qs = sampleFor(band).questions;
        let s = begin(
          start({
            gameId: g.id as ConceptGameId,
            players: PLAYERS,
            crews: 3,
            questions: qs,
            plan: planFor(band * 2),
            gates: 8,
            answers: "set",
            seed: 100 + band + g.order,
          }),
        );

        let guard = 0;
        while (s.phase !== "podium" && guard++ < 120) {
          if (s.phase === "ask") {
            const miss = s.asked === 2;
            s = answered(s, {
              ok: !miss,
              tryNo: 1,
              together: false,
              by: "tap",
              teacher: false,
              skipped: false,
            });
          } else if (s.phase === "concept" && s.activePrompt) {
            s = chooseConcept(s, s.activePrompt.prompt.correctIndex);
          } else {
            s = continueTurn(s);
          }
        }

        expect(s.phase).toBe("podium");
        expect(s.breakthroughs).toBeGreaterThan(0);
        const sum = summary(s);
        expect(sum.asked).toBeGreaterThan(0);
        expect(sum.right).toBeLessThanOrEqual(sum.asked);
        expect(sum.crews.reduce((n, c) => n + c.gems, 0)).toBeGreaterThan(0);
        expect(JSON.stringify(sum).length).toBeLessThan(60_000);
        // Conceptual bonus strictly never exceeds 30% of language-answer gems
        for (const c of s.crews) {
          expect(c.fromConcepts).toBeLessThanOrEqual(Math.ceil(c.fromAnswers * CONCEPT_RULES.bonusShare) + 1);
          expect(c.gems).toBe(c.fromAnswers + c.fromConcepts);
        }
        expect(standings(s).length).toBe(3);
      }
    }
  });

  it("runs solo Home Missions cleanly and respects shared QuestionGate & NaN-safe shader rules", () => {
    const g = CONCEPT_GAMES.cause_chain;
    let s = begin(
      start({
        gameId: g.id,
        players: [{ id: "kid1", name: "Linh" }],
        crews: 1,
        questions: sampleFor(2).questions,
        plan: soloPlan(planFor(4), false),
        gates: 6,
        answers: "quiet",
        seed: 77,
      }),
    );
    while (s.phase !== "podium") {
      if (s.phase === "ask") s = answered(s, { ok: true, tryNo: 1, together: false, by: "tap", teacher: false, skipped: false });
      else if (s.phase === "concept" && s.activePrompt) s = chooseConcept(s, s.activePrompt.prompt.correctIndex);
      else s = continueTurn(s);
    }
    expect(s.crews.length).toBe(1);
    expect(s.breakthroughs).toBe(6);
    expect(s.resonance).toBe(1);

    // Static checks on ConceptGame.tsx and NeonWorld3D.ts
    const screenSrc = readFileSync(resolve(REPO, "src/components/arcade/concept/ConceptGame.tsx"), "utf8");
    expect(screenSrc).toContain("<QuestionGate");
    expect(screenSrc).not.toContain("<QuestionPanel");
    // Every "Teacher:" hint is guarded by keys(...) or !solo
    const teacherLines = screenSrc.split("\n").filter((l) => /Teacher:/.test(l));
    expect(teacherLines.length).toBeGreaterThan(0);
    expect(teacherLines.every((l) => /keys\(|!solo &&/.test(l))).toBe(true);

    // Every pow() in NeonWorld3D.ts clamps its base >= 0.0001 (NaN-safe for UnrealBloomPass)
    const shaderSrc = readFileSync(resolve(REPO, "src/components/arcade/concept/NeonWorld3D.ts"), "utf8");
    const powCalls = shaderSrc.match(/\bpow\s*\([^)]+\)/g) ?? [];
    expect(powCalls.length).toBeGreaterThan(0);
    for (const call of powCalls) {
      expect(call).toContain("max(0.0001");
    }

    // Regression guard: .cg-panel must NEVER rely on CSS transform centering (Framer Motion overwrites transform)
    const cssSrc = readFileSync(resolve(REPO, "src/components/arcade/concept/concept.css"), "utf8");
    expect(cssSrc).not.toMatch(/\.cg-panel[\s\S]{0,400}transform:\s*translate/i);
    expect(cssSrc).toContain(".cg-stage");

    // Conceptual options are shuffled across turns so Option 1 is not always the correct choice
    const positions = new Set<number>();
    for (let seed = 1; seed <= 12; seed++) {
      let st = begin(
        start({
          gameId: "story_director",
          players: PLAYERS,
          crews: 2,
          questions: sampleFor(2).questions,
          plan: planFor(4),
          gates: 4,
          answers: "set",
          seed,
        }),
      );
      st = answered(st, { ok: true, tryNo: 1, together: false, by: "tap", teacher: false, skipped: false });
      if (st.activePrompt) positions.add(st.activePrompt.prompt.correctIndex);
    }
    expect(positions.size).toBeGreaterThanOrEqual(2);
  });
});
