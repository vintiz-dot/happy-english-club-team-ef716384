/**
 * cefr-diagnostic Edge Function
 * =============================
 * Adaptive Diagnostic & Placement Test for New Students, built on top of
 * Defend My Level's teacher-reviewed Rasch (IRT) question bank (`defense_items`).
 *
 * Two entry paths:
 *   1. Shareable 1-time link (`/diagnostic/:token`, `token_*` actions):
 *      for prospective or walk-in children before they have an HEC student login.
 *      Pure Rasch arithmetic + pre-generated audio signing ONLY — ZERO paid
 *      vendor calls are ever reachable from unauthenticated `token_*` requests
 *      (audit F-02 invariant). Writing submitted via a link is saved with
 *      `status = 'submitted'` and banded when signed-in staff view/grade it.
 *   2. Signed-in student portal (`/student/diagnostic`, `student_*` actions)
 *      and staff management (`staff_*` actions):
 *      gated up front by `requireSpender` (`_lib/ai-gate.ts`), with a stricter
 *      per-account spend cap on LLM writing grading.
 *
 * Privacy & S1 invariants:
 *   - Test-takers NEVER receive answer keys, ability estimates (`theta`, `sem`,
 *     `level_probs`), right/wrong counts, writing bands, or AI commentary.
 *   - Any CEFR level produced by a diagnostic test is stored as a staff-only
 *     draft (`source = 'diagnostic_test'`) in `cefr_assessment_drafts` and
 *     reaches `cefr_assessments` (the growth chart, student, and family) ONLY
 *     when approved by staff via `approve_cefr_draft`.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { safeParseJson } from "../_lib/text.ts";
import { callerHoldsClass, callerHoldsStudent } from "../_lib/auth.ts";
import { requireSpender, SIGNED_IN_ROLES, type SpendGate } from "../_lib/ai-gate.ts";
import { checkRateLimit, getClientIP, rateLimitResponse } from "../_lib/rate-limit.ts";
import { capByWriting, CAT_LEVELS, writingBandOf, type CatLevel } from "../_lib/cat-engine.ts";
import {
  advance,
  childProgress,
  diagnosticBankReady,
  diagnosticStartLevel,
  receptiveResult,
  recordAnswer,
  StaleAnswer,
  startDiagnosticState,
  type CatState,
} from "../_lib/cat-test.ts";
import { liveByLevel, loadBank, pickWritingTasks, recalibrate, seenBy } from "../_lib/defense-bank.ts";
import {
  ensureItemAudio,
  scriptAudioHash,
  signDefenseAudioUrls,
  ttsEnvFromDeno,
} from "../_lib/defense-audio.ts";
import {
  normalizeToBaseCefr,
  recommendClassesForDiagnostic,
  type PlacementClassCandidate,
} from "../_lib/diagnostic-placement.ts";
import {
  getProviderApiKey,
  providerSecretName,
  recordLlmUsage,
  resolveTaskConfig,
  runLlmJson,
} from "../_lib/llm-router.ts";
import { pushFirebaseLive } from "../_lib/firebase-rtdb.ts";

const GATE: SpendGate = {
  name: "cefr-diagnostic",
  roles: SIGNED_IN_ROLES,
  limit: 400,
  windowMs: 10 * 60_000,
};
const SPEND = { limit: 20, windowMs: 10 * 60_000 };
const TOKEN_RL = { limit: 180, windowMs: 10 * 60_000 };
const TOKEN_RE = /^[0-9a-f]{32}$/;
const INVITE_TTL_MS = 14 * 86_400_000;
const OPENAI_TIMEOUT_MS = 90_000;

const CHILD_SUBMITTED = "Submitted - a teacher at Happy English Club will review your test.";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const LEVELS = CAT_LEVELS;
type Level = (typeof LEVELS)[number];
const APPROVABLE_LEVELS = [
  "Pre-A1", "A1", "A1+", "A2", "A2+", "B1", "B1+", "B2", "B2+", "C1", "C2",
] as const;

const levelIdx = (l: string) => LEVELS.indexOf((normalizeToBaseCefr(l) ?? l) as Level);

const CEFR_DESCRIPTORS = `
CEFR REFERENCE (Council of Europe global scale, compressed):
- Pre-A1: isolated words, memorised classroom phrases, names/numbers.
- A1: very basic everyday phrases; present simple; personal information; can interact if the other person talks slowly.
- A2: sentences on routine matters (family, shopping, school); simple past & going-to future; basic connectors (and/but/because); short simple descriptions.
- B1: connected discourse on familiar topics; opinions with brief reasons; narratives; most situations while travelling; comparatives, conditionals 1, present perfect.
- B2: clear detailed text on a wide range of subjects; argues pros and cons; interacts fluently; passive voice, conditionals 2-3, reported speech, hedging.
- C1: flexible, effective language for social and academic purposes; implicit meaning; well-structured complex text; wide idiomatic range.
`.trim();

const BUILT_IN_WRITING: Record<CatLevel, Array<{ prompt: string; words: number }>> = {
  "Pre-A1": [
    { prompt: "Look around you. Write the names of five things you can see.", words: 10 },
    { prompt: "Write about you: your name, your age and your favourite colour.", words: 15 },
  ],
  A1: [
    { prompt: "Write 3 or 4 sentences about your family.", words: 30 },
    { prompt: "Write 3 or 4 sentences about what you do after school.", words: 30 },
  ],
  A2: [
    { prompt: "Write a short message to a friend about what you did last weekend (40-50 words).", words: 50 },
    { prompt: "Describe your favourite place in your town and say why you like it (40-50 words).", words: 50 },
  ],
  B1: [
    { prompt: "Write a short story that begins: \"When I opened the door, I couldn't believe my eyes.\" (80-100 words)", words: 100 },
    { prompt: "Should children have homework every day? Give your opinion and your reasons (80-100 words).", words: 100 },
  ],
  B2: [
    { prompt: "Some people say technology makes children less creative. Do you agree? Give arguments for and against (about 150 words).", words: 150 },
    { prompt: "Write a review of a book, film or game you enjoyed, for the school website (about 150 words).", words: 150 },
  ],
  C1: [
    { prompt: "\"Schools should teach life skills, not only academic subjects.\" Discuss (about 200 words).", words: 200 },
    { prompt: "Write a proposal to your head teacher suggesting one change that would improve student life (about 200 words).", words: 200 },
  ],
};

function randomTokenHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function ageFromDob(dob: string | null | undefined): number | null {
  if (!dob) return null;
  const ms = Date.now() - new Date(dob).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  const yrs = Math.floor(ms / 31_557_600_000);
  return yrs >= 3 && yrs <= 25 ? yrs : null;
}

async function openaiJson(body: Record<string, unknown>, label: string): Promise<any> {
  const cfg = await resolveTaskConfig("cefr-defense", {
    provider: "openai",
    modelId: String(body.model || "gpt-4o"),
    mode: "balanced",
  });
  if (cfg.hasOverride && (cfg.provider !== "openai" || cfg.modelId !== String(body.model || "gpt-4o"))) {
    const msgs: any[] = Array.isArray(body.messages) ? body.messages : [];
    const sys = msgs.filter((m) => m.role === "system").map((m) => String(m.content ?? "")).join("\n\n");
    const turns = msgs
      .filter((m) => m.role !== "system")
      .map((m) => ({ role: (m.role === "assistant" ? "assistant" : "user") as "user" | "assistant", content: m.content }));
    const routed = await runLlmJson<any>({
      task: "cefr-defense",
      defaults: { provider: "openai", modelId: String(body.model || "gpt-4o"), mode: "balanced" },
      system: sys,
      messages: turns.length ? turns : [{ role: "user", content: "Proceed." }],
      maxTokens: Number(body.max_tokens) > 0 ? Number(body.max_tokens) : 2200,
      temperature: typeof body.temperature === "number" ? body.temperature : 0.2,
      timeoutMs: OPENAI_TIMEOUT_MS,
    });
    return routed.data;
  }

  const key = Deno.env.get("OPENAI_API_KEY") || getProviderApiKey(cfg.provider) || "";
  if (!key) throw new Error(`${providerSecretName(cfg.provider)} is not configured`);

  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), OPENAI_TIMEOUT_MS);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!res.ok) throw new Error(`OpenAI ${label} error (${res.status}): ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    recordLlmUsage({
      taskKey: "cefr-defense",
      provider: "openai",
      modelId: String(data.model ?? body.model ?? "gpt-4o"),
      mode: cfg.mode,
      inputTokens: Number(data.usage?.prompt_tokens ?? 0),
      outputTokens: Number(data.usage?.completion_tokens ?? 0),
      latencyMs: Date.now() - t0,
      status: "ok",
    });
    return safeParseJson(data.choices?.[0]?.message?.content || "{}");
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw new Error(`OpenAI ${label} timed out`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Load active question / writing task rows. Only synthesizes missing TTS audio when `allowTtsSpend` is true! */
async function itemsForDiagnostic(sb: any, tests: any[], allowTtsSpend: boolean): Promise<Map<string, any>> {
  const activeMcqIds = new Set<string>();
  const ids = new Set<string>();
  for (const t of tests || []) {
    const st: CatState | null = t?.cat_state ?? null;
    if (!st || t.status === "graded" || t.status === "submitted" || t.status === "cancelled") continue;
    if (st.next?.item_id) {
      ids.add(st.next.item_id);
      activeMcqIds.add(st.next.item_id);
    }
    for (const w of st.writing_item_ids || []) ids.add(w);
  }
  if (!ids.size) return new Map();
  const { data, error } = await sb.from("defense_items").select("*").in("id", [...ids]);
  if (error) console.error("cefr-diagnostic: items not read:", error.message);
  const rows = (data || []) as any[];
  if (allowTtsSpend) {
    const ttsEnv = ttsEnvFromDeno();
    for (const it of rows) {
      if (!activeMcqIds.has(it.id) || it.skill !== "listening" || !it.audio_script) continue;
      try {
        const expected = await scriptAudioHash(it.audio_script);
        if (!it.audio_path || it.audio_hash !== expected) {
          const res = await ensureItemAudio(sb, it, ttsEnv);
          if (res.audio_path) {
            it.audio_path = res.audio_path;
            it.audio_hash = res.audio_hash;
          }
        }
      } catch (e) {
        console.warn("cefr-diagnostic: listening audio not generated:", e instanceof Error ? e.message : e);
      }
    }
  }
  const signed = await signDefenseAudioUrls(sb, rows.filter((r) => r.skill === "listening"), 1800);
  for (const it of rows) {
    if (it.audio_path && signed[it.audio_path]) it.audio_url = signed[it.audio_path];
  }
  return new Map(rows.map((r: any) => [r.id, r]));
}

/** A question as the child sees it: no key, no level, no difficulty. */
const childItem = (it: any) => ({
  id: it.id,
  type: "mcq",
  skill: it.skill,
  passage: it.passage ?? null,
  audio_script: it.skill === "listening" ? it.audio_script : null,
  audio_url: it.skill === "listening" ? (it.audio_url ?? null) : null,
  prompt: it.prompt,
  options: it.options,
});

function writingTasksOf(st: CatState, items: Map<string, any>) {
  const fromBank = (st.writing_item_ids || [])
    .map((id) => items.get(id))
    .filter(Boolean)
    .map((w: any) => ({ id: w.id, type: "writing", prompt: w.prompt, expected_words: w.expected_words ?? null }));
  const generated = (st.generated_writing || []).map((w) => ({
    id: w.id,
    type: "writing",
    prompt: w.prompt,
    expected_words: w.expected_words,
  }));
  return [...fromBank, ...generated];
}

function countDiagnosticWords(writingResponses: any): number {
  const list = Array.isArray(writingResponses) ? writingResponses : [];
  return list.reduce(
    (n: number, w: any) => n + String(w?.text || "").trim().split(/\s+/).filter(Boolean).length,
    0,
  );
}

/**
 * A child's view of a diagnostic test: question to answer and count answered ONLY.
 * Never answer keys, ability (`theta`, `sem`, `level_probs`), right/wrong, or unapproved estimates.
 */
function childDiagnosticTest(
  row: any,
  items: Map<string, any>,
  approvedPoint: { level: string; assessed_at: string } | null = null,
) {
  const st: CatState | null = row.cat_state ?? null;
  const done = row.status === "submitted" || row.status === "graded";
  const prog = st ? childProgress(st) : { answered: 0, phase: "mcq" as const };
  const next = !done && row.status === "in_progress" && st?.phase === "mcq" && st.next
    ? items.get(st.next.item_id)
    : null;
  return {
    id: row.id,
    candidate_name: row.candidate_name,
    welcome_note: row.welcome_note ?? null,
    include_writing: row.include_writing !== false,
    status: done ? "submitted" : row.status,
    engine: "cat" as const,
    answered: prog.answered,
    phase: done ? ("done" as const) : prog.phase,
    active_item: next ? childItem(next) : null,
    writing_tasks: !done && row.status === "in_progress" && st?.phase === "writing" ? writingTasksOf(st, items) : [],
    result: null,
    submitted: done,
    approved_level: approvedPoint,
    created_at: row.created_at,
    summary: done
      ? {
          engine: "cat" as const,
          answered: prog.answered,
          words_written: countDiagnosticWords(row.writing_responses),
          submitted_at: row.completed_at ?? row.updated_at ?? null,
        }
      : null,
  };
}

function staffDiagnosticView(
  row: any,
  extra?: {
    student?: { id: string; full_name: string | null; date_of_birth: string | null; classes: Array<{ id: string; name: string }> } | null;
    draft_status?: string | null;
    recommended_classes?: any[];
  },
) {
  const st: CatState | null = row.cat_state ?? null;
  const done = row.status === "submitted" || row.status === "graded";
  const tokenActive =
    !!row.invite_token &&
    row.access_mode !== "portal" &&
    !row.token_revoked_at &&
    row.status !== "cancelled" &&
    (!row.token_expires_at || new Date(row.token_expires_at).getTime() > Date.now());

  return {
    id: row.id,
    student_id: row.student_id ?? null,
    class_id: row.class_id ?? null,
    website_signup_id: row.website_signup_id ?? null,
    candidate_name: row.candidate_name,
    candidate_age: row.candidate_age ?? null,
    school_grade: row.school_grade ?? null,
    parent_contact: row.parent_contact ?? null,
    staff_note: row.staff_note ?? null,
    welcome_note: row.welcome_note ?? null,
    access_mode: row.access_mode,
    invite_token: row.invite_token ?? null,
    token_active: tokenActive,
    token_expires_at: row.token_expires_at ?? null,
    token_revoked_at: row.token_revoked_at ?? null,
    include_writing: row.include_writing !== false,
    start_level: row.start_level,
    status: row.status,
    answered: st?.asked?.length ?? 0,
    phase: done ? "done" : st?.phase ?? "mcq",
    running: st && row.status === "in_progress"
      ? { theta: st.theta, sem: st.sem, level_probs: st.level_probs }
      : null,
    writing_responses: Array.isArray(row.writing_responses) ? row.writing_responses : [],
    result: row.result ?? null,
    draft_id: row.draft_id ?? null,
    draft_status: extra?.draft_status ?? null,
    recommended_class_id: row.recommended_class_id ?? null,
    approved_level: row.approved_level ?? null,
    approved_at: row.approved_at ?? null,
    live_stage_label: row.live_stage_label ?? null,
    live_phase: row.live_phase ?? null,
    live_question_num: row.live_question_num ?? null,
    live_skill: row.live_skill ?? null,
    live_focused: row.live_focused ?? true,
    live_last_seen_at: row.live_last_seen_at ?? null,
    proctor_flag_count: Number(row.proctor_flag_count ?? 0),
    proctor_paste_count: Number(row.proctor_paste_count ?? 0),
    proctor_away_count: Number(row.proctor_away_count ?? 0),
    proctor_events: Array.isArray(row.proctor_events) ? row.proctor_events : [],
    started_at: row.started_at ?? null,
    completed_at: row.completed_at ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    student: extra?.student ?? null,
    recommended_classes: extra?.recommended_classes ?? [],
  };
}

async function withWritingTasks(sb: any, st: CatState): Promise<CatState> {
  if (st.writing_item_ids.length || st.generated_writing?.length) return st;
  const level = receptiveResult(st).receptive_level;
  const picked = await pickWritingTasks(sb, level);
  if (picked.length) return { ...st, writing_item_ids: picked.map((p) => p.id) };
  return {
    ...st,
    generated_writing: BUILT_IN_WRITING[level].map((w, i) => ({
      id: `builtin-${level}-${i + 1}`,
      prompt: w.prompt,
      expected_words: w.words,
    })),
  };
}

async function buildMeasuredDiagnosticResult(sb: any, state: CatState, opts: { writingIncluded: boolean; writingPending: boolean }) {
  const receptive = receptiveResult(state);
  const scoredIds = state.asked.filter((a) => a.scored).map((a) => a.item_id);
  const { data: measuredRows } = scoredIds.length
    ? await sb.from("defense_items").select("id, calibration_n").in("id", scoredIds)
    : { data: [] as any[] };
  const measured = (measuredRows || []).filter((r: any) => Number(r.calibration_n) >= 30).length;
  return {
    engine: "cat",
    mode: "diagnostic",
    ...receptive,
    writing_included: opts.writingIncluded,
    writing_pending: opts.writingPending,
    writing_band: null,
    writing_capped: false,
    writing_assessment: [],
    level_estimate: receptive.receptive_level,
    defended: true,
    skill_notes: null,
    rationale: opts.writingIncluded
      ? ""
      : `Receptive adaptive diagnostic (${receptive.items_scored} scored questions across grammar, vocabulary, reading and listening): measured ${receptive.receptive_level} (95% band ${receptive.interval[0]}–${receptive.interval[1]}).`,
    next_steps: [],
    measured_items: measured,
    provisional: measured < scoredIds.length / 2,
  };
}

async function gradeDiagnosticWriting(
  sb: any,
  state: CatState,
  writing: Array<{ task_id: string; prompt: string; text: string }>,
  candidateAge: number | null,
) {
  const receptive = receptiveResult(state);
  const graded = await openaiJson(
    {
      model: "gpt-4o",
      temperature: 0.2,
      max_tokens: 2000,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You band a new English learner's short placement writing on a CEFR rubric. The receptive level was " +
            "already measured by an adaptive Rasch test and is given to you as a fact.\n\n" +
            CEFR_DESCRIPTORS +
            "\n\nFor EACH task, band four criteria, each as one of " +
            JSON.stringify(LEVELS) +
            ":\n" +
            "- range: the vocabulary and structures used;\n" +
            "- accuracy: grammar and spelling control;\n" +
            "- organisation: how the ideas are linked;\n" +
            "- task: whether it does what was asked, at the length asked.\n" +
            "Band what is on the page, not what the student might know. Quote the student's words in each comment. " +
            "An answer that is off-task or far too short is low on task, and short answers cannot show B1+ range.\n\n" +
            'Return JSON: {"tasks": [{"task_id": string, "criteria": {"range": {"band": string, "comment": string}, ' +
            '"accuracy": {"band": string, "comment": string}, "organisation": {"band": string, "comment": string}, ' +
            '"task": {"band": string, "comment": string}}}], ' +
            '"skill_notes": {"grammar": string, "vocabulary": string, "reading": string, "listening": string, "writing": string}, ' +
            '"rationale": string (4-6 sentences for placement staff: strengths, gaps, and recommended starting level using the facts given), ' +
            '"next_steps": [string] (2-3 concrete teaching focus points for their first weeks)}',
        },
        {
          role: "user",
          content:
            `New student placement diagnostic${candidateAge ? ` (age ${candidateAge})` : ""}\n` +
            `Adaptive receptive test (fact): ${receptive.items_scored} scored questions, measured level ${receptive.receptive_level} ` +
            `(95% interval ${receptive.interval[0]}–${receptive.interval[1]}). ` +
            `Per skill: ${Object.entries(receptive.by_skill)
              .map(([k, v]) => `${k} ${v.correct}/${v.answered}${v.level ? ` (about ${v.level})` : ""}`)
              .join(", ")}.\n\n` +
            writing.map((w) => `TASK ${w.task_id}: ${w.prompt}\nSTUDENT WROTE: ${w.text}`).join("\n---\n"),
        },
      ],
    },
    "diagnostic writing grading",
  );

  const criteria = ["range", "accuracy", "organisation", "task"] as const;
  const assessment = writing.map((w) => {
    const t = (Array.isArray(graded.tasks) ? graded.tasks : []).find((x: any) => String(x?.task_id) === w.task_id) ?? {};
    const c = Object.fromEntries(
      criteria.map((k) => {
        const band = String(t?.criteria?.[k]?.band ?? "");
        return [
          k,
          {
            band: LEVELS.includes(band as Level) ? band : null,
            comment: String(t?.criteria?.[k]?.comment ?? "").slice(0, 400),
          },
        ];
      }),
    );
    return {
      task_id: w.task_id,
      prompt: w.prompt,
      band: writingBandOf(criteria.map((k) => (c as any)[k].band).filter(Boolean)),
      criteria: c,
    };
  });
  const writingBand = writingBandOf(
    assessment.flatMap((a) => criteria.map((k) => (a.criteria as any)[k].band).filter(Boolean)),
  );
  const capped = capByWriting(receptive.receptive_level, writingBand);
  const scoredIds = state.asked.filter((a) => a.scored).map((a) => a.item_id);
  const { data: measuredRows } = scoredIds.length
    ? await sb.from("defense_items").select("id, calibration_n").in("id", scoredIds)
    : { data: [] as any[] };
  const measured = (measuredRows || []).filter((r: any) => Number(r.calibration_n) >= 30).length;

  return {
    engine: "cat",
    mode: "diagnostic",
    ...receptive,
    writing_included: true,
    writing_pending: false,
    writing_band: writingBand,
    writing_capped: capped.capped,
    writing_assessment: assessment,
    level_estimate: capped.level,
    defended: true,
    skill_notes: graded.skill_notes ?? null,
    rationale: String(graded.rationale ?? ""),
    next_steps: Array.isArray(graded.next_steps) ? graded.next_steps.slice(0, 3).map(String) : [],
    measured_items: measured,
    provisional: measured < scoredIds.length / 2,
  };
}

function normalizeCandidateName(name: string | null | undefined): string {
  return String(name ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

function isoDateOf(val: unknown): string | null {
  if (val instanceof Date && !Number.isNaN(val.getTime())) return val.toISOString().slice(0, 10);
  if (typeof val === "string" && /^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
  return null;
}

async function ensureDiagnosticDraft(
  sb: any,
  row: {
    id: string;
    student_id: string | null;
    class_id: string | null;
    draft_id: string | null;
    result: any;
  },
  requestedBy: string | null,
  opts?: { replaceExistingDraft?: boolean; preferredLevel?: string | null },
): Promise<string | null> {
  if (!row.student_id) return null;
  if (row.result?.writing_pending === true) return null;
  const rawEstimate = opts?.preferredLevel || row.result?.level_estimate || row.result?.receptive_level;
  if (!rawEstimate) return null;
  const level = String(normalizeToBaseCefr(String(rawEstimate)) ?? rawEstimate);
  if (!LEVELS.includes(level as Level)) return null;

  // Check whether an existing draft linked on row.draft_id (or open on source_id = row.id) is still valid.
  let currentDraftId = row.draft_id ?? null;
  if (!currentDraftId) {
    const { data: openBySource } = await sb
      .from("cefr_assessment_drafts")
      .select("id")
      .eq("source", "diagnostic_test")
      .eq("source_id", row.id)
      .eq("status", "draft")
      .maybeSingle();
    currentDraftId = openBySource?.id ?? null;
  }

  if (currentDraftId) {
    const { data: existing } = await sb
      .from("cefr_assessment_drafts")
      .select("id, student_id, class_id, level, status")
      .eq("id", currentDraftId)
      .maybeSingle();

    const sameStudent = existing && existing.student_id === row.student_id;
    const reusableDraft =
      sameStudent &&
      existing.status === "draft" &&
      (!opts?.replaceExistingDraft ||
        (existing.level === level && (existing.class_id ?? null) === (row.class_id ?? null)));
    const reusableApproved = sameStudent && existing.status === "approved" && !opts?.replaceExistingDraft;

    if (reusableDraft || reusableApproved) {
      if (row.draft_id !== existing.id) {
        await sb.from("cefr_diagnostic_tests").update({ draft_id: existing.id }).eq("id", row.id);
      }
      return existing.id;
    }

    // Clear stale/discarded/superseded draft pointer first (fires DB trigger to discard any open old draft).
    await sb.from("cefr_diagnostic_tests").update({ draft_id: null }).eq("id", row.id);
  }

  const evidence =
    String(row.result?.rationale || "").trim() ||
    `Adaptive diagnostic test: measured ${row.result?.receptive_level ?? level} (${row.result?.interval?.[0] ?? row.result?.receptive_level ?? level}–${row.result?.interval?.[1] ?? row.result?.receptive_level ?? level})` +
      (row.result?.writing_band ? `, writing ${row.result.writing_band}.` : ".");
  const { data, error } = await sb
    .from("cefr_assessment_drafts")
    .insert({
      student_id: row.student_id,
      class_id: row.class_id ?? null,
      source: "diagnostic_test",
      source_id: row.id,
      level,
      level_score: levelIdx(level),
      confidence: typeof row.result?.confidence === "number" ? row.result.confidence : null,
      evidence: evidence.slice(0, 1000),
      requested_by: requestedBy,
    })
    .select("id")
    .single();
  if (error) {
    console.error("cefr-diagnostic: draft not saved:", error.message);
    return null;
  }
  const draftId = data?.id ?? null;
  if (draftId) {
    await sb.from("cefr_diagnostic_tests").update({ draft_id: draftId }).eq("id", row.id);
  }
  return draftId;
}

async function finalizeCalibration(sb: any, testId: string, state: CatState, runBy: string | null) {
  try {
    const { theta } = receptiveResult(state);
    await sb.from("cefr_diagnostic_item_responses").update({ theta_final: theta }).eq("diagnostic_test_id", testId);
    await recalibrate(sb, state.asked.map((a) => a.item_id), "after_test", runBy);
  } catch (e) {
    console.error("cefr-diagnostic: calibration skipped:", (e as Error)?.message ?? e);
  }
}

async function recordProctorOnRow(sb: any, test: any, body: any) {
  const eventType = String(body.event_type || "heartbeat");
  const allowedTypes = new Set([
    "tab_switch", "window_blur", "paste_attempt", "copy_attempt",
    "context_menu", "devtools_shortcut", "fullscreen_exit", "session_start", "heartbeat",
  ]);
  if (!allowedTypes.has(eventType)) return { error: "Invalid proctor event" };
  if (test.status !== "in_progress") return { ignored: true };

  const now = new Date().toISOString();
  const stageLabel = typeof body.stage_label === "string" ? body.stage_label.slice(0, 120) : null;
  const phase = typeof body.phase === "string" ? body.phase.slice(0, 40) : null;
  const questionNum = Number.isFinite(Number(body.question_num)) ? Math.max(0, Math.round(Number(body.question_num))) : null;
  const skill = typeof body.skill === "string" ? body.skill.slice(0, 40) : null;
  const focused = typeof body.focused === "boolean"
    ? body.focused
    : !(eventType === "tab_switch" || eventType === "window_blur");
  const rawDetails = body.details && typeof body.details === "object" && !Array.isArray(body.details)
    ? (body.details as Record<string, unknown>)
    : {};
  const clientEventId = typeof body.client_event_id === "string"
    ? body.client_event_id.slice(0, 80)
    : typeof rawDetails.client_event_id === "string"
      ? String(rawDetails.client_event_id).slice(0, 80)
      : null;

  const prevEvents: any[] = Array.isArray(test.proctor_events) ? test.proctor_events : [];
  const alreadyLogged =
    eventType !== "heartbeat" &&
    !!clientEventId &&
    prevEvents.some((e) => e?.event_type === eventType && e?.details?.client_event_id === clientEventId);

  const isFlag = ["paste_attempt", "tab_switch", "window_blur", "copy_attempt", "devtools_shortcut", "fullscreen_exit"].includes(eventType);
  const isPaste = eventType === "paste_attempt";
  const isAway = eventType === "tab_switch" || eventType === "window_blur";
  const severity =
    eventType === "paste_attempt" || eventType === "tab_switch" || eventType === "devtools_shortcut"
      ? "high"
      : eventType === "window_blur" || eventType === "copy_attempt" || eventType === "fullscreen_exit"
        ? "warning"
        : "info";

  const nextEvents =
    eventType !== "heartbeat" && !alreadyLogged
      ? [
          {
            id: crypto.randomUUID(),
            event_type: eventType,
            severity,
            stage_label: stageLabel,
            details: clientEventId ? { ...rawDetails, client_event_id: clientEventId } : rawDetails,
            created_at: now,
          },
          ...prevEvents,
        ].slice(0, 40)
      : prevEvents;

  const patch: Record<string, unknown> = {
    live_focused: focused,
    live_last_seen_at: now,
    proctor_events: nextEvents,
  };
  if (stageLabel !== null) patch.live_stage_label = stageLabel;
  if (phase !== null) patch.live_phase = phase;
  if (questionNum !== null) patch.live_question_num = questionNum;
  if (skill !== null) patch.live_skill = skill;
  if (isFlag && !alreadyLogged) patch.proctor_flag_count = Number(test.proctor_flag_count ?? 0) + 1;
  if (isPaste && !alreadyLogged) patch.proctor_paste_count = Number(test.proctor_paste_count ?? 0) + 1;
  if (isAway && !alreadyLogged) patch.proctor_away_count = Number(test.proctor_away_count ?? 0) + 1;

  await sb.from("cefr_diagnostic_tests").update(patch).eq("id", test.id);
  void pushFirebaseLive("hec_live/defense_monitor/pulse", {
    updated_at: now,
    test_id: test.id,
    kind: "diagnostic",
    event_type: eventType,
    focused,
    flag_count: patch.proctor_flag_count ?? Number(test.proctor_flag_count ?? 0),
    away_count: patch.proctor_away_count ?? Number(test.proctor_away_count ?? 0),
  });
  return { recorded: eventType !== "heartbeat" };
}

/** Load active classes with enrolled counts + peer CEFR levels/ages for placement recommendations. */
async function loadActivePlacementClasses(
  sb: any,
  caller: any,
  isAdmin: boolean,
): Promise<PlacementClassCandidate[]> {
  const { data: classes, error } = await sb
    .from("classes")
    .select("id, name, curriculum, age_range, description, max_students, schedule_template, default_teacher:teachers(full_name)")
    .eq("is_active", true)
    .order("name");
  if (error || !classes?.length) return [];

  const allowed: any[] = [];
  for (const c of classes) {
    if (isAdmin || (await callerHoldsClass(sb, caller, c.id))) allowed.push(c);
  }
  if (!allowed.length) return [];

  const classIds = allowed.map((c) => c.id);
  const { data: enrollments } = await sb
    .from("enrollments")
    .select("class_id, student_id, students(date_of_birth)")
    .in("class_id", classIds)
    .is("end_date", null);

  const studentIds = [...new Set((enrollments || []).map((e: any) => e.student_id).filter(Boolean))] as string[];
  const latestLevelByStudent = new Map<string, string>();

  if (studentIds.length) {
    for (let k = 0; k < studentIds.length; k += 300) {
      const chunk = studentIds.slice(k, k + 300);
      const [{ data: points }, { data: claims }] = await Promise.all([
        sb
          .from("cefr_assessments")
          .select("student_id, level, assessed_at")
          .in("student_id", chunk)
          .order("assessed_at", { ascending: false }),
        sb.from("cefr_level_claims").select("student_id, claimed_level").in("student_id", chunk),
      ]);
      for (const p of points || []) {
        if (!latestLevelByStudent.has(p.student_id)) latestLevelByStudent.set(p.student_id, p.level);
      }
      for (const cl of claims || []) {
        if (!latestLevelByStudent.has(cl.student_id)) latestLevelByStudent.set(cl.student_id, cl.claimed_level);
      }
    }
  }

  const byClass = new Map<string, { count: number; levels: string[]; ages: number[] }>();
  for (const e of enrollments || []) {
    const bucket = byClass.get(e.class_id) ?? { count: 0, levels: [], ages: [] };
    bucket.count += 1;
    const lvl = latestLevelByStudent.get(e.student_id);
    if (lvl) bucket.levels.push(lvl);
    const stu = Array.isArray(e.students) ? e.students[0] : e.students;
    const age = ageFromDob(stu?.date_of_birth);
    if (age !== null) bucket.ages.push(age);
    byClass.set(e.class_id, bucket);
  }

  return allowed.map((c) => {
    const stats = byClass.get(c.id) ?? { count: 0, levels: [], ages: [] };
    const teacher = Array.isArray(c.default_teacher) ? c.default_teacher[0] : c.default_teacher;
    return {
      id: c.id,
      name: c.name,
      curriculum: c.curriculum ?? null,
      age_range: c.age_range ?? null,
      description: c.description ?? null,
      max_students: c.max_students ?? null,
      teacher_name: teacher?.full_name ?? null,
      schedule_template: c.schedule_template ?? null,
      enrolled_count: stats.count,
      peer_levels: stats.levels,
      peer_ages: stats.ages,
    };
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");

    // =========================================================================
    // 1. SHAREABLE ONE-TIME LINK ACTIONS (`token_*`)
    //    Strictly zero paid-vendor calls (no LLM, no TTS generation).
    // =========================================================================
    if (action.startsWith("token_")) {
      const ip = getClientIP(req);
      const rl = checkRateLimit(`cefr-diagnostic:token:${ip}`, TOKEN_RL.limit, TOKEN_RL.windowMs, "ip");
      if (rl.limited) return rateLimitResponse(rl.resetAt, corsHeaders);

      const token = typeof body.token === "string" ? body.token.trim().toLowerCase() : "";
      const notFound = () => respond({ success: false, error: "LINK_NOT_FOUND" }, 404);
      if (!TOKEN_RE.test(token)) return notFound();

      const { data: test, error: tErr } = await sb
        .from("cefr_diagnostic_tests")
        .select("*")
        .eq("invite_token", token)
        .maybeSingle();
      if (tErr || !test) return notFound();
      if (
        test.access_mode === "portal" ||
        test.status === "cancelled" ||
        test.token_revoked_at ||
        (test.token_expires_at && new Date(test.token_expires_at).getTime() <= Date.now())
      ) {
        return notFound();
      }

      if (action === "token_get") {
        const items = await itemsForDiagnostic(sb, [test], false);
        return respond({ success: true, test: childDiagnosticTest(test, items, null) });
      }

      if (action === "token_start") {
        if (test.status === "submitted" || test.status === "graded") {
          return respond({ success: true, test: childDiagnosticTest(test, new Map(), null) });
        }
        if (test.status === "in_progress" && test.cat_state) {
          const items = await itemsForDiagnostic(sb, [test], false);
          return respond({ success: true, test: childDiagnosticTest(test, items, null) });
        }
        const bank = await loadBank(sb);
        if (!bank || !diagnosticBankReady(liveByLevel(bank))) {
          return respond({ success: false, error: "This diagnostic test is not ready yet — please ask the school." }, 409);
        }
        const seen = test.student_id ? await seenBy(sb, test.student_id) : new Set<string>();
        const initial = startDiagnosticState(
          { startLevel: (test.start_level as CatLevel) || "A2", includeWriting: test.include_writing !== false },
          Math.random,
        );
        const state = advance(initial, bank, seen, Math.random);
        const now = new Date().toISOString();
        const { data: started, error: sErr } = await sb
          .from("cefr_diagnostic_tests")
          .update({ status: "in_progress", cat_state: state, started_at: now, updated_at: now })
          .eq("id", test.id)
          .eq("status", "invited")
          .select("*");
        if (sErr) throw sErr;
        const current = started?.[0] ?? (await sb.from("cefr_diagnostic_tests").select("*").eq("id", test.id).single()).data;
        const items = await itemsForDiagnostic(sb, [current], false);
        return respond({ success: true, test: childDiagnosticTest(current, items, null) });
      }

      if (action === "token_answer") {
        if (test.status === "submitted" || test.status === "graded") {
          return respond({ success: false, error: "Already submitted" }, 400);
        }
        if (test.status !== "in_progress" || !test.cat_state) {
          return respond({ success: false, error: "Start the test first" }, 400);
        }
        const itemId = String(body.item_id || "");
        const state: CatState = test.cat_state;
        const view = async (row: any, stale = false) => {
          const items = await itemsForDiagnostic(sb, [row], false);
          return respond({ success: true, stale, test: childDiagnosticTest(row, items, null) });
        };
        if (state.phase !== "mcq" || state.next?.item_id !== itemId) return view(test, true);

        const { data: item, error: itErr } = await sb
          .from("defense_items")
          .select("id, correct_index")
          .eq("id", itemId)
          .maybeSingle();
        if (itErr || !item) return respond({ success: false, error: "Question missing" }, 500);

        let next: CatState;
        try {
          next = recordAnswer(state, itemId, body.answer == null ? null : Number(body.answer), Number(item.correct_index));
        } catch (e) {
          if (e instanceof StaleAnswer) return view(test, true);
          throw e;
        }
        const answered = next.asked[next.asked.length - 1];
        const bank = await loadBank(sb);
        if (!bank) throw new Error("The question bank could not be read");
        const seen = test.student_id ? await seenBy(sb, test.student_id) : new Set<string>();
        next = advance(next, bank, seen, Math.random);
        if (next.phase === "writing") next = await withWritingTasks(sb, next);

        const now = new Date().toISOString();
        const finishedWithoutWriting = next.phase === "done";
        const measuredResult = finishedWithoutWriting
          ? await buildMeasuredDiagnosticResult(sb, next, { writingIncluded: false, writingPending: false })
          : null;

        const { data: saved, error: saveErr } = await sb
          .from("cefr_diagnostic_tests")
          .update({
            cat_state: next,
            ...(finishedWithoutWriting
              ? { status: "graded", result: measuredResult, completed_at: now }
              : { status: "in_progress" }),
            updated_at: now,
          })
          .eq("id", test.id)
          .eq("updated_at", test.updated_at)
          .eq("status", "in_progress")
          .select("*");
        if (saveErr) throw saveErr;
        if (!saved || !saved.length) {
          const { data: latest } = await sb.from("cefr_diagnostic_tests").select("*").eq("id", test.id).maybeSingle();
          return view(latest ?? test, true);
        }

        await sb.from("cefr_diagnostic_item_responses").insert({
          diagnostic_test_id: test.id,
          student_id: test.student_id ?? null,
          item_id: itemId,
          seq: next.asked.length,
          scored: answered.scored,
          answer: answered.answer,
          correct: answered.correct,
          theta_before: answered.theta_before,
        });

        const updatedRow = saved[0];
        if (finishedWithoutWriting) {
          await ensureDiagnosticDraft(sb, updatedRow, null);
          await finalizeCalibration(sb, test.id, next, null);
        }
        return view(updatedRow);
      }

      if (action === "token_submit_writing") {
        if (test.status === "submitted" || test.status === "graded") {
          return respond({ success: false, error: "Already submitted" }, 400);
        }
        if (test.status !== "in_progress" || test.cat_state?.phase !== "writing") {
          return respond({ success: false, error: "The writing section is not open yet" }, 400);
        }
        const state: CatState = test.cat_state;
        const tasks = writingTasksOf(state, await itemsForDiagnostic(sb, [test], false));
        const given = new Map(
          (Array.isArray(body.answers) ? body.answers : []).map((a: any) => [
            String(a.item_id),
            String(a.answer ?? "").slice(0, 3000),
          ]),
        );
        const now = new Date().toISOString();
        const writing = tasks.map((t) => ({
          task_id: t.id,
          prompt: t.prompt,
          expected_words: t.expected_words ?? null,
          text: String(given.get(t.id) ?? "").trim(),
          submitted_at: now,
        }));
        if (writing.some((w) => !w.text)) return respond({ success: false, error: "Please answer everything" }, 400);

        const provisionalResult = await buildMeasuredDiagnosticResult(sb, state, {
          writingIncluded: true,
          writingPending: true,
        });
        const doneState: CatState = { ...state, phase: "done" };
        const { data: saved, error: saveErr } = await sb
          .from("cefr_diagnostic_tests")
          .update({
            writing_responses: writing,
            result: provisionalResult,
            status: "submitted",
            cat_state: doneState,
            completed_at: now,
            updated_at: now,
          })
          .eq("id", test.id)
          .eq("status", "in_progress")
          .select("*");
        if (saveErr) throw saveErr;
        if (!saved || !saved.length) return respond({ success: false, error: "Already submitted" }, 400);

        await finalizeCalibration(sb, test.id, doneState, null);
        return respond({
          success: true,
          test: childDiagnosticTest(saved[0], new Map(), null),
          message: CHILD_SUBMITTED,
        });
      }

      if (action === "token_proctor") {
        const res = await recordProctorOnRow(sb, test, body);
        if (res.error) return respond({ success: false, error: res.error }, 400);
        return respond({ success: true, ...res });
      }

      return respond({ success: false, error: `Unknown token action: ${action}` }, 400);
    }

    // =========================================================================
    // 2. AUTHENTICATED ACTIONS (`student_*` and `staff_*`)
    //    Strictly behind `requireSpender` before any student record or LLM call.
    // =========================================================================
    const spender = await requireSpender(req, corsHeaders, GATE);
    if (spender instanceof Response) return spender;

    const user = { id: spender.userId };
    const roles = spender.roles;
    const isAdmin = roles.has("admin");
    const isStaff = isAdmin || roles.has("teacher");
    const caller = spender;

    const overSpend = (): Response | null => {
      const rl = checkRateLimit(`cefr-diagnostic:spend:${user.id}`, SPEND.limit, SPEND.windowMs, "user");
      return rl.limited ? rateLimitResponse(rl.resetAt, corsHeaders) : null;
    };

    const staffHoldsRow = async (row: any): Promise<boolean> => {
      if (!isStaff) return false;
      if (isAdmin) return true;
      if (row.student_id && (await callerHoldsStudent(sb, caller, row.student_id))) return true;
      if (row.class_id && (await callerHoldsClass(sb, caller, row.class_id))) return true;
      if (row.recommended_class_id && (await callerHoldsClass(sb, caller, row.recommended_class_id))) return true;
      return false;
    };
    const notYours = () => respond({ success: false, error: "That student or class is not in your scope" }, 403);

    const { data: ownStudent } = await sb
      .from("students")
      .select("id, full_name, date_of_birth")
      .eq("linked_user_id", user.id)
      .maybeSingle();

    // ── STUDENT PORTAL ACTIONS ───────────────────────────────────────────
    if (action.startsWith("student_")) {
      if (!ownStudent?.id) return respond({ success: false, error: "Only a signed-in student can take their portal diagnostic" }, 403);

      const loadApprovedForTests = async (testIds: string[]) => {
        if (!testIds.length) return new Map<string, { level: string; assessed_at: string }>();
        const { data: pts } = await sb
          .from("cefr_assessments")
          .select("level, assessed_at, source_id")
          .eq("student_id", ownStudent.id)
          .eq("source", "diagnostic_test")
          .in("source_id", testIds)
          .order("assessed_at", { ascending: false });
        const map = new Map<string, { level: string; assessed_at: string }>();
        for (const p of pts || []) {
          if (p.source_id && !map.has(p.source_id)) map.set(p.source_id, { level: p.level, assessed_at: p.assessed_at });
        }
        return map;
      };

      if (action === "student_get_state") {
        const { data: rows, error } = await sb
          .from("cefr_diagnostic_tests")
          .select("*")
          .eq("student_id", ownStudent.id)
          .in("access_mode", ["portal", "both"])
          .neq("status", "cancelled")
          .order("created_at", { ascending: false })
          .limit(5);
        if (error) throw error;
        const tests = rows || [];
        const items = await itemsForDiagnostic(sb, tests, true);
        const approvedMap = await loadApprovedForTests(tests.map((t: any) => t.id));
        return respond({
          success: true,
          student_name: ownStudent.full_name,
          tests: tests.map((t: any) => childDiagnosticTest(t, items, approvedMap.get(t.id) ?? null)),
        });
      }

      const testId = String(body.test_id || "");
      const { data: test } = await sb.from("cefr_diagnostic_tests").select("*").eq("id", testId).maybeSingle();
      if (!test || test.student_id !== ownStudent.id || test.access_mode === "link" || test.status === "cancelled") {
        return respond({ success: false, error: "Diagnostic test not found" }, 404);
      }

      if (action === "student_start") {
        if (test.status === "submitted" || test.status === "graded") {
          const approvedMap = await loadApprovedForTests([test.id]);
          return respond({ success: true, test: childDiagnosticTest(test, new Map(), approvedMap.get(test.id) ?? null) });
        }
        if (test.status === "in_progress" && test.cat_state) {
          const items = await itemsForDiagnostic(sb, [test], true);
          return respond({ success: true, test: childDiagnosticTest(test, items, null) });
        }
        const bank = await loadBank(sb);
        if (!bank || !diagnosticBankReady(liveByLevel(bank))) {
          return respond({ success: false, error: "The diagnostic question bank is still being prepared by your teachers" }, 409);
        }
        const seen = await seenBy(sb, ownStudent.id);
        const initial = startDiagnosticState(
          { startLevel: (test.start_level as CatLevel) || "A2", includeWriting: test.include_writing !== false },
          Math.random,
        );
        const state = advance(initial, bank, seen, Math.random);
        const now = new Date().toISOString();
        const { data: started, error: sErr } = await sb
          .from("cefr_diagnostic_tests")
          .update({ status: "in_progress", cat_state: state, started_at: now, updated_at: now })
          .eq("id", test.id)
          .eq("status", "invited")
          .select("*");
        if (sErr) throw sErr;
        const current = started?.[0] ?? (await sb.from("cefr_diagnostic_tests").select("*").eq("id", test.id).single()).data;
        const items = await itemsForDiagnostic(sb, [current], true);
        return respond({ success: true, test: childDiagnosticTest(current, items, null) });
      }

      if (action === "student_answer") {
        if (test.status === "submitted" || test.status === "graded") {
          return respond({ success: false, error: "Already submitted" }, 400);
        }
        if (test.status !== "in_progress" || !test.cat_state) {
          return respond({ success: false, error: "Start the test first" }, 400);
        }
        const itemId = String(body.item_id || "");
        const state: CatState = test.cat_state;
        const view = async (row: any, stale = false) => {
          const items = await itemsForDiagnostic(sb, [row], true);
          return respond({ success: true, stale, test: childDiagnosticTest(row, items, null) });
        };
        if (state.phase !== "mcq" || state.next?.item_id !== itemId) return view(test, true);

        const { data: item, error: itErr } = await sb
          .from("defense_items")
          .select("id, correct_index")
          .eq("id", itemId)
          .maybeSingle();
        if (itErr || !item) return respond({ success: false, error: "Question missing" }, 500);

        let next: CatState;
        try {
          next = recordAnswer(state, itemId, body.answer == null ? null : Number(body.answer), Number(item.correct_index));
        } catch (e) {
          if (e instanceof StaleAnswer) return view(test, true);
          throw e;
        }
        const answered = next.asked[next.asked.length - 1];
        const bank = await loadBank(sb);
        if (!bank) throw new Error("The question bank could not be read");
        next = advance(next, bank, await seenBy(sb, ownStudent.id), Math.random);
        if (next.phase === "writing") next = await withWritingTasks(sb, next);

        const now = new Date().toISOString();
        const finishedWithoutWriting = next.phase === "done";
        const measuredResult = finishedWithoutWriting
          ? await buildMeasuredDiagnosticResult(sb, next, { writingIncluded: false, writingPending: false })
          : null;

        const { data: saved, error: saveErr } = await sb
          .from("cefr_diagnostic_tests")
          .update({
            cat_state: next,
            ...(finishedWithoutWriting
              ? { status: "graded", result: measuredResult, completed_at: now }
              : { status: "in_progress" }),
            updated_at: now,
          })
          .eq("id", test.id)
          .eq("updated_at", test.updated_at)
          .eq("status", "in_progress")
          .select("*");
        if (saveErr) throw saveErr;
        if (!saved || !saved.length) {
          const { data: latest } = await sb.from("cefr_diagnostic_tests").select("*").eq("id", test.id).maybeSingle();
          return view(latest ?? test, true);
        }

        await sb.from("cefr_diagnostic_item_responses").insert({
          diagnostic_test_id: test.id,
          student_id: ownStudent.id,
          item_id: itemId,
          seq: next.asked.length,
          scored: answered.scored,
          answer: answered.answer,
          correct: answered.correct,
          theta_before: answered.theta_before,
        });

        const updatedRow = saved[0];
        if (finishedWithoutWriting) {
          await ensureDiagnosticDraft(sb, updatedRow, user.id);
          await finalizeCalibration(sb, test.id, next, user.id);
        }
        return view(updatedRow);
      }

      if (action === "student_submit_writing") {
        if (test.status === "submitted" || test.status === "graded") {
          return respond({ success: false, error: "Already submitted" }, 400);
        }
        if (test.status !== "in_progress" || test.cat_state?.phase !== "writing") {
          return respond({ success: false, error: "The writing section is not open yet" }, 400);
        }
        const state: CatState = test.cat_state;
        const tasks = writingTasksOf(state, await itemsForDiagnostic(sb, [test], false));
        const given = new Map(
          (Array.isArray(body.answers) ? body.answers : []).map((a: any) => [
            String(a.item_id),
            String(a.answer ?? "").slice(0, 3000),
          ]),
        );
        const now = new Date().toISOString();
        const writing = tasks.map((t) => ({
          task_id: t.id,
          prompt: t.prompt,
          expected_words: t.expected_words ?? null,
          text: String(given.get(t.id) ?? "").trim(),
          submitted_at: now,
        }));
        if (writing.some((w) => !w.text)) return respond({ success: false, error: "Please answer everything" }, 400);

        const doneState: CatState = { ...state, phase: "done" };
        let finalStatus: "submitted" | "graded" = "submitted";
        let finalResult: any = await buildMeasuredDiagnosticResult(sb, state, {
          writingIncluded: true,
          writingPending: true,
        });

        if (!overSpend()) {
          try {
            finalResult = await gradeDiagnosticWriting(
              sb,
              state,
              writing,
              test.candidate_age ?? ageFromDob(ownStudent.date_of_birth),
            );
            finalStatus = "graded";
          } catch (e) {
            console.warn("cefr-diagnostic: writing saved ungraded for staff retry:", (e as Error)?.message ?? e);
          }
        }

        const { data: saved, error: saveErr } = await sb
          .from("cefr_diagnostic_tests")
          .update({
            writing_responses: writing,
            result: finalResult,
            status: finalStatus,
            cat_state: doneState,
            completed_at: now,
            updated_at: now,
          })
          .eq("id", test.id)
          .eq("status", "in_progress")
          .select("*");
        if (saveErr) throw saveErr;
        if (!saved || !saved.length) return respond({ success: false, error: "Already submitted" }, 400);

        const updatedRow = saved[0];
        if (finalStatus === "graded") {
          await ensureDiagnosticDraft(sb, updatedRow, user.id);
        }
        await finalizeCalibration(sb, test.id, doneState, user.id);
        return respond({
          success: true,
          test: childDiagnosticTest(updatedRow, new Map(), null),
          message: CHILD_SUBMITTED,
        });
      }

      if (action === "student_proctor") {
        const res = await recordProctorOnRow(sb, test, body);
        if (res.error) return respond({ success: false, error: res.error }, 400);
        return respond({ success: true, ...res });
      }

      return respond({ success: false, error: `Unknown student action: ${action}` }, 400);
    }

    // ── STAFF ACTIONS ────────────────────────────────────────────────────
    if (!isStaff) return respond({ success: false, error: "Teachers/admins only" }, 403);

    if (action === "staff_list") {
      const studentFilter = typeof body.student_id === "string" && body.student_id ? body.student_id : null;
      if (studentFilter && !(await callerHoldsStudent(sb, caller, studentFilter))) return notYours();

      let q = sb.from("cefr_diagnostic_tests").select("*").order("created_at", { ascending: false }).limit(200);
      if (studentFilter) q = q.eq("student_id", studentFilter);
      const { data: rawRows, error } = await q;
      if (error) {
        return respond(
          { success: false, error: `Diagnostics need migration 20261226170000 (${error.message})` },
          409,
        );
      }

      const visible: any[] = [];
      for (const r of rawRows || []) {
        if (await staffHoldsRow(r)) visible.push(r);
      }

      const [bank, activeClasses] = await Promise.all([
        loadBank(sb),
        loadActivePlacementClasses(sb, caller, isAdmin),
      ]);
      const liveMap = bank ? liveByLevel(bank) : {};
      const totalLive = Object.values(liveMap).reduce((s, n) => s + (n ?? 0), 0);
      const { count: draftCount } = await sb
        .from("defense_items")
        .select("id", { count: "exact", head: true })
        .eq("status", "draft");

      const studentIds = [...new Set(visible.map((r) => r.student_id).filter(Boolean))] as string[];
      const draftIds = [...new Set(visible.map((r) => r.draft_id).filter(Boolean))] as string[];

      const studentMap = new Map<string, { id: string; full_name: string | null; date_of_birth: string | null; classes: Array<{ id: string; name: string }> }>();
      if (studentIds.length) {
        const [{ data: stuRows }, { data: enrRows }] = await Promise.all([
          sb.from("students").select("id, full_name, date_of_birth").in("id", studentIds),
          sb.from("enrollments").select("student_id, classes(id, name)").in("student_id", studentIds).is("end_date", null),
        ]);
        for (const s of stuRows || []) {
          studentMap.set(s.id, { id: s.id, full_name: s.full_name ?? null, date_of_birth: s.date_of_birth ?? null, classes: [] });
        }
        for (const e of enrRows || []) {
          const entry = studentMap.get(e.student_id);
          const cls = Array.isArray(e.classes) ? e.classes[0] : e.classes;
          if (entry && cls?.id && !entry.classes.some((x) => x.id === cls.id)) {
            entry.classes.push({ id: cls.id, name: cls.name ?? "Class" });
          }
        }
      }

      const draftStatusMap = new Map<string, string>();
      const publishedMap = new Map<string, { student_id: string; level: string }>();
      if (draftIds.length) {
        const [{ data: drRows }, { data: pubRows }] = await Promise.all([
          sb.from("cefr_assessment_drafts").select("id, status").in("id", draftIds),
          sb.from("cefr_assessments").select("id, student_id, level").in("id", draftIds),
        ]);
        for (const d of drRows || []) draftStatusMap.set(d.id, d.status);
        for (const p of pubRows || []) publishedMap.set(p.id, { student_id: p.student_id, level: p.level });
      }

      const diagnostics = visible.map((r) => {
        const stu = r.student_id ? (studentMap.get(r.student_id) ?? null) : null;
        const effectiveAge = r.candidate_age ?? ageFromDob(stu?.date_of_birth);
        const estLevel = r.result?.level_estimate ?? r.result?.receptive_level ?? null;
        const recClasses = estLevel
          ? recommendClassesForDiagnostic({
              levelEstimate: estLevel,
              interval: Array.isArray(r.result?.interval) ? r.result.interval : null,
              candidateAge: effectiveAge,
              classes: activeClasses,
              limit: 4,
            })
          : [];
        const pub = r.draft_id ? publishedMap.get(r.draft_id) : null;
        const verifiedApproved =
          r.approved_level && pub && pub.student_id === r.student_id && pub.level === r.approved_level
            ? r.approved_level
            : null;
        return staffDiagnosticView(
          {
            ...r,
            approved_level: verifiedApproved,
            approved_at: verifiedApproved ? r.approved_at : null,
          },
          {
            student: stu,
            draft_status: r.draft_id ? (draftStatusMap.get(r.draft_id) ?? null) : null,
            recommended_classes: recClasses,
          },
        );
      });

      return respond({
        success: true,
        bank: {
          ready: bank ? diagnosticBankReady(liveMap) : false,
          total_live: totalLive,
          live_by_level: liveMap,
          draft_count: draftCount ?? 0,
        },
        active_classes: activeClasses.map((c) => ({
          id: c.id,
          name: c.name,
          curriculum: c.curriculum ?? null,
          age_range: c.age_range ?? null,
          teacher_name: c.teacher_name ?? null,
          enrolled_count: c.enrolled_count,
          max_students: c.max_students ?? null,
        })),
        diagnostics,
      });
    }

    if (action === "staff_create") {
      const studentId = typeof body.student_id === "string" && body.student_id.trim() ? body.student_id.trim() : null;
      const classId = typeof body.class_id === "string" && body.class_id.trim() ? body.class_id.trim() : null;
      const signupId = typeof body.website_signup_id === "string" && body.website_signup_id.trim() ? body.website_signup_id.trim() : null;

      if (!studentId && !isAdmin) {
        return respond({ success: false, error: "Only an admin can create a diagnostic link for a prospective student not yet in your classes" }, 403);
      }
      if (studentId && !(await callerHoldsStudent(sb, caller, studentId))) return notYours();
      if (classId && !(await callerHoldsClass(sb, caller, classId))) return notYours();

      const bank = await loadBank(sb);
      if (!bank || !diagnosticBankReady(liveByLevel(bank))) {
        return respond(
          {
            success: false,
            error: "The question bank does not have enough teacher-approved live questions yet (at least 36 across 3+ levels). Approve starter questions in Question bank first.",
          },
          409,
        );
      }

      let candidateName = typeof body.candidate_name === "string" ? body.candidate_name.trim().slice(0, 200) : "";
      let candidateAge = Number.isFinite(Number(body.candidate_age)) && Number(body.candidate_age) >= 3 && Number(body.candidate_age) <= 25
        ? Math.round(Number(body.candidate_age))
        : null;
      let inferredClassId = classId;

      if (studentId) {
        const { data: stu } = await sb.from("students").select("id, full_name, date_of_birth").eq("id", studentId).maybeSingle();
        if (!stu) return respond({ success: false, error: "Student not found" }, 404);
        if (!candidateName) candidateName = String(stu.full_name || "").trim().slice(0, 200);
        if (candidateAge === null) candidateAge = ageFromDob(stu.date_of_birth);
        if (!inferredClassId) {
          const { data: enr } = await sb
            .from("enrollments")
            .select("class_id")
            .eq("student_id", studentId)
            .is("end_date", null)
            .order("start_date", { ascending: true })
            .limit(1);
          inferredClassId = enr?.[0]?.class_id ?? null;
        }
      }

      if (!candidateName) {
        return respond({ success: false, error: "Enter the student's name" }, 400);
      }

      const schoolGrade = Number.isFinite(Number(body.school_grade)) && Number(body.school_grade) >= 1 && Number(body.school_grade) <= 12
        ? Math.round(Number(body.school_grade))
        : null;
      const accessMode: "link" | "portal" | "both" =
        body.access_mode === "link" || body.access_mode === "portal" || body.access_mode === "both"
          ? body.access_mode
          : studentId
            ? "both"
            : "link";
      if (accessMode === "portal" && !studentId) {
        return respond({ success: false, error: "Portal-only mode requires an existing student record" }, 400);
      }

      const includeWriting = body.include_writing !== false;
      const startLevel = diagnosticStartLevel({
        startLevel: typeof body.start_level === "string" ? body.start_level : null,
        schoolGrade,
        age: candidateAge,
      });
      const inviteToken = accessMode === "portal" ? null : randomTokenHex();
      const expiresAt = inviteToken ? new Date(Date.now() + INVITE_TTL_MS).toISOString() : null;

      const { data: created, error: cErr } = await sb
        .from("cefr_diagnostic_tests")
        .insert({
          student_id: studentId,
          class_id: inferredClassId,
          website_signup_id: signupId,
          candidate_name: candidateName,
          candidate_age: candidateAge,
          school_grade: schoolGrade,
          parent_contact: typeof body.parent_contact === "string" ? body.parent_contact.trim().slice(0, 300) || null : null,
          staff_note: typeof body.staff_note === "string" ? body.staff_note.trim().slice(0, 500) || null : null,
          welcome_note: typeof body.welcome_note === "string" ? body.welcome_note.trim().slice(0, 300) || null : null,
          access_mode: accessMode,
          invite_token: inviteToken,
          token_expires_at: expiresAt,
          include_writing: includeWriting,
          start_level: startLevel,
          status: "invited",
          created_by: user.id,
        })
        .select("*")
        .single();
      if (cErr) throw cErr;

      return respond({ success: true, diagnostic: staffDiagnosticView(created) });
    }

    // Actions operating on an existing diagnostic test row
    const testId = String(body.test_id || "");
    if (!testId) return respond({ success: false, error: "test_id is required" }, 400);
    const { data: test } = await sb.from("cefr_diagnostic_tests").select("*").eq("id", testId).maybeSingle();
    if (!test) return respond({ success: false, error: "Diagnostic test not found" }, 404);
    if (!(await staffHoldsRow(test))) return notYours();

    if (action === "staff_grade_writing") {
      if (!test.cat_state) return respond({ success: false, error: "Test has not been completed yet" }, 400);
      const writing = Array.isArray(test.writing_responses) ? test.writing_responses : [];
      if (!writing.length) return respond({ success: false, error: "No writing responses to grade" }, 400);
      {
        const limited = overSpend();
        if (limited) return limited;
      }

      const gradedResult = await gradeDiagnosticWriting(sb, test.cat_state, writing, test.candidate_age ?? null);
      const now = new Date().toISOString();
      const { data: updated, error: uErr } = await sb
        .from("cefr_diagnostic_tests")
        .update({ result: gradedResult, status: "graded", updated_at: now })
        .eq("id", test.id)
        .select("*")
        .single();
      if (uErr) throw uErr;

      // Supersede any old receptive-only draft so the draft matches the banded writing+receptive result.
      const nextDraftId = await ensureDiagnosticDraft(sb, updated, user.id, { replaceExistingDraft: true });
      const { data: fresh } = await sb.from("cefr_diagnostic_tests").select("*").eq("id", test.id).single();
      return respond({
        success: true,
        diagnostic: staffDiagnosticView(fresh ?? updated, { draft_status: nextDraftId ? "draft" : null }),
      });
    }

    if (action === "staff_discard_draft") {
      let targetDraftId = test.draft_id ?? null;
      if (!targetDraftId) {
        const { data: openBySource } = await sb
          .from("cefr_assessment_drafts")
          .select("id")
          .eq("source", "diagnostic_test")
          .eq("source_id", test.id)
          .eq("status", "draft")
          .maybeSingle();
        targetDraftId = openBySource?.id ?? null;
      }
      if (!targetDraftId) {
        return respond({ success: false, error: "There is no undecided CEFR draft to discard on this diagnostic" }, 400);
      }

      const authHeader = req.headers.get("Authorization") ?? "";
      const callerSb = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { error: discErr } = await callerSb.rpc("discard_cefr_draft", { p_draft: targetDraftId });
      if (discErr) {
        return respond({ success: false, error: discErr.message }, 403);
      }

      const now = new Date().toISOString();
      const { data: updated, error: uErr } = await sb
        .from("cefr_diagnostic_tests")
        .update({
          draft_id: null,
          approved_level: null,
          approved_by: null,
          approved_at: null,
          updated_at: now,
        })
        .eq("id", test.id)
        .select("*")
        .single();
      if (uErr) throw uErr;
      return respond({ success: true, diagnostic: staffDiagnosticView(updated, { draft_status: "discarded" }) });
    }

    if (action === "staff_link_student") {
      if (!isAdmin) return respond({ success: false, error: "Only an admin can link or create student records" }, 403);

      // Refuse relinking/unlinking while an approved CEFR assessment is already published for this diagnostic.
      const { data: existingPub } = await sb
        .from("cefr_assessments")
        .select("id, student_id, level")
        .eq("source", "diagnostic_test")
        .eq("source_id", test.id)
        .maybeSingle();

      if (body.unlink === true) {
        if (existingPub) {
          return respond(
            {
              success: false,
              error: "This diagnostic already published an approved CEFR level on the student's growth chart. Remove that chart point first before unlinking.",
            },
            409,
          );
        }
        const now = new Date().toISOString();
        const { data: unlinked, error: unErr } = await sb
          .from("cefr_diagnostic_tests")
          .update({
            student_id: null,
            draft_id: null,
            approved_level: null,
            approved_by: null,
            approved_at: null,
            updated_at: now,
          })
          .eq("id", test.id)
          .select("*")
          .single();
        if (unErr) throw unErr;
        await sb.from("cefr_diagnostic_item_responses").update({ student_id: null }).eq("diagnostic_test_id", test.id);
        return respond({ success: true, student_id: null, diagnostic: staffDiagnosticView(unlinked, { draft_status: null }) });
      }

      let targetStudentId = typeof body.student_id === "string" && body.student_id.trim() ? body.student_id.trim() : null;
      let reusedExistingStudent = false;

      if (!targetStudentId && body.create_student && typeof body.create_student === "object") {
        // Re-read fresh diagnostic state so retries or double-clicks never create the same student twice.
        const { data: freshTest } = await sb
          .from("cefr_diagnostic_tests")
          .select("id, student_id, website_signup_id, candidate_name, updated_at")
          .eq("id", test.id)
          .maybeSingle();
        if (!freshTest) return respond({ success: false, error: "Diagnostic test not found" }, 404);

        if (freshTest.student_id && body.relink !== true) {
          targetStudentId = freshTest.student_id;
          reusedExistingStudent = true;
        } else {
          const fullName = String(body.create_student.full_name || freshTest.candidate_name || "").trim().replace(/\s+/g, " ").slice(0, 200);
          if (!fullName) return respond({ success: false, error: "Student full name is required" }, 400);
          const dob = typeof body.create_student.date_of_birth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.create_student.date_of_birth)
            ? body.create_student.date_of_birth
            : null;
          const notes = typeof body.create_student.notes === "string" ? body.create_student.notes.trim().slice(0, 500) || null : null;

          // 1) Check if another diagnostic for the same website_signup_id already linked a student.
          if (!targetStudentId && freshTest.website_signup_id) {
            const { data: siblingDiag } = await sb
              .from("cefr_diagnostic_tests")
              .select("student_id")
              .eq("website_signup_id", freshTest.website_signup_id)
              .not("student_id", "is", null)
              .limit(1);
            if (siblingDiag?.[0]?.student_id) {
              targetStudentId = siblingDiag[0].student_id;
              reusedExistingStudent = true;
            }
          }

          // 2) Check active students with the exact normalized full_name (and non-conflicting DOB) unless force_new is requested.
          if (!targetStudentId && body.create_student.force_new !== true) {
            const normTarget = normalizeCandidateName(fullName);
            const escapedPattern = fullName.replace(/[%_\\]/g, "\\$&");
            const [{ data: byName }, { data: recentActive }] = await Promise.all([
              sb
                .from("students")
                .select("id, full_name, date_of_birth")
                .eq("is_active", true)
                .ilike("full_name", escapedPattern)
                .limit(20),
              sb
                .from("students")
                .select("id, full_name, date_of_birth")
                .eq("is_active", true)
                .order("created_at", { ascending: false })
                .limit(200),
            ]);
            const candidatesById = new Map<string, any>();
            for (const row of [...(byName || []), ...(recentActive || [])]) {
              if (row?.id && !candidatesById.has(row.id)) candidatesById.set(row.id, row);
            }
            const matches = [...candidatesById.values()].filter((s: any) => {
              if (normalizeCandidateName(s.full_name) !== normTarget) return false;
              const sDob = isoDateOf(s.date_of_birth);
              if (dob && sDob && sDob !== dob) return false;
              return true;
            });
            const exactDobMatch = dob ? matches.find((s: any) => isoDateOf(s.date_of_birth) === dob) : null;
            const picked = exactDobMatch ?? (matches.length === 1 ? matches[0] : null);
            if (picked?.id) {
              targetStudentId = picked.id;
              reusedExistingStudent = true;
            }
          }

          // 3) Optimistically claim the unlinked diagnostic row before inserting into `students` so concurrent requests cannot double-insert.
          if (!targetStudentId) {
            const claimTs = new Date().toISOString();
            const { data: claimed } = await sb
              .from("cefr_diagnostic_tests")
              .update({ updated_at: claimTs })
              .eq("id", test.id)
              .is("student_id", null)
              .eq("updated_at", freshTest.updated_at)
              .select("id");

            if (!claimed || claimed.length === 0) {
              const { data: raced } = await sb
                .from("cefr_diagnostic_tests")
                .select("student_id")
                .eq("id", test.id)
                .maybeSingle();
              if (raced?.student_id) {
                targetStudentId = raced.student_id;
                reusedExistingStudent = true;
              } else if (freshTest.student_id && body.relink === true) {
                // Explicit relink to a brand-new student when student_id was already non-null.
              } else {
                return respond({ success: false, error: "Student creation is already in progress — please refresh" }, 409);
              }
            }
          }

          if (!targetStudentId) {
            const { data: newStu, error: sErr } = await sb
              .from("students")
              .insert({ full_name: fullName, date_of_birth: dob, notes, is_active: true })
              .select("id")
              .single();
            if (sErr) throw sErr;
            targetStudentId = newStu.id;
          }
        }
      }

      if (!targetStudentId) return respond({ success: false, error: "Choose a student or create a new student record" }, 400);
      const { data: stu } = await sb.from("students").select("id, full_name").eq("id", targetStudentId).maybeSingle();
      if (!stu) return respond({ success: false, error: "Student not found" }, 404);

      if (existingPub && existingPub.student_id !== stu.id) {
        return respond(
          {
            success: false,
            error: "This diagnostic already published an approved CEFR level on another student's growth chart. Remove that chart point first before relinking.",
          },
          409,
        );
      }

      const studentChanged = test.student_id !== stu.id;
      const now = new Date().toISOString();
      const { data: updated, error: uErr } = await sb
        .from("cefr_diagnostic_tests")
        .update({
          student_id: stu.id,
          ...(studentChanged
            ? {
                draft_id: null,
                approved_level: null,
                approved_by: null,
                approved_at: null,
              }
            : {}),
          updated_at: now,
        })
        .eq("id", test.id)
        .select("*")
        .single();
      if (uErr) throw uErr;

      await sb.from("cefr_diagnostic_item_responses").update({ student_id: stu.id }).eq("diagnostic_test_id", test.id);
      let nextDraftId = updated.draft_id ?? null;
      if (updated.status === "graded" && updated.result?.writing_pending !== true) {
        nextDraftId = await ensureDiagnosticDraft(sb, updated, user.id, { replaceExistingDraft: studentChanged });
      }
      const { data: fresh } = await sb.from("cefr_diagnostic_tests").select("*").eq("id", test.id).single();
      let draftStatus: string | null = null;
      if (nextDraftId) {
        const { data: dr } = await sb.from("cefr_assessment_drafts").select("status").eq("id", nextDraftId).maybeSingle();
        draftStatus = dr?.status ?? null;
      }
      return respond({
        success: true,
        student_id: stu.id,
        reused_existing_student: reusedExistingStudent,
        diagnostic: staffDiagnosticView(fresh ?? updated, { draft_status: draftStatus }),
      });
    }

    if (action === "staff_approve_placement") {
      if (!test.student_id) {
        return respond({ success: false, error: "Link or create the student record first so the approved level lands on their growth chart" }, 400);
      }
      if (test.status !== "graded" && test.status !== "submitted") {
        return respond({ success: false, error: "This diagnostic test has not been completed yet" }, 400);
      }
      if (
        test.result?.writing_pending === true ||
        (test.status === "submitted" && Array.isArray(test.writing_responses) && test.writing_responses.length > 0)
      ) {
        return respond({ success: false, error: "Band the submitted writing tasks before approving placement" }, 400);
      }
      const chosenLevel = String(body.level || test.result?.level_estimate || test.result?.receptive_level || "").trim();
      if (!(APPROVABLE_LEVELS as readonly string[]).includes(chosenLevel)) {
        return respond({ success: false, error: "Choose a valid CEFR level to approve" }, 400);
      }
      const recClassId = typeof body.recommended_class_id === "string" && body.recommended_class_id.trim()
        ? body.recommended_class_id.trim()
        : test.recommended_class_id ?? null;
      if (recClassId && !(await callerHoldsClass(sb, caller, recClassId))) return notYours();

      const authHeader = req.headers.get("Authorization") ?? "";
      const callerSb = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );

      // Ensure a valid CEFR draft exists for THIS student (creating a fresh one if the previous draft was discarded or relinked).
      const draftId = await ensureDiagnosticDraft(
        sb,
        {
          ...test,
          class_id: recClassId ?? test.class_id ?? null,
          result: test.result ?? { level_estimate: normalizeToBaseCefr(chosenLevel) ?? "A2", receptive_level: normalizeToBaseCefr(chosenLevel) ?? "A2" },
        },
        user.id,
        { preferredLevel: chosenLevel },
      );
      if (!draftId) {
        return respond({ success: false, error: "Could not prepare the CEFR draft for approval" }, 500);
      }

      const { data: draftRow } = await sb
        .from("cefr_assessment_drafts")
        .select("id, student_id, status, approved_level")
        .eq("id", draftId)
        .maybeSingle();

      if (!draftRow || draftRow.student_id !== test.student_id) {
        return respond({ success: false, error: "Could not verify the CEFR draft for this student" }, 500);
      }

      if (draftRow.status === "draft" || (draftRow.status === "approved" && draftRow.approved_level !== chosenLevel)) {
        const { error: appErr } = await callerSb.rpc("approve_cefr_draft", {
          p_draft: draftId,
          p_level: chosenLevel,
        });
        if (appErr) {
          return respond({ success: false, error: appErr.message }, 403);
        }
      } else if (draftRow.status !== "approved") {
        return respond({ success: false, error: `CEFR draft is ${draftRow.status} and could not be approved` }, 409);
      }

      // Verify the level actually landed in public.cefr_assessments before ever marking the diagnostic approved!
      const { data: publishedRow } = await sb
        .from("cefr_assessments")
        .select("id, student_id, level")
        .eq("id", draftId)
        .maybeSingle();
      if (!publishedRow || publishedRow.student_id !== test.student_id || publishedRow.level !== chosenLevel) {
        return respond(
          {
            success: false,
            error: "The CEFR level was not published to the student's growth chart; diagnostic was not marked approved",
          },
          500,
        );
      }

      const now = new Date().toISOString();
      const { data: updated, error: uErr } = await sb
        .from("cefr_diagnostic_tests")
        .update({
          draft_id: draftId,
          approved_level: chosenLevel,
          recommended_class_id: recClassId,
          approved_by: user.id,
          approved_at: now,
          updated_at: now,
        })
        .eq("id", test.id)
        .select("*")
        .single();
      if (uErr) throw uErr;

      // Optionally initialize the student's working CEFR level in Defend My Level if requested (default true when none set).
      if (body.set_working_level !== false) {
        const baseCefr = normalizeToBaseCefr(chosenLevel);
        if (baseCefr) {
          const { data: existingClaim } = await sb
            .from("cefr_level_claims")
            .select("id")
            .eq("student_id", test.student_id)
            .maybeSingle();
          if (!existingClaim || body.overwrite_working_level === true) {
            await sb.from("cefr_level_claims").upsert(
              {
                student_id: test.student_id,
                class_id: recClassId ?? test.class_id ?? null,
                claimed_level: baseCefr,
                set_by: user.id,
                status: "unverified",
                updated_at: now,
              },
              { onConflict: "student_id" },
            );
          }
        }
      }

      return respond({ success: true, diagnostic: staffDiagnosticView(updated, { draft_status: "approved" }) });
    }

    if (action === "staff_regenerate_link") {
      if (test.status === "cancelled") {
        return respond({ success: false, error: "Cancelled diagnostics cannot issue a new link" }, 400);
      }
      const nextToken = randomTokenHex();
      const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
      const nextMode = test.access_mode === "portal" ? "both" : test.access_mode;
      const { data: updated, error: uErr } = await sb
        .from("cefr_diagnostic_tests")
        .update({
          access_mode: nextMode,
          invite_token: nextToken,
          token_expires_at: expiresAt,
          token_revoked_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", test.id)
        .select("*")
        .single();
      if (uErr) throw uErr;
      return respond({ success: true, diagnostic: staffDiagnosticView(updated) });
    }

    if (action === "staff_cancel") {
      if (test.status === "graded" || test.status === "submitted") {
        return respond({ success: false, error: "Completed diagnostics cannot be cancelled — revoke the link instead if needed" }, 400);
      }
      const now = new Date().toISOString();
      const { data: updated, error: uErr } = await sb
        .from("cefr_diagnostic_tests")
        .update({ status: "cancelled", token_revoked_at: now, updated_at: now })
        .eq("id", test.id)
        .select("*")
        .single();
      if (uErr) throw uErr;
      return respond({ success: true, diagnostic: staffDiagnosticView(updated) });
    }

    return respond({ success: false, error: `Unknown action: ${action}` }, 400);
  } catch (error) {
    console.error("cefr-diagnostic error:", error);
    return respond({ success: false, error: (error as Error).message }, 500);
  }
});
