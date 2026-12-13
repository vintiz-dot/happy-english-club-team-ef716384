import { describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  PROCTOR_EVENT_META,
  buildLiveStageLabel,
  formatEventDetails,
  integrityLevelOf,
  liveConnectionState,
  liveProgressPercent,
} from "../src/lib/levelDefense/proctoring";

const REPO = resolve(import.meta.dir, "..");

describe("Defend My Level Proctoring & Teacher Live Monitor", () => {
  it("formats live stage labels cleanly for both adaptive CAT and 3-stage tests", () => {
    const catMcq = buildLiveStageLabel({ engine: "cat", phase: "mcq", answered: 11, skill: "reading" });
    expect(catMcq.label).toBe("Adaptive Q12 · Reading");
    expect(catMcq.phase).toBe("mcq");
    expect(catMcq.questionNum).toBe(12);

    const catWriting = buildLiveStageLabel({ engine: "cat", phase: "writing", answered: 24, writingWords: 48 });
    expect(catWriting.label).toBe("Writing tasks (48 words drafted)");
    expect(catWriting.phase).toBe("writing");

    const staged = buildLiveStageLabel({ engine: "staged", currentStage: 2, totalStages: 3, stageAnswered: 5, stageTotal: 8 });
    expect(staged.label).toBe("Stage 2 of 3 (5/8 answered)");
    expect(staged.phase).toBe("stage_2");
  });

  it("classifies live connection states (focused, away, idle, submitted) accurately", () => {
    const now = Date.parse("2026-12-13T10:00:00Z");
    expect(
      liveConnectionState({ status: "in_progress", live_focused: true, live_last_seen_at: "2026-12-13T09:59:40Z", updated_at: "2026-12-13T09:59:40Z" }, now),
    ).toBe("focused");

    expect(
      liveConnectionState({ status: "in_progress", live_focused: false, live_last_seen_at: "2026-12-13T09:59:55Z", updated_at: "2026-12-13T09:59:55Z" }, now),
    ).toBe("away");

    expect(
      liveConnectionState({ status: "in_progress", live_focused: true, live_last_seen_at: "2026-12-13T09:57:00Z", updated_at: "2026-12-13T09:57:00Z" }, now),
    ).toBe("idle");

    expect(
      liveConnectionState({ status: "graded", live_focused: false, live_last_seen_at: "2026-12-13T09:50:00Z", updated_at: "2026-12-13T09:50:00Z" }, now),
    ).toBe("submitted");
  });

  it("assigns tiered integrity levels (Clear, Watch, Needs teacher check) without auto-failing students", () => {
    expect(integrityLevelOf({ proctor_paste_count: 0, proctor_away_count: 0, proctor_flag_count: 0, live_focused: true }).level).toBe("clear");
    expect(integrityLevelOf({ proctor_paste_count: 0, proctor_away_count: 1, proctor_flag_count: 1, live_focused: true }).level).toBe("watch");
    expect(integrityLevelOf({ proctor_paste_count: 1, proctor_away_count: 0, proctor_flag_count: 1, live_focused: true }).level).toBe("needs_check");
    expect(integrityLevelOf({ proctor_paste_count: 0, proctor_away_count: 3, proctor_flag_count: 3, live_focused: true }).level).toBe("needs_check");
  });

  it("formats timestamped event details and computes progress cleanly", () => {
    const line = formatEventDetails({
      event_type: "paste_attempt",
      stage_label: "Writing tasks (12 words drafted)",
      details: { pasted_chars: 140 },
    });
    expect(line).toContain("Writing tasks (12 words drafted)");
    expect(line).toContain("140 chars blocked");

    expect(PROCTOR_EVENT_META.paste_attempt.countsAsFlag).toBe(true);
    expect(PROCTOR_EVENT_META.tab_switch.countsAsFlag).toBe(true);
    expect(PROCTOR_EVENT_META.session_start.countsAsFlag).toBe(false);

    expect(liveProgressPercent({ status: "graded", engine: "cat", live_phase: "submitted", live_question_num: 20, live_total_hint: 25 })).toBe(100);
    expect(liveProgressPercent({ status: "in_progress", engine: "cat", live_phase: "writing", live_question_num: 20, live_total_hint: 25 })).toBe(88);
    expect(liveProgressPercent({ status: "in_progress", engine: "cat", live_phase: "mcq", live_question_num: 13, live_total_hint: 25 })).toBeGreaterThan(30);
  });

  it("wires proctoring hooks in StudentDefendLevel and Live Monitor in LevelDefenseTab with zero emoji", () => {
    const hookSrc = readFileSync(resolve(REPO, "src/hooks/useDefenseProctoring.ts"), "utf8");
    expect(hookSrc).toContain("visibilitychange");
    expect(hookSrc).toContain("pagehide");
    expect(hookSrc).toContain("pageshow");
    expect(hookSrc).toContain("freeze");
    expect(hookSrc).toContain("keepalive: true");
    expect(hookSrc).toContain("client_event_id");
    expect(hookSrc).toContain('"paste"');
    expect(hookSrc).toContain("insertFromPaste");
    expect(hookSrc).toContain("proctor_event");

    const fnSrc = readFileSync(resolve(REPO, "supabase/functions/cefr-defense/index.ts"), "utf8");
    expect(fnSrc).toContain("client_event_id");
    expect(fnSrc).toContain("alreadyLogged");

    const studentSrc = readFileSync(resolve(REPO, "src/pages/StudentDefendLevel.tsx"), "utf8");
    expect(studentSrc).toContain("useDefenseProctoring");
    expect(studentSrc).toContain("data-defense-proctor-banner");

    const monitorSrc = readFileSync(resolve(REPO, "src/components/cefr/DefenseLiveMonitor.tsx"), "utf8");
    expect(monitorSrc).toContain("live_monitor");
    expect(monitorSrc).toContain("ack_proctor_events");
    expect(monitorSrc).toContain("cefr_defense_proctor_events");
    expect(/\p{Extended_Pictographic}/u.test(monitorSrc)).toBe(false);
  });
});
