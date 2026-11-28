import { describe, expect, test } from "bun:test";
import { motionDur } from "../src/components/fx/motion";
import { ringFraction, ringStart, ringStroke } from "../src/components/fx/LivingRing";
import { journeyProgress, segmentTiming } from "../src/components/fx/JourneyPath";
import { WELCOME_BUDGET, welcomeSequence } from "../src/components/fx/Welcome";
import { countStart, looksLikeMoney, revealClip, revealInView } from "../src/components/fx/DataReveal";

// Project Aurelia, Thread 03: the pure helpers of the motion kit (docs/project-aurelia/MOTION_SYSTEM.md).

describe("motionDur mirrors the contract's table (DESIGN_CONTRACT.md s.3)", () => {
  test("seconds, in order", () => {
    expect(motionDur).toEqual({ press: 0.1, hover: 0.14, menu: 0.18, tab: 0.2, overlay: 0.28, page: 0.32, data: 0.56, celebrate: 0.9 });
  });
});

describe("LivingRing", () => {
  test("fraction is clamped and safe for a zero or missing max", () => {
    expect(ringFraction(3, 4)).toBe(0.75);
    expect(ringFraction(9, 4)).toBe(1);
    expect(ringFraction(-1, 4)).toBe(0);
    expect(ringFraction(3, 0)).toBe(0);
    expect(ringFraction(Number.NaN, 4)).toBe(0);
  });

  test("stroke scales with size, within 3..14 px", () => {
    expect(ringStroke(48)).toBe(4);
    expect(ringStroke(96)).toBe(8);
    expect(ringStroke(200)).toBe(14);
    expect(ringStroke(20)).toBe(3);
  });

  test("first mount draws from 0, a re-mount from the remembered value, the same value not at all", () => {
    const memory = new Map<string, number>();
    expect(ringStart(memory, "week", 0.5)).toBe(0);
    memory.set("week", 0.5);
    expect(ringStart(memory, "week", 0.75)).toBe(0.5);
    expect(ringStart(memory, "week", 0.5)).toBeNull();
    expect(ringStart(memory, undefined, 0.5)).toBe(0);
    expect(ringStart(memory, "other", 0)).toBeNull();
  });
});

describe("JourneyPath", () => {
  test("the line ends on the current step", () => {
    expect(journeyProgress(["done", "done", "current", "next", "later"])).toEqual({ lineEnd: 2, reach: 2 });
    expect(journeyProgress(["current", "next"])).toEqual({ lineEnd: 0, reach: 0 });
  });

  test("without a current step it ends on the last leading done step", () => {
    expect(journeyProgress(["done", "done", "done"])).toEqual({ lineEnd: 2, reach: 3 });
    expect(journeyProgress(["done", "next", "later"])).toEqual({ lineEnd: 0, reach: 1 });
    expect(journeyProgress(["next", "later"])).toEqual({ lineEnd: 0, reach: 0 });
    expect(journeyProgress([])).toEqual({ lineEnd: 0, reach: 0 });
  });

  test("new segments share the data duration, one after another", () => {
    const total = motionDur.data;
    expect(segmentTiming(0, 0, 2, total)).toEqual({ delay: 0, duration: total / 2 });
    expect(segmentTiming(1, 0, 2, total)).toEqual({ delay: total / 2, duration: total / 2 });
    // advancing one step draws only the new segment, over the whole duration
    expect(segmentTiming(2, 2, 3, total)).toEqual({ delay: 0, duration: total });
    expect(segmentTiming(1, 2, 3, total)).toEqual({ delay: 0, duration: 0 });
    // nothing new, or going back: nothing to time
    expect(segmentTiming(0, 2, 2, total)).toEqual({ delay: 0, duration: 0 });
    expect(segmentTiming(0, 3, 1, total)).toEqual({ delay: 0, duration: 0 });
  });
});

describe("Welcome", () => {
  const end = (b: { delay: number; duration: number }) => b.delay + b.duration;

  test("mark first, lines in order, everything within 600 ms", () => {
    for (let n = 1; n <= 8; n++) {
      const seq = welcomeSequence(n, true);
      expect(seq.mark).toEqual({ delay: 0, duration: 0.24 });
      for (let i = 1; i < n; i++) expect(seq.lines[i].delay).toBeGreaterThan(seq.lines[i - 1].delay);
      expect(end(seq.lines[n - 1])).toBeLessThanOrEqual(WELCOME_BUDGET + 1e-9);
    }
  });

  test("with no mark the first line starts at once", () => {
    const seq = welcomeSequence(2, false);
    expect(seq.mark).toBeNull();
    expect(seq.lines[0].delay).toBe(0);
  });

  test("no lines is an empty sequence", () => {
    expect(welcomeSequence(0, true).lines).toEqual([]);
  });
});

describe("DataReveal and CountTo", () => {
  test("clip starts from the named edge", () => {
    expect(revealClip("bottom")).toBe("inset(100% 0% 0% 0%)");
    expect(revealClip("left")).toBe("inset(0% 100% 0% 0%)");
  });

  test("in view at 30 % of the block, or a tall block filling 30 % of the viewport", () => {
    expect(revealInView(0.3, 100, 800)).toBe(true);
    expect(revealInView(0.1, 100, 800)).toBe(false);
    expect(revealInView(0.1, 300, 800)).toBe(true);
    expect(revealInView(0.1, 300, 0)).toBe(false);
  });

  test("money-looking output is recognised; the đ inside a word is not", () => {
    expect(looksLikeMoney("1.200.000 ₫")).toBe(true);
    expect(looksLikeMoney("1,200,000 VND")).toBe(true);
    expect(looksLikeMoney("1.200.000 đ")).toBe(true);
    expect(looksLikeMoney("1.200.000đ")).toBe(true);
    expect(looksLikeMoney("120 điểm")).toBe(false);
    expect(looksLikeMoney("+120 XP")).toBe(false);
    expect(looksLikeMoney("85%")).toBe(false);
  });

  test("a count starts from the remembered value, else from `from`, else not at all", () => {
    const memory = new Map<string, number>([["xp", 40]]);
    expect(countStart(memory, "xp", 60)).toBe(40);
    expect(countStart(memory, "new", 60)).toBe(60);
    expect(countStart(memory, "new", 60, 0)).toBe(0);
    expect(countStart(memory, undefined, 60, 0)).toBe(0);
  });
});
