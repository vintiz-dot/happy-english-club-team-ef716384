/**
 * Gold-Standard Proctoring & Teacher Live Stage Monitor — Pure Shared Helpers.
 *
 * Used by:
 *   - Student test proctor (`useDefenseProctoring.ts`)
 *   - Teacher Live Monitor (`DefenseLiveMonitor.tsx`)
 *   - Student review panel (`CefrDefensePanel.tsx`)
 *   - Unit test suite (`scripts/defenseProctoring.test.ts`)
 *
 * Pure module: zero React, zero DOM globals required.
 */

export type ProctorEventType =
  | "tab_switch"
  | "window_blur"
  | "paste_attempt"
  | "copy_attempt"
  | "context_menu"
  | "devtools_shortcut"
  | "fullscreen_exit"
  | "session_start"
  | "heartbeat";

export type ProctorSeverity = "info" | "warning" | "high";

export type LiveConnectionState = "focused" | "away" | "idle" | "submitted";

export type IntegrityLevel = "clear" | "watch" | "needs_check";

export interface ProctorEventRecord {
  id: string;
  test_id: string;
  student_id: string;
  class_id: string | null;
  event_type: Exclude<ProctorEventType, "heartbeat">;
  severity: ProctorSeverity;
  stage_label: string | null;
  details: Record<string, unknown>;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  created_at: string;
}

export interface LiveDefenseSession {
  test_id: string;
  student_id: string;
  student_name: string;
  class_id: string | null;
  class_name: string;
  target_level: string;
  engine: "cat" | "staged";
  status: string;
  live_stage_label: string;
  live_phase: string;
  live_question_num: number;
  live_total_hint: number | null;
  live_skill: string | null;
  live_focused: boolean;
  live_last_seen_at: string | null;
  started_at: string;
  updated_at: string;
  proctor_flag_count: number;
  proctor_paste_count: number;
  proctor_away_count: number;
  unacknowledged_count: number;
  events: ProctorEventRecord[];
}

export const PROCTOR_EVENT_META: Record<
  Exclude<ProctorEventType, "heartbeat">,
  { label: string; shortLabel: string; defaultSeverity: ProctorSeverity; countsAsFlag: boolean }
> = {
  paste_attempt: {
    label: "Tried to paste text (blocked)",
    shortLabel: "Paste blocked",
    defaultSeverity: "high",
    countsAsFlag: true,
  },
  tab_switch: {
    label: "Minimized window or switched tab",
    shortLabel: "Window minimized / tab left",
    defaultSeverity: "high",
    countsAsFlag: true,
  },
  window_blur: {
    label: "Clicked outside the test window",
    shortLabel: "Left test window",
    defaultSeverity: "warning",
    countsAsFlag: true,
  },
  copy_attempt: {
    label: "Tried to copy test question text (blocked)",
    shortLabel: "Copy blocked",
    defaultSeverity: "warning",
    countsAsFlag: true,
  },
  devtools_shortcut: {
    label: "Pressed developer tools shortcut (blocked)",
    shortLabel: "DevTools shortcut",
    defaultSeverity: "high",
    countsAsFlag: true,
  },
  fullscreen_exit: {
    label: "Exited full-screen exam mode",
    shortLabel: "Left full screen",
    defaultSeverity: "warning",
    countsAsFlag: true,
  },
  context_menu: {
    label: "Opened right-click menu (blocked)",
    shortLabel: "Right-click blocked",
    defaultSeverity: "info",
    countsAsFlag: false,
  },
  session_start: {
    label: "Entered proctored test session",
    shortLabel: "Started test",
    defaultSeverity: "info",
    countsAsFlag: false,
  },
};

/** Classifies a student's live connection & focus status from their latest heartbeat. */
export function liveConnectionState(
  session: Pick<LiveDefenseSession, "status" | "live_focused" | "live_last_seen_at" | "updated_at">,
  nowMs = Date.now(),
): LiveConnectionState {
  if (session.status === "graded") return "submitted";
  const lastIso = session.live_last_seen_at || session.updated_at;
  const lastMs = lastIso ? Date.parse(lastIso) : 0;
  const ageSec = lastMs ? Math.max(0, (nowMs - lastMs) / 1000) : 999;
  if (!session.live_focused) return "away";
  if (ageSec > 90) return "idle";
  return "focused";
}

/**
 * Industry-standard tiered integrity risk summary (never auto-fails a child — gives the
 * teacher clear signal on who needs a quick check-in or closer writing review).
 */
export function integrityLevelOf(session: {
  proctor_paste_count: number;
  proctor_away_count: number;
  proctor_flag_count: number;
  live_focused?: boolean;
  status?: string;
}): { level: IntegrityLevel; label: string } {
  if (session.proctor_paste_count >= 1 || session.proctor_away_count >= 3 || session.proctor_flag_count >= 5) {
    return { level: "needs_check", label: "Needs teacher check" };
  }
  if (
    session.proctor_away_count >= 1 ||
    session.proctor_flag_count >= 1 ||
    (session.status !== "graded" && session.live_focused === false)
  ) {
    return { level: "watch", label: "Watch" };
  }
  return { level: "clear", label: "Clear" };
}

/** Formats a clear, human-readable stage label for both CAT adaptive and 3-stage tests. */
export function buildLiveStageLabel(input: {
  engine: "cat" | "staged";
  phase?: string | null;
  answered?: number;
  skill?: string | null;
  currentStage?: number;
  totalStages?: number;
  stageAnswered?: number;
  stageTotal?: number;
  writingWords?: number;
}): { label: string; phase: string; questionNum: number; skill: string | null } {
  if (input.engine === "cat") {
    const phase = input.phase || "mcq";
    if (phase === "done") {
      return { label: "Submitted for teacher review", phase: "submitted", questionNum: input.answered ?? 0, skill: null };
    }
    if (phase === "writing") {
      const words = Math.max(0, Math.round(input.writingWords ?? 0));
      return {
        label: words > 0 ? `Writing tasks (${words} words drafted)` : "Writing tasks",
        phase: "writing",
        questionNum: input.answered ?? 0,
        skill: "writing",
      };
    }
    const qNum = (input.answered ?? 0) + 1;
    const skillNice = input.skill ? input.skill[0].toUpperCase() + input.skill.slice(1) : null;
    return {
      label: skillNice ? `Adaptive Q${qNum} · ${skillNice}` : `Adaptive Q${qNum}`,
      phase: "mcq",
      questionNum: qNum,
      skill: input.skill ?? null,
    };
  }

  const st = Math.max(1, input.currentStage ?? 1);
  const totSt = Math.max(st, input.totalStages ?? 3);
  const ans = Math.max(0, input.stageAnswered ?? 0);
  const tot = Math.max(0, input.stageTotal ?? 0);
  const label = tot > 0 ? `Stage ${st} of ${totSt} (${ans}/${tot} answered)` : `Stage ${st} of ${totSt}`;
  return {
    label,
    phase: `stage_${st}`,
    questionNum: ans,
    skill: st === 3 ? "writing" : "mixed",
  };
}

/** Human-readable detail line for one proctor event in the teacher's alert timeline. */
export function formatEventDetails(ev: Pick<ProctorEventRecord, "event_type" | "details" | "stage_label">): string {
  const d = ev.details ?? {};
  const parts: string[] = [];
  if (ev.stage_label) parts.push(`at ${ev.stage_label}`);
  if (typeof d.away_seconds === "number" && d.away_seconds > 0) {
    parts.push(`away ${Math.round(d.away_seconds)}s`);
  }
  if (typeof d.pasted_chars === "number" && d.pasted_chars > 0) {
    parts.push(`${Math.round(d.pasted_chars)} chars blocked`);
  }
  if (typeof d.shortcut === "string" && d.shortcut) {
    parts.push(d.shortcut);
  }
  return parts.join(" · ");
}

/** Computes a rough 0-100 progress bar value for the Teacher Live View. */
export function liveProgressPercent(s: Pick<LiveDefenseSession, "status" | "engine" | "live_phase" | "live_question_num" | "live_total_hint">): number {
  if (s.status === "graded" || s.live_phase === "submitted") return 100;
  if (s.engine === "cat") {
    if (s.live_phase === "writing") return 88;
    // Adaptive CAT typically runs 15-30 questions before writing
    const q = Math.max(0, s.live_question_num - 1);
    return Math.min(82, Math.max(5, Math.round((q / 25) * 82)));
  }
  const stageNum = Number(s.live_phase.replace("stage_", "")) || 1;
  const base = ((stageNum - 1) / 3) * 100;
  const within = s.live_total_hint && s.live_total_hint > 0 ? (s.live_question_num / s.live_total_hint) * (100 / 3) : 10;
  return Math.min(96, Math.max(5, Math.round(base + within)));
}
