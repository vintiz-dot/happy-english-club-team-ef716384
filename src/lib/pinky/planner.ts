/**
 * Pinky command planner: runs the <5 ms local `parseQuickCommand` fast-path first,
 * and falls back (with request-key `rk` deduplication and `{ more: true }` second-pass
 * context enrichment) to `pinky-assist` (`mode: "helper"`).
 */
import { supabase } from "@/integrations/supabase/client";
import { hanoiNow } from "@/lib/voiceAward/lessonNow";
import { PINKY_CONFIG, stripWakePrefix } from "./brand";
import type { PinkyRosterStudent } from "./names";
import { recordPinkyServerMs, type PinkyLang } from "./prefs";
import { parseQuickCommand } from "./quick";
import { evaluatePinkyHitlBounds } from "./runner";
import { buildCatalogSummary, buildScreenMap } from "./screenMap";

export interface PinkyHistoryTurn {
  said: string;
  did: string;
}

export interface PinkyPlanInput {
  rawText: string;
  lang: PinkyLang;
  roster: PinkyRosterStudent[];
  classes: Array<{ id: string; ref: string; name: string; now: boolean }>;
  teams?: Array<{ label: string; refs: string[]; saved?: boolean }>;
  pickedStudentRef?: string | null;
  timer?: { seconds: number; left: number; running: boolean } | null;
  undoDescription?: string;
  hasOpenCard?: boolean;
  pathname?: string;
  history?: PinkyHistoryTurn[];
  replyTo?: { asked: string; answered: string } | null;
  conv?: boolean;
  requestKey?: string;
}

export interface PinkyPlannedTurn {
  source: "quick" | "ai";
  cleanedText: string;
  steps: any[];
  say: string;
  answer: string;
  cant: Array<{ ask: number[]; why: string }>;
  notFound: Array<{ names: string[]; ask: number[] }>;
  end?: boolean;
  none?: boolean;
  ms: number;
  model?: string;
  hitlRequired?: boolean;
  hitlReason?: string;
  guardrailBlocked?: boolean;
  traceId?: string;
}

function makeRequestKey(): string {
  return `pk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function planPinkyInstruction(
  input: PinkyPlanInput,
): Promise<PinkyPlannedTurn> {
  const t0 = performance.now();
  const cleanedText = stripWakePrefix(input.rawText, PINKY_CONFIG).trim();
  if (!cleanedText) {
    return {
      source: "quick",
      cleanedText: "",
      steps: [],
      say: "",
      answer: "",
      cant: [],
      notFound: [],
      none: true,
      ms: 0,
    };
  }

  // 1. Try <5 ms on-device quick parser unless we are in an open follow-up reply (`replyTo` / `conv`)
  if (!input.replyTo && !input.conv) {
    const quick = parseQuickCommand(cleanedText, {
      roster: input.roster,
      teams: input.teams,
      hasOpenCard: input.hasOpenCard,
      cfg: PINKY_CONFIG,
    });
    if (quick) {
      if (quick.ambiguousNote) {
        return {
          source: "quick",
          cleanedText: quick.cleanedText,
          steps: [],
          say: quick.ambiguousNote,
          answer: "",
          cant: [],
          notFound: [],
          ms: Math.round(performance.now() - t0),
        };
      }
      if (quick.steps.length > 0) {
        const hitl = evaluatePinkyHitlBounds(quick.steps, {
          roster: input.roster,
          teams: input.teams,
          pickedRef: input.pickedStudentRef,
        });
        return {
          source: "quick",
          cleanedText: quick.cleanedText,
          steps: quick.steps,
          say: "",
          answer: "",
          cant: [],
          notFound: [],
          ms: Math.round(performance.now() - t0),
          hitlRequired: hitl.hitlRequired,
          ...(hitl.hitlReason ? { hitlReason: hitl.hitlReason } : {}),
        };
      }
    }
  }

  // 2. Full AI planning & classroom Q&A via `pinky-assist` (`mode: "helper"`)
  const nowHanoi = hanoiNow();
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
  }).format(new Date());
  const hh = String(Math.floor(nowHanoi.minutes / 60)).padStart(2, "0");
  const mm = String(nowHanoi.minutes % 60).padStart(2, "0");

  const screenMap = buildScreenMap();
  const catalogTxt = screenMap ? buildCatalogSummary(input.lang) : "";
  const rk = input.requestKey || makeRequestKey();

  const baseBody: Record<string, unknown> = {
    mode: "helper",
    rk,
    lang: input.lang,
    instruction: cleanedText,
    today: nowHanoi.date,
    weekday,
    time: `${hh}:${mm}`,
    students: input.roster.map((s) => ({
      ref: s.ref,
      name: s.name,
      ...(s.nicknames.length ? { nicknames: s.nicknames } : {}),
      here: s.here !== false,
      ...(s.mark ? { mark: s.mark } : {}),
      ...(s.pts ? { pts: s.pts } : {}),
    })),
    classes: input.classes.map((c) => ({
      ref: c.ref,
      name: c.name,
      now: c.now,
    })),
    teams: input.teams ?? [],
    picked: input.pickedStudentRef || "",
    timer: input.timer ?? null,
    undo: input.undoDescription || "",
    screen: input.pathname ? { path: input.pathname } : undefined,
    map: screenMap,
    cat: catalogTxt,
    history: input.history ?? [],
    reply_to: input.replyTo ?? undefined,
    conv: input.conv === true,
    left: ["ledger"],
  };

  let { data, error } = await supabase.functions.invoke("pinky-assist", {
    body: baseBody,
  });

  // If the AI requested omitted recent ledger/homework data (`{ more: true }`), fetch recent transactions & homeworks and re-invoke
  if (!error && data?.more === true) {
    const currentClass = input.classes.find((c) => c.now);
    let ledger: any[] = [];
    let homework: Array<{ ref: string; title: string; due?: string }> = [];
    if (currentClass) {
      const [{ data: txRows }, { data: hwRows }] = await Promise.all([
        supabase
          .from("point_transactions")
          .select("id, student_id, points_earned, type, notes, created_at")
          .eq("class_id", currentClass.id)
          .order("created_at", { ascending: false })
          .limit(25),
        supabase
          .from("homeworks")
          .select("id, title, due_date")
          .eq("class_id", currentClass.id)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);
      const refByStudentId = new Map(input.roster.map((s) => [s.id, s.ref]));
      ledger = (txRows ?? []).map((tx: any, idx: number) => ({
        ref: `p${idx + 1}`,
        student: refByStudentId.get(String(tx.student_id || "")),
        points: Number(tx.points_earned || 0),
        skill: String(tx.type || ""),
        why: String(tx.notes || "").slice(0, 60),
        when: String(tx.created_at || "").slice(0, 19),
      }));
      homework = (hwRows ?? []).map((hw, idx) => ({
        ref: `h${idx + 1}`,
        title: String(hw.title || "").slice(0, 100),
        ...(hw.due_date ? { due: String(hw.due_date).slice(0, 10) } : {}),
      }));
    }
    const second = await supabase.functions.invoke("pinky-assist", {
      body: {
        ...baseBody,
        rk: `${rk}_more`,
        ledger,
        ...(homework.length ? { homework } : {}),
        left: [],
      },
    });
    data = second.data;
    error = second.error;
  }

  const ms = Math.round(performance.now() - t0);
  recordPinkyServerMs(ms);

  if (error || !data || data.error) {
    const msg =
      input.lang === "vi"
        ? `${PINKY_CONFIG.assistantName} chưa kết nối được dịch vụ trợ lý lúc này. Thầy cô thử lại nhé.`
        : `${PINKY_CONFIG.assistantName} could not reach the assistant service right now. Please try again.`;
    return {
      source: "ai",
      cleanedText,
      steps: [],
      say: msg,
      answer: "",
      cant: [],
      notFound: [],
      ms,
    };
  }

  const guardrailBlocked = data.guardrail_blocked === true;
  const steps = guardrailBlocked ? [] : Array.isArray(data.steps) ? data.steps : [];
  const localHitl = evaluatePinkyHitlBounds(steps, {
    roster: input.roster,
    teams: input.teams,
    pickedRef: input.pickedStudentRef,
  });
  const hitlRequired = data.hitl_required === true || localHitl.hitlRequired;
  const hitlReason =
    typeof data.hitl_reason === "string" && data.hitl_reason
      ? data.hitl_reason
      : localHitl.hitlReason;
  const traceId = typeof data.trace_id === "string" && data.trace_id ? data.trace_id : undefined;

  return {
    source: "ai",
    cleanedText,
    steps,
    say: typeof data.say === "string" ? data.say : "",
    answer: typeof data.answer === "string" ? data.answer : "",
    cant: Array.isArray(data.cant) ? data.cant : [],
    notFound: Array.isArray(data.notFound) ? data.notFound : [],
    end: data.end === true,
    none: data.none === true,
    ms,
    model: typeof data._m === "string" ? data._m : typeof data.via === "string" ? data.via : undefined,
    hitlRequired,
    ...(hitlReason ? { hitlReason } : {}),
    guardrailBlocked,
    ...(traceId ? { traceId } : {}),
  };
}
