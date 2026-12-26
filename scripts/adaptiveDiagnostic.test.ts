import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  CAT_LEVELS,
  CAT_RULES,
  CAT_SKILLS,
  GUESS,
  levelCentre,
  levelIndex,
  levelOfTheta,
  pCorrect,
  priorDifficulty,
  seededRng,
} from "../supabase/functions/_lib/cat-engine";
import {
  advance,
  diagnosticBankReady,
  diagnosticStartLevel,
  receptiveResult,
  recordAnswer,
  startDiagnosticState,
  type CatBankItem,
} from "../supabase/functions/_lib/cat-test";
import {
  formatScheduleLabel,
  inferCurriculumLevel,
  parseAgeRange,
  recommendClassesForDiagnostic,
  type PlacementClassCandidate,
} from "../src/lib/levelDefense/classPlacement";
import {
  recommendClassesForDiagnostic as edgeRecommendClasses,
} from "../supabase/functions/_lib/diagnostic-placement";
import { isPublicPath } from "../src/lib/publicPaths";

function makeSimulatedBank(perCell = 20): CatBankItem[] {
  const rng = seededRng(20261226);
  const items: CatBankItem[] = [];
  for (const level of CAT_LEVELS) {
    for (const skill of CAT_SKILLS) {
      for (let i = 0; i < perCell; i++) {
        const prior = priorDifficulty(level);
        const jitter = (rng() - 0.5) * 0.6;
        items.push({
          id: `${level}-${skill}-${i}`,
          level,
          skill,
          status: "live",
          b: Math.round((prior + jitter) * 1000) / 1000,
        });
      }
    }
  }
  return items;
}

describe("Adaptive Diagnostic CAT Engine for New Students", () => {
  test("diagnosticStartLevel maps age, school grade, and explicit hints without biasing scorePrior", () => {
    expect(diagnosticStartLevel({ age: 6 })).toBe("Pre-A1");
    expect(diagnosticStartLevel({ age: 9 })).toBe("A1");
    expect(diagnosticStartLevel({ age: 11 })).toBe("A2");
    expect(diagnosticStartLevel({ age: 15 })).toBe("B1");

    expect(diagnosticStartLevel({ schoolGrade: 1 })).toBe("Pre-A1");
    expect(diagnosticStartLevel({ schoolGrade: 4 })).toBe("A1");
    expect(diagnosticStartLevel({ schoolGrade: 6 })).toBe("A2");
    expect(diagnosticStartLevel({ schoolGrade: 9 })).toBe("B1");

    expect(diagnosticStartLevel({ startLevel: "B2", age: 7 })).toBe("B2");
    expect(diagnosticStartLevel({})).toBe("A2");

    const sLow = startDiagnosticState({ startLevel: "Pre-A1", includeWriting: true }, seededRng(1));
    const sHigh = startDiagnosticState({ startLevel: "B2", includeWriting: false }, seededRng(1));

    // Score prior MUST remain identical regardless of age/grade starting hint
    expect(sLow.prior_mean).toBe(CAT_RULES.scorePrior.mean);
    expect(sHigh.prior_mean).toBe(CAT_RULES.scorePrior.mean);
    expect(sLow.prior_sd).toBe(CAT_RULES.scorePrior.sd);
    expect(sHigh.prior_sd).toBe(CAT_RULES.scorePrior.sd);
    expect(sLow.select_theta).toBe(levelCentre("Pre-A1"));
    expect(sHigh.select_theta).toBe(levelCentre("B2"));
    expect(sLow.mode).toBe("diagnostic");
  });

  test("diagnosticBankReady checks multi-band coverage across at least 3 CEFR bands", () => {
    expect(diagnosticBankReady({ A1: 12, A2: 12, B1: 12 })).toBe(true);
    expect(diagnosticBankReady({ A1: 30, A2: 6 })).toBe(false); // only 2 bands have >= 6
    expect(diagnosticBankReady({ A1: 10, A2: 10, B1: 10 })).toBe(false); // 30 < 36
  });

  test("includeWriting toggle routes MCQ completion to 'writing' (true) or straight to 'done' (false)", () => {
    const bank = makeSimulatedBank(15);
    const runOne = (includeWriting: boolean) => {
      const rng = seededRng(includeWriting ? 101 : 202);
      let st = startDiagnosticState({ startLevel: "A2", includeWriting }, rng);
      for (let step = 0; step < 60; step++) {
        st = advance(st, bank, new Set(), rng);
        if (st.phase !== "mcq" || !st.next) break;
        const right = rng() < pCorrect(0.4, st.next.b, GUESS);
        st = recordAnswer(st, st.next.item_id, right ? 2 : 0, 2);
      }
      return st;
    };

    const withW = runOne(true);
    const noW = runOne(false);
    expect(withW.phase).toBe("writing");
    expect(noW.phase).toBe("done");
    expect(withW.asked.filter((a) => a.scored).length).toBeGreaterThanOrEqual(CAT_RULES.minItems);
    expect(noW.asked.filter((a) => a.scored).length).toBeGreaterThanOrEqual(CAT_RULES.minItems);
  });

  test("simulated guessing new students converge accurately even when 3 levels away from their age warm-start", () => {
    const bank = makeSimulatedBank(20);
    const rng = seededRng(777);
    const thetas = Array.from({ length: 120 }, () => -3.0 + 5.5 * rng());

    let withinOne = 0;
    let shiftSum = 0;

    for (const theta of thetas) {
      // Simulate the same guessing child starting with a Pre-A1 hint vs a B1 hint
      const sim = (startLevel: "Pre-A1" | "B1", seedOffset: number) => {
        const r = seededRng(Math.round((theta + 5) * 10000) + seedOffset);
        let st = startDiagnosticState({ startLevel, includeWriting: false }, r);
        for (let guard = 0; guard < 60; guard++) {
          st = advance(st, bank, new Set(), r);
          if (st.phase !== "mcq" || !st.next) break;
          // Child guesses at GUESS (0.2) when they do not know the item
          const right = r() < pCorrect(theta, st.next.b, GUESS);
          st = recordAnswer(st, st.next.item_id, right ? 1 : 3, 1);
        }
        return receptiveResult(st);
      };

      const fromLow = sim("Pre-A1", 11);
      const fromHigh = sim("B1", 29);
      const trueIdx = levelIndex(levelOfTheta(theta));
      if (Math.abs(levelIndex(fromLow.receptive_level) - trueIdx) <= 1) withinOne++;
      shiftSum += fromHigh.theta - fromLow.theta;
    }

    expect(withinOne / thetas.length).toBeGreaterThanOrEqual(0.97);
    expect(Math.abs(shiftSum / thetas.length)).toBeLessThanOrEqual(0.14);
  }, 20_000);
});

describe("Active HEC Class Placement Recommender", () => {
  const sampleClasses: PlacementClassCandidate[] = [
    {
      id: "cls-look1",
      name: "Mars · Starters",
      curriculum: "Look 1 & Phonics",
      age_range: "6-7",
      max_students: 12,
      enrolled_count: 8,
      peer_levels: ["Pre-A1", "Pre-A1"],
      peer_ages: [6, 7],
      teacher_name: "Ms. Lan",
      schedule_template: { weeklySlots: [{ dayOfWeek: 2, startTime: "17:30" }, { dayOfWeek: 5, startTime: "17:30" }] },
    },
    {
      id: "cls-od2-open",
      name: "Jupiter · Tue/Fri",
      curriculum: "Oxford Discover 2",
      age_range: "9-11",
      max_students: 12,
      enrolled_count: 9,
      peer_levels: ["A2", "A2", "A1+"],
      peer_ages: [9, 10, 10],
      teacher_name: "Mr. Tom",
      schedule_template: { weeklySlots: [{ dayOfWeek: 2, startTime: "18:00" }, { dayOfWeek: 5, startTime: "18:00" }] },
    },
    {
      id: "cls-od2-full",
      name: "Jupiter · Mon/Thu (Full)",
      curriculum: "Oxford Discover 2",
      age_range: "9-11",
      max_students: 10,
      enrolled_count: 10,
      peer_levels: ["A2", "A2"],
      peer_ages: [10, 11],
      teacher_name: "Mr. Tom",
    },
    {
      id: "cls-ielts",
      name: "Sun · IELTS Y1",
      curriculum: "HEC IELTS Speaking & Listening",
      age_range: "13-16",
      max_students: 14,
      enrolled_count: 7,
      peer_levels: ["B2", "B1+"],
      peer_ages: [14, 15],
      teacher_name: "Mr. David",
    },
  ];

  test("infers curriculum levels, parses age ranges, and formats schedules", () => {
    expect(inferCurriculumLevel("Look 1 & First Words")).toBe("Pre-A1");
    expect(inferCurriculumLevel("Oxford Discover 1")).toBe("A1");
    expect(inferCurriculumLevel("Oxford Discover 2")).toBe("A2");
    expect(inferCurriculumLevel("Reach Higher 3A")).toBe("A2");
    expect(inferCurriculumLevel("Oxford Discover 4")).toBe("B1");
    expect(inferCurriculumLevel("HEC IELTS Year 1")).toBe("B2");

    expect(parseAgeRange("9-12")).toEqual([9, 12]);
    expect(parseAgeRange("13+")).toEqual([13, 20]);
    expect(formatScheduleLabel({ weeklySlots: [{ dayOfWeek: 1, startTime: "17:30" }, { dayOfWeek: 4, startTime: "17:30" }] })).toBe("Mon/Thu 17:30");
  });

  test("ranks open age-matched CEFR classes above full or mismatched classes and stays mirrored with edge copy", () => {
    const recs = recommendClassesForDiagnostic({
      levelEstimate: "A2",
      interval: ["A1", "A2"],
      candidateAge: 10,
      classes: sampleClasses,
    });
    const edgeRecs = edgeRecommendClasses({
      levelEstimate: "A2",
      interval: ["A1", "A2"],
      candidateAge: 10,
      classes: sampleClasses,
    });

    expect(recs).toEqual(edgeRecs);
    expect(recs.length).toBeGreaterThanOrEqual(2);
    expect(recs[0].id).toBe("cls-od2-open");
    expect(recs[0].match_tier).toBe("best_fit");
    expect(recs[0].is_full).toBe(false);
    // Full A2 class is ranked below the open A2 class
    expect(recs.findIndex((r) => r.id === "cls-od2-full")).toBeGreaterThan(0);
    // Pre-A1 and B2 classes (>1 level away or age mismatch) are excluded
    expect(recs.some((r) => r.id === "cls-ielts")).toBe(false);
  });
});

describe("Diagnostic Security, Spend-Gate, and Public Route Invariants", () => {
  test("/diagnostic/:token is registered as a public path so StartupGuard/useAuth never force /auth redirect", () => {
    expect(isPublicPath("/diagnostic/0123456789abcdef0123456789abcdef")).toBe(true);
    expect(isPublicPath("/diagnostic")).toBe(false);
    expect(isPublicPath("/student/diagnostic")).toBe(false);
  });

  test("cefr-diagnostic enforces zero vendor spend on token_* routes, requireSpender on auth routes, and strips keys/estimates", () => {
    const fnSrc = readFileSync(resolve("supabase/functions/cefr-diagnostic/index.ts"), "utf8");
    const cfgSrc = readFileSync(resolve("supabase/config.toml"), "utf8");

    expect(cfgSrc).toContain("[functions.cefr-diagnostic]");
    expect(cfgSrc).toMatch(/\[functions\.cefr-diagnostic\]\s*verify_jwt\s*=\s*true/);

    // 1. Token section must execute before requireSpender AND must never invoke LLM or TTS synthesis
    const tokenStart = fnSrc.indexOf('if (action.startsWith("token_"))');
    const gateCall = fnSrc.indexOf("await requireSpender(req, corsHeaders, GATE)");
    expect(tokenStart).toBeGreaterThan(0);
    expect(gateCall).toBeGreaterThan(tokenStart);

    const tokenBlock = fnSrc.slice(tokenStart, gateCall);
    expect(tokenBlock).not.toContain("openaiJson(");
    expect(tokenBlock).not.toContain("runLlmJson(");
    expect(tokenBlock).not.toContain("gradeDiagnosticWriting(");
    expect(tokenBlock).not.toContain("ensureItemAudio(");
    expect(tokenBlock).not.toContain("itemsForDiagnostic(sb, [test], true)");
    expect(tokenBlock).toContain("checkRateLimit(");

    // 2. Child views never leak keys, ability estimates, or unapproved results
    const childFn = fnSrc.slice(
      fnSrc.indexOf("function childDiagnosticTest("),
      fnSrc.indexOf("function staffDiagnosticView("),
    );
    expect(childFn).toContain("result: null");
    expect(childFn).not.toMatch(/theta|sem\b|level_probs|correct_index|writing_band/);

    const itemFn = fnSrc.slice(
      fnSrc.indexOf("const childItem ="),
      fnSrc.indexOf("function writingTasksOf("),
    );
    expect(itemFn).not.toContain("correct_index");
    expect(itemFn).not.toContain("difficulty");
  });
});
