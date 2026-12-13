import { describe, expect, test } from "bun:test";
import {
  PACING,
  SIMULTANEOUS_LIST,
  SIMULTANEOUS_MODES,
  beatLastWeekGoal,
  historyPacing,
  isCooperativeFinalRound,
  optionPhotoUrl,
  optionsReadAloudScript,
  pacingSummary,
} from "../src/lib/arcade/phase2";
import { itemsOf, type PlayRecord } from "../src/lib/arcade/record";

describe("Phase 2 Arcade upgrades (items 2.7–2.10)", () => {
  test("2.7 Simultaneous all-crews modes cover signal, mini-board, and act-it-out", () => {
    expect(SIMULTANEOUS_LIST.map((m) => m.id)).toEqual(["off", "signal", "board", "act"]);
    expect(SIMULTANEOUS_MODES.signal.cue).toContain("signal");
    expect(SIMULTANEOUS_MODES.board.cue).toContain("mini-board");
    expect(SIMULTANEOUS_MODES.act.cue).toContain("act");
  });

  test("2.8 Beat-last-week goal computes a +5% cooperative class target and activates final co-op round", () => {
    const empty = beatLastWeekGoal([], 12);
    expect(empty.baselineRate).toBeNull();
    expect(empty.targetRate).toBe(0.75);
    expect(empty.targetRight).toBe(9);

    const now = new Date("2026-12-13T10:00:00Z");
    const history: PlayRecord[] = [
      {
        playedAt: "2026-12-08T10:00:00Z",
        setId: "s1",
        items: Array.from({ length: 10 }, (_, i) => ({ s: "s1", q: `q${i}`, ok: i < 7, t: 1 })),
      },
    ];
    const goal = beatLastWeekGoal(history, 12, now);
    expect(goal.baselineRate).toBeCloseTo(0.7, 2);
    expect(goal.targetRate).toBeCloseTo(0.75, 2);
    expect(goal.targetRight).toBe(9);
    expect(goal.headline).toContain("Beat last week (70%)");

    // Cooperative final round triggers on the last 2 questions of a 6+ question game
    expect(isCooperativeFinalRound(9, 12)).toBe(false);
    expect(isCooperativeFinalRound(10, 12)).toBe(true);
    expect(isCooperativeFinalRound(11, 12)).toBe(true);
    expect(isCooperativeFinalRound(3, 4)).toBe(false);
  });

  test("2.9 Picture options read-aloud script and verified real photo lookup for ages 4–6", () => {
    const script = optionsReadAloudScript(["It's a bird.", "It's a cow.", "It's a bee."]);
    expect(script).toBe("A, It's a bird. B, It's a cow. C, It's a bee.");

    expect(optionPhotoUrl("It's a bird.")).toBe("/deck-photos/bird.jpg");
    expect(optionPhotoUrl("a bee")).toBe("/deck-photos/bee.jpg");
    expect(optionPhotoUrl("the carrots")).toBe("/deck-photos/carrots.jpg");
    expect(optionPhotoUrl("totally nonexistent phrase xyz")).toBeNull();
  });

  test("2.10 Seconds-per-question pacing telemetry targets 15 min at 15–20 questions (45–60s/Q)", () => {
    expect(PACING.sessionMinutes).toBe(15);
    expect(PACING.minQuestions).toBe(15);
    expect(PACING.maxQuestions).toBe(20);

    const onPace = pacingSummary([{ sec: 48 }, { sec: 52 }, { sec: 50 }]);
    expect(onPace?.status).toBe("on_pace");
    expect(onPace?.avgSec).toBe(50);
    expect(onPace?.estimatedIn15Min).toBe(18);

    const slow = pacingSummary([{ sec: 75 }, { sec: 80 }, { sec: 70 }]);
    expect(slow?.status).toBe("slow");
    expect(slow?.estimatedIn15Min).toBe(12);

    const fast = pacingSummary([{ sec: 20 }, { sec: 25 }, { sec: 24 }]);
    expect(fast?.status).toBe("fast");

    // itemsOf preserves sec & sim cleanly
    const parsed = itemsOf({
      items: [
        { s: "s1", q: "q1", ok: true, t: 1, sec: 47.5, sim: 1 },
        { s: "s1", q: "q2", ok: false, t: 2, sec: 55 },
        { s: "s1", q: "q3", ok: true, t: 1, sec: 50 },
      ],
    });
    expect(parsed[0].sec).toBe(47.5);
    expect(parsed[0].sim).toBe(1);

    const hist = historyPacing([{ playedAt: "2026-12-12T10:00:00Z", setId: "s1", items: parsed }]);
    expect(hist?.status).toBe("on_pace");
    expect(hist?.sample).toBe(3);
  });
});
