/**
 * Pinky command planner: runs the <5 ms local `parseQuickCommand` fast-path first,
 * and falls back (with request-key `rk` deduplication and `{ more: true }` second-pass
 * context enrichment) to `pinky-assist` (`mode: "helper"`).
 */
import { supabase } from "@/integrations/supabase/client";
import { timeoutSignal } from "@/lib/classroomOutboxLive";
import { ANSWER_WAIT_MS, TOO_SLOW_SENTENCE } from "@/lib/voiceAward/flow";
import { hanoiNow } from "@/lib/voiceAward/lessonNow";
import { PINKY_CONFIG, stripWakePrefix } from "./brand";
import {
  honestPinkySay,
  isNonCommandPinkyPointsSpeech,
  isNonCommandPinkyRegisterSpeech,
} from "../../../supabase/functions/_lib/pinky-prompt";
import {
  awardNeedsYes,
  holdAwardToSentence,
  isWhoSentence,
  notDoneSentence,
  readSimpleAward,
  whoSentence,
} from "../../../supabase/functions/_lib/pinky-command-rules";
import { hasExplicitPointsOrStarsWord } from "../../../supabase/functions/_lib/pinky-prompt";
import { closeRosterName, spellRosterNames, type PinkyRosterStudent } from "./names";
import { getPinkyPrefs, recordPinkyServerMs, type PinkyLang } from "./prefs";
import { parseQuickCommand, type PinkyQuickStep } from "./quick";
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
  /** Why the teacher is asked, when it is more than the amount: a name heard nearly right. */
  confirmHint?: string;
  traceId?: string;
}

function makeRequestKey(): string {
  return `pk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

const RECENT_HISTORY_INTENT_RE =
  /(?<![\p{L}\p{N}])(?:recent|recently|last|history|ledger|who\s+got|who\s+earned|points?\s+today|homework|assignments?|due|vừa\s+rồi|gần\s+đây|lịch\s+sử|ai\s+được|ai\s+vừa|điểm\s+hôm\s+nay|bài\s+tập|hạn\s+nộp)(?![\p{L}\p{N}])/iu;

export interface SimilarNamePlan {
  steps: PinkyQuickStep[];
  confirmHint?: string;
  ask?: string;
}

/**
 * A clear points command whose child was heard nearly right ("give Roon 5 points", and the class has a
 * Rune): the same command with the child's real name. Never saved by itself, always asked.
 */
export function planSimilarName(
  text: string,
  roster: PinkyRosterStudent[],
  ctx: Omit<Parameters<typeof parseQuickCommand>[1], "roster"> = {},
  lang: PinkyLang = "en",
): SimilarNamePlan | null {
  const close = closeRosterName(text, roster);
  if (!close) return null;
  const child = close.students[0];
  const fixed = text
    .replace(/(\d|hundred)\s+starts\b/gi, "$1 stars")
    .replace(close.heard, () => child.name)
    .replace(/^\s*(?:please\s+)?([\p{L}\p{N} ]{1,24}?)\s+(points?|stars?)\s+(?:to|for)\s+(.+)$/iu, (all, n: string, unit: string, who: string) =>
      /^(?:\d+|[a-z]+(?: hundred)?)$/i.test(n) ? `give ${who} ${n} ${unit}` : all);
  if (isNonCommandPinkyPointsSpeech(fixed, roster, PINKY_CONFIG)) return null;
  const plan = parseQuickCommand(fixed, { ...ctx, roster });
  const step = plan?.steps.length === 1 ? plan.steps[0] : null;
  if (!step || step.do !== "points" || plan?.confidence !== "high") return null;
  const to = step.to as { students?: string[] } | string | undefined;
  if (typeof to !== "object" || to.students?.length !== 1 || to.students[0] !== child.ref) return null;
  // "from" always takes away; a plan that gives has misread the sentence.
  if (Number(step.points) > 0 && /\bfrom\b/i.test(text)) return null;
  const vi = lang === "vi";
  if (close.students.length > 1) {
    const names = close.students.map((s) => s.name).join(vi ? " hay " : " or ");
    return { steps: [], ask: vi ? `Tôi nghe được “${close.heard}”. Ý thầy cô là ${names}?` : `I heard “${close.heard}”. Did you mean ${names}?` };
  }
  return {
    steps: [step],
    confirmHint: vi ? `Tôi nghe được “${close.heard}”. Có phải ${child.name} không?` : `I heard “${close.heard}”. Did you mean ${child.name}?`,
  };
}

/**
 * The answer to "Who?": "100 stars", then "Ruby", is "give Ruby 100 stars". Null when the answer is
 * something else, which is then read as usual.
 */
export function planWhoReply(
  asked: string,
  answer: string,
  ctx: Parameters<typeof parseQuickCommand>[1],
): ReturnType<typeof parseQuickCommand> {
  const own = parseQuickCommand(answer, ctx);
  if (own?.steps.some((s) => s.do === "points")) return own;
  const who = answer
    .replace(/[.!?]+$/g, "")
    .replace(/^(?:(?:to|for|give|it's|it\s+is|it\s+to|cho|là)\s+)+/iu, "")
    .trim();
  const from = /^(?:from|từ)\s/iu.test(who);
  if (!who || who.split(/\s+/).length > 8) return null;
  const take = from || /(?<![\p{L}])(?:take|deduct|minus|remove|subtract|trừ|bớt)(?![\p{L}])/iu.test(asked);
  const probe = readSimpleAward(`${who.replace(/^(?:from|từ)\s+/iu, "")} 1 point`, ctx.roster);
  if (!probe) return null;
  // A stand-in name in the first command carries the amount and the reason over to the real one.
  const child = { id: "?", ref: "?", name: "Zzwho", nicknames: [] };
  const first = [`${take ? "take" : "give"} Zzwho ${asked.replace(/^.*?(?=\d|(?<![\p{L}])(?:a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)(?![\p{L}]))/iu, "")}`]
    .map((t) => parseQuickCommand(t, { ...ctx, roster: [child] }))[0];
  const target = parseQuickCommand(probe.plain, ctx);
  const a = first?.steps.length === 1 ? first.steps[0] : null;
  const b = target?.steps.length === 1 ? target.steps[0] : null;
  if (target?.ambiguousNote) return target;
  if (a?.do !== "points" || b?.do !== "points") return null;
  return { cleanedText: `${asked} ${answer}`, steps: [{ ...a, to: b.to }], confidence: "high" };
}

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
  const [{ data: txRows, error: txError }, { data: hwRows, error: hwError }] = await Promise.all([
    supabase
      .from("point_transactions")
      .select("id, student_id, points, type, notes, created_at")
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
  if (txError || hwError) throw new Error("history_unreadable");
  const refByStudentId = new Map(roster.map((s) => [s.id, s.ref]));
  const ledger = (txRows ?? []).map((tx, idx) => ({
    ref: `p${idx + 1}`,
    student: refByStudentId.get(String(tx.student_id || "")),
    points: Number(tx.points),
    skill: String(tx.type || ""),
    why: String(tx.notes || "").slice(0, 60),
    when: String(tx.created_at || "").slice(0, 19),
  }));
  const homework = (hwRows ?? []).map((hw, idx) => ({
    ref: `h${idx + 1}`,
    title: String(hw.title || "").slice(0, 100),
    ...(hw.due_date ? { due: String(hw.due_date).slice(0, 10) } : {}),
  }));
  return { ledger, homework };
}

const ASKS_TOTALS_RE =
  /(?<![\p{L}])(?:how\s+many|who|which|what|most|least|highest|lowest|top|bottom|total|mấy|bao\s+nhiêu|ai|nhiều\s+nhất|ít\s+nhất|cao\s+nhất|thấp\s+nhất|tổng)(?![\p{L}])/iu;

/** Said when points, or the lesson's history, could not be read. Never answered with a guess or a 0. */
function unreadable(cleanedText: string, lang: PinkyLang, ms: number): PinkyPlannedTurn {
  return {
    source: "ai",
    cleanedText,
    steps: [],
    say: lang === "vi" ? "Tôi chưa đọc được điểm lúc này. Thầy cô thử lại nhé." : "I could not read the points just now. Please try again.",
    answer: "",
    cant: [],
    notFound: [],
    ms,
  };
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
  const whoReply = !!input.replyTo && isWhoSentence(input.replyTo.answered);
  if (cleanedText && (!input.replyTo || whoReply) && !input.conv) {
    const quickCtx = {
      roster: input.roster,
      teams: input.teams,
      pickedStudentRef: input.pickedStudentRef,
      hasOpenCard: input.hasOpenCard,
      cfg: PINKY_CONFIG,
    };
    const quick = input.replyTo && whoReply ? planWhoReply(input.replyTo.asked, cleanedText, quickCtx) : parseQuickCommand(cleanedText, quickCtx);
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
        const unsure = awardNeedsYes(quick.cleanedText, quick.steps, input.roster);
        return {
          source: "quick",
          cleanedText: quick.cleanedText,
          steps: quick.steps,
          say: "",
          answer: "",
          cant: [],
          notFound: [],
          ms: Math.round(performance.now() - t0),
          hitlRequired: hitl.hitlRequired || unsure,
          ...(hitl.hitlReason || unsure ? { hitlReason: hitl.hitlReason ?? "not_plainly_said" } : {}),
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
      return unreadable(cleanedText, input.lang, Math.round(performance.now() - t0));
    }
  }

  if (input.roster.some((s) => !s.pts) && hasExplicitPointsOrStarsWord(cleanedText) && ASKS_TOTALS_RE.test(cleanedText)) {
    return unreadable(cleanedText, input.lang, Math.round(performance.now() - t0));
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

  // A limit on every ask (2 Jan 2027): one that never answered kept "thinking" for ever, and a very late one still acted.
  let { data, error } = await supabase.functions.invoke("pinky-assist", {
    body: baseBody,
    signal: timeoutSignal(ANSWER_WAIT_MS),
  });
  const tooSlow = () => performance.now() - t0 >= ANSWER_WAIT_MS;

  const resolvedCleanedText =
    typeof data?.heard === "string" && data.heard.trim()
      ? spellRosterNames(stripWakePrefix(data.heard, PINKY_CONFIG), input.roster).trim()
      : cleanedText;

  // Fallback second-pass only when fused audio turned out to ask for omitted ledger/homework data
  if (!error && data?.more === true && currentClass) {
    const snap = await fetchClassHistorySnapshot(currentClass.id, input.roster).catch(() => null);
    if (!snap) return unreadable(resolvedCleanedText, input.lang, Math.round(performance.now() - t0));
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
      signal: timeoutSignal(ANSWER_WAIT_MS),
    });
    data = second.data;
    error = second.error;
  }

  const ms = Math.round(performance.now() - t0);
  recordPinkyServerMs(ms);

  if (error || !data || data.error) {
    const msg = tooSlow()
      ? input.lang === "vi"
        ? `${PINKY_CONFIG.assistantName} trả lời quá chậm nên chưa làm gì cả. Thầy cô nói lại nhé.`
        : TOO_SLOW_SENTENCE
      : input.lang === "vi"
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
    !input.replyTo && resolvedCleanedText && isNonCommandPinkyRegisterSpeech(resolvedCleanedText, PINKY_CONFIG, input.roster),
  );
  const rawReturnedSteps = guardrailBlocked ? [] : Array.isArray(data.steps) ? data.steps : [];
  let heldBack: "points" | "register" | null = null;
  let askWho = false;
  const saidInAll = `${input.replyTo ? `${input.replyTo.asked} ${input.replyTo.answered} ` : ""}${resolvedCleanedText}`;
  const steps = rawReturnedSteps.flatMap((st: any) => {
    const op = String(st?.do || "");
    if ((op === "points" && blockClientPoints) || (op === "register" && blockClientRegister)) {
      heldBack ??= op as "points" | "register";
      return [];
    }
    if (op !== "points" || !resolvedCleanedText) return [st];
    // The same rules as on the server: nobody named is "Who?", and "from Ruby" takes away.
    const sure = holdAwardToSentence(st, resolvedCleanedText, input.roster, saidInAll);
    if (sure.who) askWho = true;
    return sure.step ? [sure.step] : [];
  });
  const localHitl = evaluatePinkyHitlBounds(steps, {
    roster: input.roster,
    teams: input.teams,
    pickedRef: input.pickedStudentRef,
  });
  const unsure = awardNeedsYes(saidInAll, steps, input.roster);
  const hitlRequired = data.hitl_required === true || localHitl.hitlRequired || unsure;
  const hitlReason =
    typeof data.hitl_reason === "string" && data.hitl_reason
      ? data.hitl_reason
      : localHitl.hitlReason ?? (unsure ? "not_plainly_said" : undefined);
  const traceId = typeof data.trace_id === "string" && data.trace_id ? data.trace_id : undefined;

  if (!steps.length && !guardrailBlocked && !input.replyTo && !data.answer && resolvedCleanedText) {
    const near = planSimilarName(
      resolvedCleanedText,
      input.roster,
      { teams: input.teams, pickedStudentRef: input.pickedStudentRef },
      input.lang,
    );
    if (near) {
      return {
        source: "ai",
        cleanedText: resolvedCleanedText,
        steps: near.steps,
        say: near.ask ?? "",
        answer: "",
        cant: [],
        notFound: [],
        ms,
        ...(near.steps.length ? { hitlRequired: true, hitlReason: "similar_name", confirmHint: near.confirmHint } : {}),
        ...(traceId ? { traceId } : {}),
      };
    }
  }

  const honest = (v: unknown): string =>
    typeof v === "string" ? (steps.length ? v : honestPinkySay(v, resolvedCleanedText)) : "";
  const vi = input.lang === "vi";
  let sayNow = askWho ? whoSentence(vi) : heldBack && !steps.length ? notDoneSentence(heldBack, vi) : honest(data.say);
  // A sentence about points that led to nothing is never met with silence.
  if (!sayNow && !steps.length && !data.answer && !data.end && !input.conv && hasExplicitPointsOrStarsWord(resolvedCleanedText)) {
    sayNow = notDoneSentence("points", vi);
  }

  return {
    source: "ai",
    cleanedText: resolvedCleanedText,
    steps,
    say: sayNow,
    answer: honest(data.answer),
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
