/**
 * Pinky command planner: runs the <5 ms local `parseQuickCommand` fast-path first,
 * and falls back (with request-key `rk` deduplication and `{ more: true }` second-pass
 * context enrichment) to `pinky-assist` (`mode: "helper"`).
 */
import { supabase } from "@/integrations/supabase/client";
import { hanoiNow } from "@/lib/voiceAward/lessonNow";
import { PINKY_CONFIG, stripWakePrefix } from "./brand";
import {
  isNonCommandPinkyPointsSpeech,
  isNonCommandPinkyRegisterSpeech,
} from "../../../supabase/functions/_lib/pinky-prompt";
import { spellRosterNames, type PinkyRosterStudent } from "./names";
import { getPinkyPrefs, recordPinkyServerMs, type PinkyLang } from "./prefs";
import { parseQuickCommand } from "./quick";
import { evaluatePinkyHitlBounds } from "./runner";
import {
  buildCatalogSummary,
  buildScreenMap,
  needsCrossScreenCatalog,
  needsScreenDomContext,
} from "./screenMap";
import { base64ToBytes, floatToWavBase64, wavToFloat } from "@/lib/voiceAward/listener/wav";
import { resampleTo16k } from "@/lib/voiceAward/listener/resample";
import { denoise16kBuffer } from "./rnnoise";

export interface PinkyHistoryTurn {
  said: string;
  did: string;
}

export interface PinkyPlanInput {
  userId?: string | null;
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
  /** Optional 16 kHz WAV base64 for single-hop fused server transcription + planning when liveText is empty. */
  audioWavBase64?: string;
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

const RECENT_HISTORY_INTENT_RE =
  /(?<![\p{L}\p{N}])(?:recent|recently|last|history|ledger|who\s+got|who\s+earned|points?\s+today|homework|assignments?|due|vừa\s+rồi|gần\s+đây|lịch\s+sử|ai\s+được|ai\s+vừa|điểm\s+hôm\s+nay|bài\s+tập|hạn\s+nộp)(?![\p{L}\p{N}])/iu;

interface SpeculativePlanEntry {
  key: string;
  createdAt: number;
  promise: Promise<PinkyPlannedTurn>;
}

const SPECULATIVE_TTL_MS = 4_500;
let speculativeEntry: SpeculativePlanEntry | null = null;

function buildSpeculativeKey(input: PinkyPlanInput, cleanedText: string): string {
  const activeClassId = input.classes.find((c) => c.now)?.id ?? "none";
  return `${input.userId || "anon"}|${input.lang}|${activeClassId}|${input.roster.length}|${input.pickedStudentRef || ""}|${cleanedText.toLowerCase()}`;
}

export function clearSpeculativePinkyPlan(): void {
  speculativeEntry = null;
}

/**
 * Starts `planPinkyInstruction` speculatively while the silence endpoint timer is still finishing
 * so the plan is already resolved (`0 ms` remaining wait) the moment the audio clip cuts.
 */
export function prefetchPinkyPlan(input: PinkyPlanInput): void {
  if (input.audioWavBase64 || input.replyTo || input.conv) return;
  const cleanedText = stripWakePrefix(input.rawText, PINKY_CONFIG).trim();
  if (!cleanedText || cleanedText.length < 3) return;
  const key = buildSpeculativeKey(input, cleanedText);
  if (speculativeEntry && speculativeEntry.key === key && Date.now() - speculativeEntry.createdAt < SPECULATIVE_TTL_MS) {
    return;
  }
  const promise = executePlanPinkyInstruction(input);
  promise.catch(() => undefined);
  speculativeEntry = { key, createdAt: Date.now(), promise };
}

async function fetchClassHistorySnapshot(
  classId: string,
  roster: PinkyRosterStudent[],
): Promise<{ ledger: any[]; homework: Array<{ ref: string; title: string; due?: string }> }> {
  const [{ data: txRows }, { data: hwRows }] = await Promise.all([
    supabase
      .from("point_transactions")
      .select("id, student_id, points_earned, type, notes, created_at")
      .eq("class_id", classId)
      .order("created_at", { ascending: false })
      .limit(15),
    supabase
      .from("homeworks")
      .select("id, title, due_date")
      .eq("class_id", classId)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);
  const refByStudentId = new Map(roster.map((s) => [s.id, s.ref]));
  const ledger = (txRows ?? []).map((tx: any, idx: number) => ({
    ref: `p${idx + 1}`,
    student: refByStudentId.get(String(tx.student_id || "")),
    points: Number(tx.points_earned || 0),
    skill: String(tx.type || ""),
    why: String(tx.notes || "").slice(0, 60),
    when: String(tx.created_at || "").slice(0, 19),
  }));
  const homework = (hwRows ?? []).map((hw: any, idx: number) => ({
    ref: `h${idx + 1}`,
    title: String(hw.title || "").slice(0, 100),
    ...(hw.due_date ? { due: String(hw.due_date).slice(0, 10) } : {}),
  }));
  return { ledger, homework };
}

export async function planPinkyInstruction(
  input: PinkyPlanInput,
): Promise<PinkyPlannedTurn> {
  const cleanedText = stripWakePrefix(input.rawText, PINKY_CONFIG).trim();
  if (!input.audioWavBase64 && !input.replyTo && !input.conv && cleanedText) {
    const key = buildSpeculativeKey(input, cleanedText);
    if (speculativeEntry && speculativeEntry.key === key && Date.now() - speculativeEntry.createdAt < SPECULATIVE_TTL_MS) {
      const hit = speculativeEntry;
      speculativeEntry = null;
      return hit.promise;
    }
  }
  speculativeEntry = null;
  return executePlanPinkyInstruction(input);
}

async function executePlanPinkyInstruction(
  input: PinkyPlanInput,
): Promise<PinkyPlannedTurn> {
  const t0 = performance.now();
  const cleanedText = stripWakePrefix(input.rawText, PINKY_CONFIG).trim();
  const hasFusedAudio = Boolean(!cleanedText && input.audioWavBase64);
  if (!cleanedText && !hasFusedAudio) {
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

  // 1. Try <3 ms on-device quick parser unless we are in an open follow-up reply (`replyTo` / `conv`) or raw-audio fusion
  if (cleanedText && !input.replyTo && !input.conv) {
    const quick = parseQuickCommand(cleanedText, {
      roster: input.roster,
      teams: input.teams,
      pickedStudentRef: input.pickedStudentRef,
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

  // 2. Full AI planning & classroom Q&A (or single-hop fused Whisper-Turbo + plan) via `pinky-assist` (`mode: "helper"`)
  const nowHanoi = hanoiNow();
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "long",
  }).format(new Date());
  const hh = String(Math.floor(nowHanoi.minutes / 60)).padStart(2, "0");
  const mm = String(nowHanoi.minutes % 60).padStart(2, "0");

  // Only scrape DOM controls & attach 23-screen catalog when the utterance actually targets UI controls
  const includeDomMap = !hasFusedAudio && needsScreenDomContext(cleanedText);
  const screenMap = includeDomMap ? buildScreenMap() : "";
  const catalogTxt = screenMap && needsCrossScreenCatalog(cleanedText) ? buildCatalogSummary(input.lang) : "";
  const rk = input.requestKey || makeRequestKey();

  // Optional client RNNoise pass only when fused audio is sent AND user explicitly enabled noiseClean
  let audioPayload: string | undefined;
  let audioNamesHint: string | undefined;
  if (hasFusedAudio && input.audioWavBase64) {
    audioPayload = input.audioWavBase64;
    if (getPinkyPrefs().noiseClean) {
      try {
        const bytes = base64ToBytes(input.audioWavBase64);
        const parsed = wavToFloat(bytes);
        const s16 = parsed.sampleRate === 16000 ? parsed.samples : resampleTo16k(parsed.samples, parsed.sampleRate);
        const cleaned = await denoise16kBuffer(s16);
        audioPayload = floatToWavBase64(cleaned, 16000);
      } catch {
        audioPayload = input.audioWavBase64;
      }
    }
    audioNamesHint = input.roster
      .flatMap((s) => [s.name, ...(s.nicknames ?? [])])
      .filter(Boolean)
      .slice(0, 90)
      .join(", ");
  }

  // Pre-attach lightweight ledger/homework snapshot upfront when history/homework is asked so `{ more: true }` never triggers a 2nd round-trip
  const currentClass = input.classes.find((c) => c.now);
  let upfrontLedger: any[] | undefined;
  let upfrontHomework: Array<{ ref: string; title: string; due?: string }> | undefined;
  const preloadHistory = Boolean(currentClass && cleanedText && RECENT_HISTORY_INTENT_RE.test(cleanedText));
  if (preloadHistory && currentClass) {
    try {
      const snap = await fetchClassHistorySnapshot(currentClass.id, input.roster);
      upfrontLedger = snap.ledger;
      if (snap.homework.length) upfrontHomework = snap.homework;
    } catch {
      /* fall back to on-demand `{ more: true }` */
    }
  }

  const baseBody: Record<string, unknown> = {
    mode: "helper",
    rk,
    lang: input.lang,
    instruction: cleanedText,
    ...(audioPayload ? { audio: audioPayload, names: audioNamesHint } : {}),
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
    ...(screenMap ? { map: screenMap } : {}),
    ...(catalogTxt ? { cat: catalogTxt } : {}),
    ...(upfrontLedger ? { ledger: upfrontLedger } : {}),
    ...(upfrontHomework ? { homework: upfrontHomework } : {}),
    history: input.history ?? [],
    reply_to: input.replyTo ?? undefined,
    conv: input.conv === true,
    left: hasFusedAudio && !upfrontLedger ? ["ledger"] : [],
  };

  let { data, error } = await supabase.functions.invoke("pinky-assist", {
    body: baseBody,
  });

  const resolvedCleanedText =
    typeof data?.heard === "string" && data.heard.trim()
      ? spellRosterNames(stripWakePrefix(data.heard, PINKY_CONFIG), input.roster).trim()
      : cleanedText;

  // Fallback second-pass only when fused audio turned out to ask for omitted ledger/homework data
  if (!error && data?.more === true && currentClass) {
    const snap = await fetchClassHistorySnapshot(currentClass.id, input.roster);
    const second = await supabase.functions.invoke("pinky-assist", {
      body: {
        ...baseBody,
        audio: undefined,
        instruction: resolvedCleanedText,
        rk: `${rk}_more`,
        ledger: snap.ledger,
        ...(snap.homework.length ? { homework: snap.homework } : {}),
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
      cleanedText: resolvedCleanedText,
      steps: [],
      say: msg,
      answer: "",
      cant: [],
      notFound: [],
      ms,
    };
  }

  const guardrailBlocked = data.guardrail_blocked === true;
  const blockClientPoints = Boolean(
    !input.replyTo && resolvedCleanedText && isNonCommandPinkyPointsSpeech(resolvedCleanedText, input.roster, PINKY_CONFIG),
  );
  const blockClientRegister = Boolean(
    !input.replyTo && resolvedCleanedText && isNonCommandPinkyRegisterSpeech(resolvedCleanedText, PINKY_CONFIG),
  );
  const rawReturnedSteps = guardrailBlocked ? [] : Array.isArray(data.steps) ? data.steps : [];
  const steps = rawReturnedSteps.filter((st: any) => {
    const op = String(st?.do || "");
    if (op === "points" && blockClientPoints) return false;
    if (op === "register" && blockClientRegister) return false;
    return true;
  });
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
    cleanedText: resolvedCleanedText,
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
