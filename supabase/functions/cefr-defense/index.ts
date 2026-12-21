/**
 * cefr-defense Edge Function
 * ===========================
 * The CEFR Level Defense workflow:
 *
 *   1. A teacher DECLARES a student's working CEFR level (set_level).
 *   2. The AI MINES the platform's existing evidence — transcript speech
 *      metrics, the error log, vocabulary bank, work samples, assessment
 *      history — and judges the claim against CEFR descriptors
 *      (mine_evidence). Verdict + for/against evidence lands on the claim.
 *   3. Or the student DEFENDS the level in an adaptive test
 *      (generate_test / start_test → get_state → answer_item ×N →
 *      submit_writing; the old staged test: submit_stage ×3).
 *
 * THE ADAPTIVE TEST (owner, 5 Dec 2026): computer-adaptive on a question bank,
 * the method behind the GRE, the Duolingo English Test and PTE. Teachers check
 * every question (bank_* actions, Admin > Level Defence > Question bank); each
 * has a difficulty on one Rasch scale, measured again from children's answers
 * (bank_calibrate, and after every test). The test asks one question at a
 * time, re-estimates the ability after each answer, picks the most informative
 * next question, stops when it is sure (12-30 questions), then asks two short
 * writing tasks banded on a CEFR rubric. The engine is _lib/cat-engine.ts and
 * _lib/cat-test.ts (pure; scripts/pgtest/defend-cat-engine.test.mjs), the
 * bank _lib/defense-bank.ts (migration 20261205150000). The level comes from
 * the arithmetic; the model only bands the writing (and writes the staff
 * rationale), and writing caps the level at one above its band.
 * Until the bank holds enough checked questions (CAT_READY), or before the
 * migration, a test is the old staged one below, unchanged.
 *
 * The old staged design — multistage adaptive (MST), the format behind Linguaskill /
 * the Oxford Placement Test, chosen over item-by-item CAT because each stage
 * is a coherent, reviewable set and routing is transparent:
 *   Stage 1 "locator":    8 MCQ at the claimed level (grammar/vocab/reading).
 *   Stage 2 "routing":    8 MCQ one level up (≥75%), down (≤37.5%), or same.
 *   Stage 3 "performance": 2 short writing tasks + 4 confirmation MCQ at the
 *                          routed level; writing is graded against CEFR
 *                          writing descriptors.
 *   Result: synthesis of accuracy-at-level + writing bands → level estimate,
 *   defended = estimate reaches the claimed level. The estimate (and the
 *   evidence audit's recommended level) is saved as a staff-only DRAFT in
 *   cefr_assessment_drafts; it reaches the growth chart, the child and the
 *   family only when a teacher approves it (approve_cefr_draft, migration
 *   20261117151000). saveDraft below is the only write of a CEFR point here.
 *
 * What a child sees (privacy follow-ups round 2): only the teacher's level and
 * progress. get_state and submit_stage give a non-staff caller no AI verdict
 * - no estimate, no defended / not defended, no rationale, no evidence audit,
 * not even the routed stage level or the stage score - just "submitted, your
 * teacher will review it", and the level a teacher APPROVED once there is one
 * (a published level_defense_test point). Staff see everything. The child's
 * direct SELECT on cefr_level_claims is gone (20261117152000).
 *
 * Spend gate: requireSpender first (any signed-in role - the child takes the
 * test, staff run the rest; 60 calls per account per 10 minutes, get_state
 * included), and the three actions that call OpenAI (mine_evidence,
 * generate_test, submit_stage) share a tighter 20 per 10 minutes. A whole
 * test is 4 OpenAI calls (generate + 3 stages); 20 is five tests or audits in
 * ten minutes for one teacher, and a child needs 3. That limit is counted
 * just before the OpenAI call, after the action's own checks, so a refused
 * call ("Already graded", not your child) costs nothing (review N-4).
 *
 * After the test, the child's status moves on when a teacher acts (review
 * N-3): 'reviewed' with the approved level, 'reviewed' with none when the
 * teacher discarded the draft, 'set_by_teacher' when the teacher set a level
 * of their own afterwards (set_level, or a manual point - shown).
 *
 * Anti-cheat: generated items (with answer keys) live only in the
 * `stages` JSONB, which students cannot SELECT (no RLS policy). This
 * function serves SANITIZED items and grades server-side.
 *
 * The whole case (28 Nov 2026): the audit reads everything learnt here and
 * the child's STANDARDIZED results (loadEvidence); get_state sends staff the
 * facts, the standardized results and the combined case (_lib/level-defense-
 * case.ts), and a child the facts and standardized results only. Staff open
 * a child's defence (set_defense, Admin > Level Defence); while it is open
 * the child starts the test themselves (start_test).
 *
 * Input:  { action, ...params } — see handlers.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { safeParseJson } from "../_lib/text.ts";
import { callerHoldsClass, callerHoldsStudent } from "../_lib/auth.ts";
import { requireSpender, SIGNED_IN_ROLES, type SpendGate } from "../_lib/ai-gate.ts";
import { checkRateLimit, rateLimitResponse } from "../_lib/rate-limit.ts";
import { buildPortfolio, combineCase, portfolioLines, type Portfolio } from "../_lib/level-defense-case.ts";
import { capByWriting, writingBandOf, type CatLevel } from "../_lib/cat-engine.ts";
import {
  advance, bankReady, childProgress, receptiveResult, recordAnswer, StaleAnswer, startState, type CatState,
} from "../_lib/cat-test.ts";
import {
  cleanItem, itemRow, liveByLevel, loadBank, LIVE_BEFORE_PRETEST, pickWritingTasks, recalibrate, seenBy,
} from "../_lib/defense-bank.ts";
import {
  clearItemAudio, ensureItemAudio, scriptAudioHash, signDefenseAudioUrls, ttsEnvFromDeno,
} from "../_lib/defense-audio.ts";
import { pushFirebaseLive } from "../_lib/firebase-rtdb.ts";

// 400: the adaptive test sends one call per question (up to 33 with the
// unscored ones), live proctoring heartbeats (~3/min) and integrity alerts.
// The OpenAI actions keep their own, tighter limit (SPEND).
const GATE: SpendGate = { name: "cefr-defense", roles: SIGNED_IN_ROLES, limit: 400, windowMs: 10 * 60_000 };
/** The actions that call OpenAI / TTS, per account. */
const SPEND = { limit: 20, windowMs: 10 * 60_000 };
const SPENDING_ACTIONS = new Set([
  "mine_evidence", "generate_test", "start_test", "submit_stage", "submit_writing", "bank_draft", "bank_generate_audio",
]);
/** At most this many children in one bulk change. */
const BULK_LIMIT = 2000;
const CHILD_SUBMITTED = "Submitted - your teacher will review your test.";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const LEVELS = ["Pre-A1", "A1", "A2", "B1", "B2", "C1"] as const;
type Level = (typeof LEVELS)[number];

const levelIdx = (l: string) => LEVELS.indexOf(l as Level);
const clampLevel = (i: number) => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, i))];

/** Compact CEFR descriptor reference used by every prompt — keeps item
 *  writing and grading anchored to the standard instead of vibes. */
const CEFR_DESCRIPTORS = `
CEFR REFERENCE (Council of Europe global scale, compressed):
- Pre-A1: isolated words, memorised classroom phrases, names/numbers.
- A1: very basic everyday phrases; present simple; personal information; can interact if the other person talks slowly.
- A2: sentences on routine matters (family, shopping, school); simple past & going-to future; basic connectors (and/but/because); short simple descriptions.
- B1: connected discourse on familiar topics; opinions with brief reasons; narratives; most situations while travelling; comparatives, conditionals 1, present perfect.
- B2: clear detailed text on a wide range of subjects; argues pros and cons; interacts fluently; passive voice, conditionals 2-3, reported speech, hedging.
- C1: flexible, effective language for social and academic purposes; implicit meaning; well-structured complex text; wide idiomatic range.
`.trim();

/**
 * Writing tasks for the adaptive test while the bank holds no checked ones
 * at a level. Fixed and written by the school, so every child at a level
 * meets the same task (a model inventing one per child is what the bank
 * replaced).
 */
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

const OPENAI_TIMEOUT_MS = 90_000;

import { getProviderApiKey, providerSecretName, recordLlmUsage, resolveTaskConfig, runLlmJson } from "../_lib/llm-router.ts";

async function openaiJson(key: string, body: Record<string, unknown>, label: string): Promise<any> {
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
      defaults: {
        provider: "openai",
        modelId: String(body.model || "gpt-4o"),
        mode: "balanced",
      },
      system: sys,
      messages: turns.length ? turns : [{ role: "user", content: "Proceed." }],
      maxTokens: Number(body.max_tokens) > 0 ? Number(body.max_tokens) : 3500,
      temperature: typeof body.temperature === "number" ? body.temperature : 0.3,
      timeoutMs: OPENAI_TIMEOUT_MS,
    });
    return routed.data;
  }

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

/** Generate one MST stage: MCQ items (and writing tasks for stage 3). */
async function generateStage(
  key: string,
  stageNo: number,
  level: string,
  studentAge: number | null,
  priorPrompts: string[],
): Promise<any> {
  const isPerformance = stageNo === 3;
  const parsed = await openaiJson(key, {
    model: "gpt-4o",
    temperature: 0.6,
    max_tokens: 3500,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          `You write CEFR-aligned English test items for a placement/defense test at level ${level}. ` +
          `The test taker is a Vietnamese young learner${studentAge ? ` around ${studentAge} years old` : ""} — ` +
          "use age-appropriate, culturally neutral topics (school, friends, hobbies, animals, travel, food).\n\n" +
          CEFR_DESCRIPTORS +
          "\n\nRULES:\n" +
          `1. Every item must genuinely discriminate AT ${level}: a solid ${level} learner answers it correctly; ` +
          "a learner one level below usually cannot. Anchor each item to a specific descriptor.\n" +
          "2. MCQ: exactly 4 options, ONE unambiguously correct, distractors are plausible errors a learner " +
          "at the level below would make. No trick questions, no obscure trivia, no culture-bound knowledge.\n" +
          "3. Mix skills: grammar in context, vocabulary in context, and short reading comprehension " +
          "(a 2-4 sentence passage with a question). Reading passages must be self-contained.\n" +
          "4. Do NOT reuse or trivially rephrase these earlier prompts:\n" +
          (priorPrompts.length ? priorPrompts.map((p) => `- ${p}`).join("\n") : "(none)") +
          "\n\nReturn JSON: {\"items\": [" +
          '{"id": string (short unique), "type": "mcq", "skill": "grammar"|"vocabulary"|"reading", ' +
          '"descriptor": string (the CEFR descriptor this probes), "passage": string|null, ' +
          '"prompt": string, "options": [string,string,string,string], "correct_index": 0-3, ' +
          '"explanation": string (why the answer is right — shown AFTER grading)}' +
          (isPerformance
            ? '], "writing_tasks": [{"id": string, "prompt": string (a short writing task appropriate at ' +
              `${level}: e.g. a few sentences/short paragraph; state the expected length), ` +
              '"descriptor": string}]'
            : "]") +
          "}.\n" +
          `Produce exactly ${isPerformance ? "4 MCQ items and 2 writing_tasks" : "8 MCQ items"}.`,
      },
      { role: "user", content: `Generate stage ${stageNo} at ${level}.` },
    ],
  }, `stage-${stageNo} generation`);

  const items = (Array.isArray(parsed.items) ? parsed.items : [])
    .filter((it: any) => it?.prompt && Array.isArray(it.options) && it.options.length === 4 &&
      Number.isInteger(it.correct_index) && it.correct_index >= 0 && it.correct_index <= 3)
    .map((it: any, i: number) => ({ ...it, id: String(it.id || `s${stageNo}q${i}`), type: "mcq" }));
  const writing = isPerformance
    ? (Array.isArray(parsed.writing_tasks) ? parsed.writing_tasks : [])
        .filter((w: any) => w?.prompt)
        .map((w: any, i: number) => ({ ...w, id: String(w.id || `s${stageNo}w${i}`), type: "writing" }))
        .slice(0, 2)
    : [];
  if (items.length < (isPerformance ? 3 : 6)) {
    throw new Error(`stage ${stageNo} generation produced too few valid items`);
  }
  return { stage: stageNo, level, items, writing_tasks: writing };
}

/** Strip answer keys before anything leaves the server. */
function sanitizeStage(stage: any) {
  if (!stage) return null;
  return {
    stage: stage.stage,
    level: stage.level,
    items: (stage.items || []).map((it: any) => ({
      id: it.id, type: it.type, skill: it.skill, passage: it.passage ?? null,
      prompt: it.prompt, options: it.options,
    })),
    writing_tasks: (stage.writing_tasks || []).map((w: any) => ({
      id: w.id, type: "writing", prompt: w.prompt,
    })),
  };
}

/** A model's CEFR point, as a staff-only draft for a teacher to approve.
 *  Never a cefr_assessments row: families read that table (and the database
 *  refuses a model-made row there). A failed save loses the draft and
 *  shares nothing. */
async function saveDraft(sb: any, row: {
  student_id: string; class_id: string | null; source: "level_defense_evidence" | "level_defense_test";
  source_id: string | null; level: string; confidence: unknown; evidence: unknown; requested_by: string;
}): Promise<string | null> {
  const { data, error } = await sb
    .from("cefr_assessment_drafts")
    .insert({
      student_id: row.student_id,
      class_id: row.class_id,
      source: row.source,
      source_id: row.source_id,
      level: row.level,
      level_score: levelIdx(row.level),
      confidence: typeof row.confidence === "number" ? row.confidence : null,
      evidence: String(row.evidence || "").slice(0, 1000),
      requested_by: row.requested_by,
    })
    .select("id")
    .single();
  if (error) {
    console.error(`cefr-defense: CEFR draft (${row.source}) not saved:`, error.message);
    return null;
  }
  return data?.id ?? null;
}

const stripHtml = (s: unknown) => String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const rowsOf = (r: { data: any; error: any }, what: string): any[] => {
  if (r.error) console.error(`cefr-defense: ${what} not read:`, r.error.message);
  return Array.isArray(r.data) ? r.data : [];
};

/**
 * Everything the school holds about a child's English (28 Nov 2026): the
 * facts (`portfolio`, no model output, safe for the child), the standardized
 * results and approved levels the case weighs, and - for the audit prompt
 * only - the teachers' own words (skill comments, homework feedback, exam
 * reports, approved video feedback, lesson-report parts, work notes).
 * A table that cannot be read is left out and logged, never fatal.
 */
async function loadEvidence(sb: any, studentId: string) {
  const since = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
  const q = await Promise.all([
    sb.from("attendance").select("status, sessions!inner(status, date)").eq("student_id", studentId).limit(2000),
    sb.from("homework_submissions").select("status, grade, graded_at, teacher_feedback, submitted_at")
      .eq("student_id", studentId).order("submitted_at", { ascending: false }).limit(300),
    sb.from("skill_assessments").select("skill, score, date, teacher_comment")
      .eq("student_id", studentId).gte("date", since).order("date", { ascending: false }).limit(500),
    sb.from("video_submissions").select("id, status, video_analyses(final_score, final_grade, final_feedback_parent, approved_at)")
      .eq("student_id", studentId).eq("status", "approved").limit(50),
    sb.from("student_vocabulary_entries").select("word, mastery_level, cefr")
      .eq("student_id", studentId).order("created_at", { ascending: false }).limit(1000),
    sb.from("srs_cards").select("id", { count: "exact", head: true }).eq("student_id", studentId),
    sb.from("student_error_log").select("error_text, corrected_text, error_type, created_at")
      .eq("student_id", studentId).order("created_at", { ascending: false }).limit(30),
    sb.from("student_error_log").select("id", { count: "exact", head: true }).eq("student_id", studentId),
    sb.from("lesson_report_students").select("part").eq("student_id", studentId).limit(20),
    sb.from("exam_reports").select("title, exam_date, content_html")
      .eq("student_id", studentId).order("exam_date", { ascending: false }).limit(6),
    sb.from("student_standardized_tests").select("id, test_name, test_date, overall_score, score_label, skill_scores, cefr_level, certificate_ref, notes")
      .eq("student_id", studentId).order("test_date", { ascending: false }).limit(20),
    sb.from("cefr_assessments").select("level, source, assessed_at")
      .eq("student_id", studentId).order("assessed_at", { ascending: false }).limit(20),
    sb.from("student_work").select("teacher_notes, approved_at")
      .eq("student_id", studentId).not("approved_at", "is", null).not("teacher_notes", "is", null)
      .order("approved_at", { ascending: false }).limit(10),
    sb.from("transcript_speaker_metrics")
      .select("word_count, distinct_words, questions_asked, cefr_estimate, contribution, created_at")
      .eq("student_id", studentId).order("created_at", { ascending: false }).limit(10),
  ]);
  const [att, hw, skills, vids, vocab, srs, errs, errCount, lrs, exams, std, points, work, metrics] = q;
  const attendance = rowsOf(att, "attendance").filter((a: any) => a.sessions?.status !== "Canceled");
  const videos = rowsOf(vids, "videos").flatMap((v: any) =>
    (Array.isArray(v.video_analyses) ? v.video_analyses : v.video_analyses ? [v.video_analyses] : []));
  const standardized = rowsOf(std, "standardized tests");
  // Points on the growth chart are published: a teacher made or approved each.
  const approvedPoints = rowsOf(points, "cefr points");
  const examRows = rowsOf(exams, "exam reports");
  const portfolio: Portfolio = buildPortfolio({
    attendance,
    homework: rowsOf(hw, "homework"),
    skills: rowsOf(skills, "skill scores"),
    videos,
    vocabulary: rowsOf(vocab, "vocabulary"),
    srsCards: srs.count ?? 0,
    errors: errCount.count ?? 0,
    lessonReports: rowsOf(lrs, "lesson reports").length,
    examReports: examRows,
    standardized,
    approvedPoints,
  });

  const quote = (s: unknown, n: number) => stripHtml(s).slice(0, n);
  const teacherWords = [
    ...rowsOf(skills, "skill scores").filter((s: any) => s.teacher_comment).slice(0, 12)
      .map((s: any) => `- [${s.skill} ${s.score}, ${s.date}] ${quote(s.teacher_comment, 160)}`),
    ...rowsOf(hw, "homework").filter((h: any) => h.teacher_feedback).slice(0, 8)
      .map((h: any) => `- [homework ${h.grade ?? ""}] ${quote(h.teacher_feedback, 160)}`),
    ...videos.filter((v: any) => v.final_feedback_parent).slice(0, 4)
      .map((v: any) => `- [video ${v.final_score ?? ""}/100] ${quote(v.final_feedback_parent, 200)}`),
    ...rowsOf(work, "student work").slice(0, 5).map((w: any) => `- [class work] ${quote(w.teacher_notes, 160)}`),
    ...rowsOf(lrs, "lesson reports").slice(0, 6).map((l: any) => `- [lesson report] ${quote(JSON.stringify(l.part), 220)}`),
  ];
  const dossierParts = [
    ...portfolioLines(portfolio),
    standardized.length
      ? `Standardized test detail:\n${standardized.map((t: any) =>
          `- ${t.test_name} on ${t.test_date}: CEFR ${t.cefr_level}${t.score_label ? `, ${t.score_label}` : ""}${t.overall_score != null ? `, overall ${t.overall_score}` : ""}` +
          `${t.skill_scores && Object.keys(t.skill_scores).length ? `, skills ${JSON.stringify(t.skill_scores)}` : ""}${t.notes ? ` (${quote(t.notes, 120)})` : ""}`).join("\n")}`
      : "",
    examRows.length
      ? `School exam reports (teacher-written):\n${examRows.map((e: any) => `- ${e.title}${e.exam_date ? ` (${e.exam_date})` : ""}: ${quote(e.content_html, 400)}`).join("\n")}`
      : "",
    teacherWords.length ? `Teachers' own words about the child:\n${teacherWords.join("\n")}` : "",
    rowsOf(metrics, "speech metrics").length
      ? `Recent lesson speech metrics:\n${rowsOf(metrics, "speech metrics")
          .map((m: any) => `- ${String(m.created_at).slice(0, 10)}: ${m.word_count} words, ${m.distinct_words} distinct, ${m.questions_asked} questions, AI est. ${m.cefr_estimate || "?"}. ${m.contribution ? String(m.contribution).slice(0, 150) : ""}`)
          .join("\n")}`
      : "No transcript speech data yet.",
    rowsOf(errs, "errors").length
      ? `Recent logged errors (verbatim -> correction):\n${rowsOf(errs, "errors")
          .map((e: any) => `- [${e.error_type}] "${String(e.error_text).slice(0, 100)}" -> "${String(e.corrected_text).slice(0, 100)}"`)
          .join("\n")}`
      : "No logged errors.",
    `Recent vocabulary: ${rowsOf(vocab, "vocabulary").slice(0, 40).map((v: any) => v.word).join(", ") || "none"}`,
    approvedPoints.length
      ? `Growth-chart history: ${approvedPoints.map((h: any) => `${h.level} (${h.source}, ${String(h.assessed_at).slice(0, 10)})`).join("; ")}`
      : "",
  ].filter(Boolean);
  return { portfolio, standardized, approvedPoints, dossierParts };
}

/** The combined case for staff, from what is held now. */
function caseFor(claim: any, ev: { standardized: any[]; approvedPoints: any[] }, tests: any[]) {
  const graded = (tests || []).find((t: any) => t.status === "graded" && t.result?.level_estimate);
  return combineCase({
    claimed: claim.claimed_level,
    standardized: ev.standardized,
    approvedPoints: ev.approvedPoints.filter((p: any) => p.source !== "transcript"),
    testEstimate: graded ? { level: graded.result.level_estimate, date: String(graded.updated_at || graded.created_at).slice(0, 10) } : null,
    auditLevel: claim.evidence?.recommended_level && claim.evidence?.verdict !== "insufficient_evidence"
      ? { level: claim.evidence.recommended_level, date: claim.evidence_checked_at ? String(claim.evidence_checked_at).slice(0, 10) : null }
      : null,
  });
}

/** The child's own view of a standardized result: what the score report says. */
const childStandardized = (rows: any[]) =>
  rows.map((t: any) => ({ test_name: t.test_name, test_date: t.test_date, cefr_level: t.cefr_level, score_label: t.score_label }));

// ---- the adaptive test, as each side sees it ----------------------------------

/** The questions a set of running adaptive tests needs on screen: the one being asked, the writing tasks. */
async function itemsFor(sb: any, tests: any[]): Promise<Map<string, any>> {
  const activeMcqIds = new Set<string>();
  const ids = new Set<string>();
  for (const t of tests || []) {
    const st: CatState | null = t.engine === "cat" ? t.cat_state : null;
    if (!st || t.status === "graded") continue;
    if (st.next?.item_id) {
      ids.add(st.next.item_id);
      activeMcqIds.add(st.next.item_id);
    }
    for (const w of st.writing_item_ids || []) ids.add(w);
  }
  if (!ids.size) return new Map();
  const { data, error } = await sb.from("defense_items").select("*").in("id", [...ids]);
  if (error) console.error("cefr-defense: questions not read:", error.message);
  const rows = (data || []) as any[];
  // Lazily generate and cache the MP3 audio for any active listening item that lacks up-to-date audio.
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
      console.warn("cefr-defense: listening audio not generated:", e instanceof Error ? e.message : e);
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
  id: it.id, type: "mcq", skill: it.skill, passage: it.passage ?? null,
  audio_script: it.skill === "listening" ? it.audio_script : null,
  audio_url: it.skill === "listening" ? (it.audio_url ?? null) : null,
  prompt: it.prompt, options: it.options,
});

function writingTasksOf(st: CatState, items: Map<string, any>) {
  const fromBank = (st.writing_item_ids || []).map((id) => items.get(id)).filter(Boolean)
    .map((w: any) => ({ id: w.id, type: "writing", prompt: w.prompt, expected_words: w.expected_words ?? null }));
  const generated = (st.generated_writing || []).map((w) => ({ id: w.id, type: "writing", prompt: w.prompt, expected_words: w.expected_words }));
  return [...fromBank, ...generated];
}

function catWords(test: any): number {
  const responses: any[] = Array.isArray(test.responses) ? test.responses : [];
  return responses.flatMap((r: any) => (Array.isArray(r.writing) ? r.writing : []))
    .reduce((n: number, w: any) => n + String(w?.text || "").trim().split(/\s+/).filter(Boolean).length, 0);
}

/** A child's view of an adaptive test: the question to answer and how many they answered. Never how they did. */
function childCatTest(test: any, items: Map<string, any>) {
  const st: CatState | null = test.cat_state ?? null;
  const graded = test.status === "graded";
  const prog = st ? childProgress(st) : { answered: 0, phase: "mcq" as const };
  const next = !graded && st?.phase === "mcq" && st.next ? items.get(st.next.item_id) : null;
  const responses: any[] = Array.isArray(test.responses) ? test.responses : [];
  return {
    id: test.id,
    status: test.status,
    engine: "cat",
    target_level: test.target_level,
    current_stage: null,
    total_stages: null,
    active_stage: null,
    answered: prog.answered,
    phase: graded ? "done" : prog.phase,
    active_item: next ? childItem(next) : null,
    writing_tasks: !graded && st?.phase === "writing" ? writingTasksOf(st, items) : [],
    result: null,
    submitted: graded,
    created_at: test.created_at,
    summary: graded
      ? {
          engine: "cat",
          stages: [],
          answered: prog.answered,
          correct: null,
          total: prog.answered,
          words_written: catWords(test),
          submitted_at: responses[responses.length - 1]?.submitted_at ?? test.updated_at ?? null,
        }
      : null,
  };
}

/** Staff see the running estimate and the full result. */
function staffCatTest(test: any) {
  const st: CatState | null = test.cat_state ?? null;
  return {
    id: test.id,
    status: test.status,
    engine: "cat",
    target_level: test.target_level,
    current_stage: null,
    total_stages: null,
    active_stage: null,
    answered: st?.asked?.length ?? 0,
    phase: test.status === "graded" ? "done" : st?.phase ?? "mcq",
    running: st && test.status !== "graded" ? { theta: st.theta, sem: st.sem, level_probs: st.level_probs } : null,
    result: test.result ?? null,
    created_at: test.created_at,
  };
}

/** A child's view of a test: progress only. No result, no routed level. */
function childTest(test: any, items: Map<string, any> = new Map()) {
  if (test.engine === "cat") return childCatTest(test, items);
  const stages = Array.isArray(test.stages) ? test.stages : [];
  const active = test.status === "graded" ? null : sanitizeStage(stages[test.current_stage - 1]);
  if (active) delete (active as any).level;
  return {
    id: test.id,
    status: test.status,
    target_level: test.target_level,     // the teacher's level
    current_stage: test.current_stage,
    total_stages: 3,
    active_stage: active,
    result: null,
    submitted: test.status === "graded",
    created_at: test.created_at,
    // What the child did, counted, never judged: right answers per stage
    // (graded by the key, not a model) and words written. No stage level,
    // no estimate, no verdict.
    summary: test.status === "graded" ? childSummary(test) : null,
  };
}

function childSummary(test: any) {
  const responses: any[] = Array.isArray(test.responses) ? test.responses : [];
  const stages = responses.map((r: any) => {
    const mcq: any[] = Array.isArray(r.mcq) ? r.mcq : [];
    const writing: any[] = Array.isArray(r.writing) ? r.writing : [];
    return {
      stage: Number(r.stage) || null,
      correct: mcq.filter((m) => m?.correct === true).length,
      total: mcq.length,
      writing_tasks: writing.length,
      words_written: writing.reduce((n, w) => n + String(w?.text || "").trim().split(/\s+/).filter(Boolean).length, 0),
    };
  });
  const last = responses[responses.length - 1];
  return {
    stages,
    correct: stages.reduce((n, x) => n + x.correct, 0),
    total: stages.reduce((n, x) => n + x.total, 0),
    words_written: stages.reduce((n, x) => n + x.words_written, 0),
    submitted_at: last?.submitted_at ?? test.updated_at ?? null,
  };
}

/** A child's view of the claim status: never an AI verdict. */
function childClaimStatus(tests: any[], seen: { approved: boolean; setByTeacher: boolean; discarded: boolean }): string {
  if (tests.some((t) => t.status !== "graded")) return "test_assigned";
  if (seen.approved) return "reviewed";
  if (seen.setByTeacher) return "set_by_teacher";
  if (seen.discarded) return "reviewed";
  if (tests.some((t) => t.status === "graded")) return "submitted";
  return "set_by_teacher";
}

function sanitizeTest(test: any) {
  if (test.engine === "cat") return staffCatTest(test);
  const stages = Array.isArray(test.stages) ? test.stages : [];
  return {
    id: test.id,
    status: test.status,
    target_level: test.target_level,
    current_stage: test.current_stage,
    total_stages: 3,
    active_stage: test.status === "graded" ? null : sanitizeStage(stages[test.current_stage - 1]),
    result: test.result ?? null,
    created_at: test.created_at,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  // The spend gate comes first: a real session with a role, and a
  // per-account limit, before the body or any row is read.
  const spender = await requireSpender(req, corsHeaders, GATE);
  if (spender instanceof Response) return spender;

  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    const user = { id: spender.userId };
    const roles = spender.roles;
    const isStaff = roles.has("admin") || roles.has("teacher");
    // A teacher acts only on children of their own classes (audit F-04):
    // the role alone let any teacher or TA set a level, send a child's error
    // log, vocabulary and date of birth to OpenAI, or set a test, for ANY
    // student id. Same predicate as the students row policy
    // (can_view_student_in_class); admins pass. Fails closed.
    const caller = spender;
    const staffHolds = async (studentId: string): Promise<boolean> =>
      isStaff && !!studentId && (await callerHoldsStudent(sb, caller, studentId));
    const notYours = () => respond({ success: false, error: "That child is not in one of your classes" }, 403);

    const defenseCfg = await resolveTaskConfig("cefr-defense", { provider: "openai", modelId: "gpt-4o", mode: "balanced" });
    const key = Deno.env.get("OPENAI_API_KEY") || getProviderApiKey(defenseCfg.provider) || "";
    if (!key) return respond({ success: false, error: `${providerSecretName(defenseCfg.provider)} is not configured` }, 500);

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    // The OpenAI actions' own limit, counted right before the model call.
    const overSpend = (): Response | null => {
      if (!SPENDING_ACTIONS.has(action)) return null;
      const rl = checkRateLimit(`cefr-defense:spend:${user.id}`, SPEND.limit, SPEND.windowMs, "user");
      return rl.limited ? rateLimitResponse(rl.resetAt, corsHeaders) : null;
    };

    /** The class of the child's current enrolment (the earliest-started), or null. */
    const currentClass = async (studentId: string): Promise<string | null> => {
      const { data } = await sb.from("enrollments").select("class_id, start_date")
        .eq("student_id", studentId).is("end_date", null).order("start_date", { ascending: true }).limit(1);
      return data?.[0]?.class_id ?? null;
    };

    /**
     * The adaptive test when the bank is ready for this level; null otherwise
     * (bank too small, or the migration not live), and the staged test runs.
     */
    const assignCatTest = async (claim: any, studentId: string) => {
      const bank = await loadBank(sb);
      if (!bank || !bankReady(liveByLevel(bank), claim.claimed_level)) return null;
      const seen = await seenBy(sb, studentId);
      const state = advance(startState(claim.claimed_level as CatLevel, Math.random), bank, seen, Math.random);
      const { data: test, error } = await sb
        .from("cefr_defense_tests")
        .insert({
          claim_id: claim.id,
          student_id: studentId,
          class_id: claim.class_id,
          target_level: claim.claimed_level,
          status: "assigned",
          current_stage: 1,
          stages: [],
          responses: [],
          engine: "cat",
          cat_state: state,
          created_by: user.id,
        })
        .select("*").single();
      if (error) throw error;
      await sb.from("cefr_level_claims")
        .update({ status: "test_assigned", updated_at: new Date().toISOString() })
        .eq("id", claim.id);
      return test;
    };

    /** Build stage 1 at the claimed level and assign the test. */
    const assignTest = async (claim: any, studentId: string) => {
      const cat = await assignCatTest(claim, studentId);
      if (cat) return cat;
      const { data: studentRow } = await sb
        .from("students").select("date_of_birth").eq("id", studentId).maybeSingle();
      const age = studentRow?.date_of_birth
        ? Math.floor((Date.now() - new Date(studentRow.date_of_birth).getTime()) / 31_557_600_000)
        : null;
      const stage1 = await generateStage(key, 1, claim.claimed_level, age, []);
      const { data: test, error } = await sb
        .from("cefr_defense_tests")
        .insert({
          claim_id: claim.id,
          student_id: studentId,
          class_id: claim.class_id,
          target_level: claim.claimed_level,
          status: "assigned",
          current_stage: 1,
          stages: [stage1],
          responses: [],
          created_by: user.id,
        })
        .select("*").single();
      if (error) throw error;
      await sb.from("cefr_level_claims")
        .update({ status: "test_assigned", updated_at: new Date().toISOString() })
        .eq("id", claim.id);
      return test;
    };

    /** Once the questions end: the writing tasks, from the bank at the measured level, else the built-in ones. */
    const withWritingTasks = async (st: CatState): Promise<CatState> => {
      if (st.writing_item_ids.length || st.generated_writing?.length) return st;
      const level = receptiveResult(st).receptive_level;
      const picked = await pickWritingTasks(sb, level);
      if (picked.length) return { ...st, writing_item_ids: picked.map((p) => p.id) };
      return { ...st, generated_writing: BUILT_IN_WRITING[level].map((w, i) => ({ id: `builtin-${level}-${i + 1}`, prompt: w.prompt, expected_words: w.words })) };
    };

    // Resolve the acting student (for student-initiated actions).
    const { data: ownStudent } = await sb
      .from("students").select("id, full_name, date_of_birth")
      .eq("linked_user_id", user.id).maybeSingle();

    // ── set_level ────────────────────────────────────────────────────────
    if (action === "set_level") {
      if (!isStaff) return respond({ success: false, error: "Teachers/admins only" }, 403);
      const studentId = String(body.student_id || "");
      const level = String(body.level || "");
      if (!studentId || !LEVELS.includes(level as Level)) {
        return respond({ success: false, error: "student_id and a valid level are required" }, 400);
      }
      if (!(await staffHolds(studentId))) return notYours();
      if (body.class_id && !(await callerHoldsClass(sb, caller, String(body.class_id)))) return notYours();
      const { data: claim, error } = await sb
        .from("cefr_level_claims")
        .upsert(
          {
            student_id: studentId,
            class_id: body.class_id || (await currentClass(studentId)),
            claimed_level: level,
            set_by: user.id,
            status: "unverified",
            evidence: null,
            evidence_checked_at: null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "student_id" },
        )
        .select("*").single();
      if (error) throw error;
      return respond({ success: true, claim });
    }

    // ── mine_evidence ────────────────────────────────────────────────────
    if (action === "mine_evidence") {
      if (!isStaff) return respond({ success: false, error: "Teachers/admins only" }, 403);
      const studentId = String(body.student_id || "");
      if (!(await staffHolds(studentId))) return notYours();
      const { data: claim } = await sb
        .from("cefr_level_claims").select("*").eq("student_id", studentId).maybeSingle();
      if (!claim) return respond({ success: false, error: "Set a level first" }, 404);
      { const limited = overSpend(); if (limited) return limited; }

      const [ev, { data: studentRow }] = await Promise.all([
        loadEvidence(sb, studentId),
        sb.from("students").select("full_name, date_of_birth").eq("id", studentId).maybeSingle(),
      ]);
      const { data: profileRow } = await sb.from("student_learning_profiles")
        .select("journey_summary").eq("student_id", studentId).maybeSingle();

      const dossier = [
        `CLAIMED LEVEL: ${claim.claimed_level}`,
        `Student: ${studentRow?.full_name || "unknown"}${studentRow?.date_of_birth ? `, born ${studentRow.date_of_birth}` : ""}`,
        ...ev.dossierParts,
        profileRow?.journey_summary ? `Learning journey summary: ${String(profileRow.journey_summary).slice(0, 800)}` : "",
      ].filter(Boolean).join("\n\n").slice(0, 14000);

      const verdict = await openaiJson(key, {
        model: "gpt-4o",
        temperature: 0.2,
        max_tokens: 2500,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are a CEFR assessment specialist auditing a teacher's claimed level for a young " +
              "English learner against the school's collected evidence.\n\n" +
              CEFR_DESCRIPTORS +
              "\n\nRULES:\n" +
              "1. Judge ONLY from the evidence given — quote it. Never invent examples.\n" +
              "2. A STANDARDIZED test result (official score report, recorded by staff) is the strongest single " +
              "evidence when it is recent (under 18 months); then teacher-approved levels and the teachers' own words; " +
              "then production evidence (their actual utterances/errors); then counts; earlier AI estimates last.\n" +
              "3. Distinguish 'not enough evidence' from 'evidence contradicts the claim'.\n" +
              "4. Errors are informative both ways: an A2 learner attempting B1 structures (even with " +
              "slips) is evidence FOR growth; fossilized basic errors are evidence AGAINST a high claim.\n\n" +
              'Return JSON: {"verdict": "supported"|"partially_supported"|"not_supported"|"insufficient_evidence", ' +
              '"confidence": number 0-1, ' +
              '"recommended_level": one of ' + JSON.stringify(LEVELS) + ", " +
              '"evidence_for": [{"point": string, "source": string (which dataset it came from)}], ' +
              '"evidence_against": [{"point": string, "source": string}], ' +
              '"rationale": string (3-5 sentences, parent-readable), ' +
              '"suggest_defense_test": boolean (true when a test would settle it)}',
          },
          { role: "user", content: dossier },
        ],
      }, "evidence verdict");

      const status =
        verdict.verdict === "supported" ? "supported"
        : verdict.verdict === "partially_supported" ? "partially_supported"
        : verdict.verdict === "not_supported" ? "not_supported"
        : "unverified";

      await sb.from("cefr_level_claims")
        .update({ evidence: verdict, evidence_checked_at: new Date().toISOString(), status, updated_at: new Date().toISOString() })
        .eq("id", claim.id);
      // The facts and the case go in the columns 20261128200000 adds; before
      // that migration this write fails on its own and changes nothing else.
      {
        const { data: testsNow } = await sb.from("cefr_defense_tests").select("status, result, updated_at, created_at")
          .eq("student_id", studentId).order("created_at", { ascending: false }).limit(3);
        const theCase = caseFor({ ...claim, evidence: verdict, evidence_checked_at: new Date().toISOString() }, ev, testsNow || []);
        const { error: pErr } = await sb.from("cefr_level_claims")
          .update({ portfolio: ev.portfolio, case_summary: theCase }).eq("id", claim.id);
        if (pErr) console.error("cefr-defense: portfolio not saved:", pErr.message);
      }

      // A conclusive audit drafts a growth-chart point for a teacher to approve.
      let cefrDraftId: string | null = null;
      if (verdict.recommended_level && LEVELS.includes(verdict.recommended_level) && verdict.verdict !== "insufficient_evidence") {
        cefrDraftId = await saveDraft(sb, {
          student_id: studentId,
          class_id: claim.class_id,
          source: "level_defense_evidence",
          source_id: claim.id,
          level: verdict.recommended_level,
          confidence: verdict.confidence,
          evidence: verdict.rationale,
          requested_by: user.id,
        });
      }

      return respond({ success: true, verdict, status, cefr_draft_id: cefrDraftId });
    }

    // ── generate_test ────────────────────────────────────────────────────
    if (action === "generate_test") {
      if (!isStaff) return respond({ success: false, error: "Teachers/admins only" }, 403);
      const studentId = String(body.student_id || "");
      if (!(await staffHolds(studentId))) return notYours();
      const { data: claim } = await sb
        .from("cefr_level_claims").select("*").eq("student_id", studentId).maybeSingle();
      if (!claim) return respond({ success: false, error: "Set a level first" }, 404);
      { const limited = overSpend(); if (limited) return limited; }
      const test = await assignTest(claim, studentId);
      return respond({ success: true, test: sanitizeTest(test) });
    }

    // ── set_defense ──────────────────────────────────────────────────────
    // Staff open (or close) a child's Level Defence: while open, the child
    // may start the adaptive test from Defend My Level. With `level` it also
    // sets the claimed level (creating the claim), like set_level.
    if (action === "set_defense") {
      if (!isStaff) return respond({ success: false, error: "Teachers/admins only" }, 403);
      const studentId = String(body.student_id || "");
      if (!(await staffHolds(studentId))) return notYours();
      const level = body.level ? String(body.level) : "";
      if (level && !LEVELS.includes(level as Level)) return respond({ success: false, error: "Not a valid level" }, 400);
      const open = body.open === true;
      const note = body.note == null ? null : String(body.note).trim().slice(0, 300) || null;
      const { data: existing } = await sb.from("cefr_level_claims").select("*").eq("student_id", studentId).maybeSingle();
      if (!existing && !level) return respond({ success: false, error: "Choose the level to defend first" }, 400);
      const now = new Date().toISOString();
      let claim = existing;
      if (level && (!existing || existing.claimed_level !== level)) {
        const classId = existing?.class_id ?? (await currentClass(studentId));
        const { data: up, error } = await sb.from("cefr_level_claims").upsert({
          student_id: studentId, class_id: classId, claimed_level: level, set_by: user.id,
          status: "unverified", evidence: null, evidence_checked_at: null, updated_at: now,
        }, { onConflict: "student_id" }).select("*").single();
        if (error) throw error;
        claim = up;
      }
      const { data: upd, error: oErr } = await sb.from("cefr_level_claims").update({
        defense_open: open,
        defense_opened_by: open ? user.id : null,
        defense_opened_at: open ? now : null,
        defense_note: note,
        updated_at: now,
      }).eq("id", claim.id).select("*").single();
      if (oErr) {
        return respond({ success: false, error: `Opening a defence needs migration 20261128200000 (${oErr.message})` }, 409);
      }
      return respond({ success: true, claim: upd });
    }

    // ── start_test ───────────────────────────────────────────────────────
    // The child starts the adaptive test themselves, once staff opened the
    // defence for them. One test at a time; a graded test needs staff to
    // open the defence again (closing it on every start keeps it to one).
    if (action === "start_test") {
      if (!ownStudent?.id) return respond({ success: false, error: "Only a pupil can start their own test" }, 403);
      const studentId = ownStudent.id;
      const { data: claim } = await sb.from("cefr_level_claims").select("*").eq("student_id", studentId).maybeSingle();
      if (!claim || claim.defense_open !== true) {
        return respond({ success: false, error: "Your teacher hasn't opened your Level Defence yet" }, 403);
      }
      const { data: active } = await sb.from("cefr_defense_tests").select("id")
        .eq("student_id", studentId).neq("status", "graded").limit(1);
      if (active && active.length) return respond({ success: false, error: "You already have a test to finish" }, 409);
      { const limited = overSpend(); if (limited) return limited; }
      // Close the door first so a double tap cannot start two tests.
      const { data: closed } = await sb.from("cefr_level_claims")
        .update({ defense_open: false, updated_at: new Date().toISOString() })
        .eq("id", claim.id).eq("defense_open", true).select("id");
      if (!closed || !closed.length) return respond({ success: false, error: "Your test is already being prepared" }, 409);
      try {
        const test = await assignTest(claim, studentId);
        return respond({ success: true, test: childTest(test, await itemsFor(sb, [test])) });
      } catch (e) {
        await sb.from("cefr_level_claims").update({ defense_open: true }).eq("id", claim.id);
        throw e;
      }
    }

    // ── get_state ────────────────────────────────────────────────────────
    if (action === "get_state") {
      const studentId = String(body.student_id || ownStudent?.id || "");
      if (!studentId) return respond({ success: false, error: "No student in scope" }, 400);
      const staffOk = await staffHolds(studentId);
      if (!staffOk && ownStudent?.id !== studentId) {
        return respond({ success: false, error: "Not your record" }, 403);
      }
      const [{ data: claim }, { data: tests }] = await Promise.all([
        sb.from("cefr_level_claims").select("*").eq("student_id", studentId).maybeSingle(),
        sb.from("cefr_defense_tests").select("*").eq("student_id", studentId)
          .order("created_at", { ascending: false }).limit(3),
      ]);
      // The facts and standardized results, for both views (no model output).
      const ev = await loadEvidence(sb, studentId);
      const defense = claim
        ? { open: claim.defense_open === true, note: claim.defense_note ?? null, opened_at: claim.defense_opened_at ?? null }
        : { open: false, note: null, opened_at: null };
      if (staffOk) {
        let proctorByTest: Record<string, any[]> = {};
        const tIds = (tests || []).map((t: any) => t.id);
        if (tIds.length) {
          try {
            const { data: evRows, error: evErr } = await sb
              .from("cefr_defense_proctor_events")
              .select("*")
              .in("test_id", tIds)
              .order("created_at", { ascending: false })
              .limit(100);
            if (!evErr && evRows) {
              for (const row of evRows as any[]) {
                (proctorByTest[row.test_id] ??= []).push(row);
              }
            }
          } catch { /* proctor table waits on migration 20261213120000 */ }
        }
        return respond({
          success: true,
          claim: claim
            ? { claimed_level: claim.claimed_level, status: claim.status, evidence: claim.evidence, evidence_checked_at: claim.evidence_checked_at }
            : null,
          tests: (tests || []).map((t: any) => ({
            ...sanitizeTest(t),
            live_stage_label: t.live_stage_label ?? null,
            live_phase: t.live_phase ?? null,
            live_question_num: t.live_question_num ?? null,
            live_skill: t.live_skill ?? null,
            live_focused: t.live_focused ?? true,
            live_last_seen_at: t.live_last_seen_at ?? null,
            proctor_flag_count: Number(t.proctor_flag_count ?? 0),
            proctor_paste_count: Number(t.proctor_paste_count ?? 0),
            proctor_away_count: Number(t.proctor_away_count ?? 0),
            proctor_events: proctorByTest[t.id] ?? [],
          })),
          defense,
          portfolio: ev.portfolio,
          standardized: ev.standardized,
          case: claim ? caseFor(claim, ev, tests || []) : null,
        });
      }
      // The child: the teacher's level, progress, and a level only once a
      // teacher approved it (published points only; fails closed to none).
      const catItems = await itemsFor(sb, tests || []);
      const testIds = (tests || []).map((t: any) => t.id);
      let approved: { level: string; assessed_at: string } | null = null;
      if (testIds.length) {
        const { data: pts, error: ptsErr } = await sb.from("cefr_assessments")
          .select("level, assessed_at, source_id")
          .eq("student_id", studentId)
          .eq("source", "level_defense_test")
          .in("source_id", testIds)
          .order("assessed_at", { ascending: false })
          .limit(1);
        if (!ptsErr && pts && pts[0]) approved = { level: pts[0].level, assessed_at: pts[0].assessed_at };
      }
      // After the latest graded test, has a teacher acted? (Fails closed: a
      // lookup error leaves the child at 'submitted', never shows a level.)
      const graded = (tests || []).filter((t: any) => t.status === "graded");
      let discarded = false, setByTeacher = false;
      let teacherLevel: { level: string; assessed_at: string } | null = null;
      if (!approved && graded.length) {
        const last = graded[0];
        const gradedAt = String(last.updated_at || last.created_at || "");
        const [{ data: dr, error: drErr }, { data: manual, error: mErr }] = await Promise.all([
          sb.from("cefr_assessment_drafts").select("status, source_id")
            .eq("student_id", studentId).eq("source", "level_defense_test").in("source_id", graded.map((t: any) => t.id)),
          sb.from("cefr_assessments").select("level, assessed_at, created_at")
            .eq("student_id", studentId).eq("source", "manual")
            .order("created_at", { ascending: false }).limit(5),
        ]);
        discarded = !drErr && (dr || []).some((d: any) => d.source_id === last.id && d.status === "discarded");
        const m = mErr ? null : (manual || []).find((p: any) => String(p.created_at) > gradedAt);
        if (m) teacherLevel = { level: m.level, assessed_at: m.assessed_at };
        const relevelled = !!claim && claim.status === "unverified" && String(claim.updated_at || "") > gradedAt;
        setByTeacher = !!m || relevelled;
      }
      // The child's current level: the latest level a teacher approved or
      // set (cefr_assessments holds approved points only; model drafts wait
      // in cefr_assessment_drafts). Fails closed to none.
      let currentLevel: { level: string; assessed_at: string; source: string } | null = null;
      {
        const { data: cur, error: curErr } = await sb.from("cefr_assessments")
          .select("level, assessed_at, source")
          .eq("student_id", studentId)
          .order("assessed_at", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(1);
        if (!curErr && cur && cur[0]) currentLevel = { level: cur[0].level, assessed_at: cur[0].assessed_at, source: cur[0].source };
      }
      return respond({
        success: true,
        current_level: currentLevel,
        claim: claim
          ? { claimed_level: claim.claimed_level, status: childClaimStatus(tests || [], { approved: !!approved, setByTeacher, discarded }), evidence: null, evidence_checked_at: null }
          : null,
        tests: (tests || []).map((t: any) => childTest(t, catItems)),
        approved_level: approved,
        teacher_level: teacherLevel,
        defense,
        portfolio: ev.portfolio,
        standardized: childStandardized(ev.standardized),
      });
    }

    // ── the adaptive test: answer_item ───────────────────────────────────
    // One answer to the question being asked. Marked against the key here,
    // the ability re-estimated, the next question chosen (or the writing).
    // A second tap, or an answer to a question no longer asked, changes
    // nothing and gets the test as it stands.
    if (action === "answer_item") {
      const testId = String(body.test_id || "");
      const itemId = String(body.item_id || "");
      const { data: test } = await sb.from("cefr_defense_tests").select("*").eq("id", testId).maybeSingle();
      if (!test) return respond({ success: false, error: "Test not found" }, 404);
      const staffView = await staffHolds(test.student_id);
      if (!staffView && ownStudent?.id !== test.student_id) return respond({ success: false, error: "Not your test" }, 403);
      if (test.status === "graded") return respond({ success: false, error: "Already graded" }, 400);
      if (test.engine !== "cat" || !test.cat_state) return respond({ success: false, error: "This test is answered stage by stage" }, 400);
      const view = async (t: any, stale = false) => {
        const items = await itemsFor(sb, [t]);
        return respond({ success: true, stale, test: staffView ? sanitizeTest(t) : childTest(t, items) });
      };
      const state: CatState = test.cat_state;
      if (state.phase !== "mcq" || state.next?.item_id !== itemId) return view(test, true);

      const { data: item, error: itemErr } = await sb.from("defense_items").select("id, correct_index").eq("id", itemId).maybeSingle();
      if (itemErr || !item) return respond({ success: false, error: "Question missing" }, 500);
      let next: CatState;
      try {
        next = recordAnswer(state, itemId, body.answer == null ? null : Number(body.answer), Number(item.correct_index));
      } catch (e) {
        if (e instanceof StaleAnswer) return view(test, true);
        throw e;
      }
      const answered = next.asked[next.asked.length - 1];
      // A bank that cannot be read now must not end the test as "no questions left": fail, and the tap is tried again.
      const bank = await loadBank(sb);
      if (!bank) throw new Error("The question bank could not be read");
      next = advance(next, bank, await seenBy(sb, test.student_id), Math.random);
      if (next.phase === "writing") next = await withWritingTasks(next);

      // Compare-and-set on the row as read: two taps at once save one answer.
      const { data: saved, error: saveErr } = await sb.from("cefr_defense_tests")
        .update({ cat_state: next, status: "in_progress", updated_at: new Date().toISOString() })
        .eq("id", testId).eq("updated_at", test.updated_at).neq("status", "graded")
        .select("*");
      if (saveErr) throw saveErr;
      if (!saved || !saved.length) {
        const { data: now } = await sb.from("cefr_defense_tests").select("*").eq("id", testId).maybeSingle();
        return view(now ?? test, true);
      }
      const { error: rErr } = await sb.from("defense_item_responses").insert({
        test_id: testId, student_id: test.student_id, item_id: itemId, seq: next.asked.length,
        scored: answered.scored, answer: answered.answer, correct: answered.correct, theta_before: answered.theta_before,
      });
      if (rErr) console.error("cefr-defense: answer row not saved:", rErr.message);
      return view(saved[0]);
    }

    // ── the adaptive test: submit_writing ────────────────────────────────
    // The writing tasks, banded on a CEFR rubric by the model; the level is
    // the questions' level, capped at one above the writing band (code, not
    // the model). Then everything the staged test did when graded.
    if (action === "submit_writing") {
      const testId = String(body.test_id || "");
      const { data: test } = await sb.from("cefr_defense_tests").select("*").eq("id", testId).maybeSingle();
      if (!test) return respond({ success: false, error: "Test not found" }, 404);
      const staffView = await staffHolds(test.student_id);
      if (!staffView && ownStudent?.id !== test.student_id) return respond({ success: false, error: "Not your test" }, 403);
      if (test.status === "graded") return respond({ success: false, error: "Already graded" }, 400);
      if (test.engine !== "cat" || test.cat_state?.phase !== "writing") return respond({ success: false, error: "The writing is not open yet" }, 400);
      const state: CatState = test.cat_state;
      const tasks = writingTasksOf(state, await itemsFor(sb, [test]));
      const given = new Map((Array.isArray(body.answers) ? body.answers : []).map((a: any) => [String(a.item_id), String(a.answer ?? "").slice(0, 3000)]));
      const writing = tasks.map((t) => ({ task_id: t.id, prompt: t.prompt, text: String(given.get(t.id) ?? "").trim() }));
      if (writing.some((w) => !w.text)) return respond({ success: false, error: "Please answer everything" }, 400);
      { const limited = overSpend(); if (limited) return limited; }

      const receptive = receptiveResult(state);
      const graded = await openaiJson(key, {
        model: "gpt-4o",
        temperature: 0.2,
        max_tokens: 2000,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You band a young learner's short writing on a CEFR rubric. The level of the whole test is NOT yours to decide: " +
              "the multiple-choice part was measured by an adaptive test and is given to you as a fact.\n\n" + CEFR_DESCRIPTORS +
              "\n\nFor EACH task, band four criteria, each as one of " + JSON.stringify(LEVELS) + ":\n" +
              "- range: the vocabulary and structures used;\n- accuracy: grammar and spelling control;\n" +
              "- organisation: how the ideas are linked;\n- task: whether it does what was asked, at the length asked.\n" +
              "Band what is on the page, not what the child might know. Quote the child's words in each comment. " +
              "An answer that is off-task or far too short is low on task, and short answers cannot show B1+ range.\n\n" +
              'Return JSON: {"tasks": [{"task_id": string, "criteria": {"range": {"band": string, "comment": string}, ' +
              '"accuracy": {"band": string, "comment": string}, "organisation": {"band": string, "comment": string}, ' +
              '"task": {"band": string, "comment": string}}}], ' +
              '"skill_notes": {"grammar": string, "vocabulary": string, "reading": string, "listening": string, "writing": string}, ' +
              '"rationale": string (4-6 sentences for staff and parents: what the test showed, using the facts given), ' +
              '"next_steps": [string] (2-3 concrete study steps)}',
          },
          {
            role: "user",
            content:
              `Level being defended: ${test.target_level}\n` +
              `Adaptive test (fact): ${receptive.items_scored} questions, measured level ${receptive.receptive_level} ` +
              `(likely between ${receptive.interval[0]} and ${receptive.interval[1]}). ` +
              `Per skill: ${Object.entries(receptive.by_skill).map(([k, v]) => `${k} ${v.correct}/${v.answered}${v.level ? ` (about ${v.level})` : ""}`).join(", ")}.\n\n` +
              writing.map((w) => `TASK ${w.task_id}: ${w.prompt}\nSTUDENT WROTE: ${w.text}`).join("\n---\n"),
          },
        ],
      }, "writing grading");

      const criteria = ["range", "accuracy", "organisation", "task"] as const;
      const assessment = writing.map((w) => {
        const t = (Array.isArray(graded.tasks) ? graded.tasks : []).find((x: any) => String(x?.task_id) === w.task_id) ?? {};
        const c = Object.fromEntries(criteria.map((k) => {
          const band = String(t?.criteria?.[k]?.band ?? "");
          return [k, { band: LEVELS.includes(band as Level) ? band : null, comment: String(t?.criteria?.[k]?.comment ?? "").slice(0, 400) }];
        }));
        return { task_id: w.task_id, prompt: w.prompt, band: writingBandOf(criteria.map((k) => (c as any)[k].band).filter(Boolean)), criteria: c };
      });
      const writingBand = writingBandOf(assessment.flatMap((a) => criteria.map((k) => (a.criteria as any)[k].band).filter(Boolean)));
      const capped = capByWriting(receptive.receptive_level, writingBand);
      const estimate = capped.level;
      const defended = levelIdx(estimate) >= levelIdx(test.target_level);
      // How many of the scored questions have had their difficulty measured from answers (30+).
      const scoredIds = state.asked.filter((a) => a.scored).map((a) => a.item_id);
      const { data: measuredRows } = scoredIds.length
        ? await sb.from("defense_items").select("id, calibration_n").in("id", scoredIds)
        : { data: [] as any[] };
      const measured = (measuredRows || []).filter((r: any) => Number(r.calibration_n) >= 30).length;
      const result = {
        engine: "cat",
        ...receptive,
        writing_band: writingBand,
        writing_capped: capped.capped,
        writing_assessment: assessment,
        level_estimate: estimate,
        defended,
        skill_notes: graded.skill_notes ?? null,
        rationale: String(graded.rationale ?? ""),
        next_steps: Array.isArray(graded.next_steps) ? graded.next_steps.slice(0, 3).map(String) : [],
        measured_items: measured,
        provisional: measured < scoredIds.length / 2,
      };
      const responses = [...(Array.isArray(test.responses) ? test.responses : []), {
        stage: null, phase: "writing", level: receptive.receptive_level, mcq: [], score: null, writing, submitted_at: new Date().toISOString(),
      }];

      const { data: done, error: gradeErr } = await sb.from("cefr_defense_tests")
        .update({ responses, result, status: "graded", cat_state: { ...state, phase: "done" }, updated_at: new Date().toISOString() })
        .eq("id", testId).neq("status", "graded").select("*");
      if (gradeErr) throw gradeErr;
      if (!done || !done.length) return respond({ success: false, error: "Already graded" }, 400);
      const gradedTest = done[0];

      let caseDefended = defended;
      try {
        const { data: claimNow } = await sb.from("cefr_level_claims").select("*").eq("id", test.claim_id).maybeSingle();
        if (claimNow) {
          const ev = await loadEvidence(sb, test.student_id);
          const theCase = caseFor(claimNow, ev, [gradedTest]);
          if (typeof theCase.defended === "boolean") caseDefended = theCase.defended;
          const { error: cErr } = await sb.from("cefr_level_claims")
            .update({ portfolio: ev.portfolio, case_summary: theCase }).eq("id", test.claim_id);
          if (cErr) console.error("cefr-defense: case not saved:", cErr.message);
        }
      } catch (e) {
        console.error("cefr-defense: case not built:", (e as Error).message);
      }
      await sb.from("cefr_level_claims")
        .update({ status: caseDefended ? "defended" : "not_defended", updated_at: new Date().toISOString() })
        .eq("id", test.claim_id);
      await saveDraft(sb, {
        student_id: test.student_id,
        class_id: test.class_id,
        source: "level_defense_test",
        source_id: testId,
        level: estimate,
        confidence: receptive.confidence,
        evidence: result.rationale || `Adaptive test: ${receptive.receptive_level} (${receptive.interval[0]}-${receptive.interval[1]}), writing ${writingBand ?? "not banded"}.`,
        requested_by: user.id,
      });

      // The child's final ability goes on every answer: that is what re-measures the questions.
      try {
        const { error: tErr } = await sb.from("defense_item_responses").update({ theta_final: receptive.theta }).eq("test_id", testId);
        if (tErr) throw tErr;
        await recalibrate(sb, state.asked.map((a) => a.item_id), "after_test", user.id);
      } catch (e) {
        console.error("cefr-defense: questions not re-measured:", (e as Error).message);
      }

      return staffView
        ? respond({ success: true, test: sanitizeTest(gradedTest) })
        : respond({ success: true, test: childTest(gradedTest), message: CHILD_SUBMITTED });
    }

    // ── the question bank (staff) ────────────────────────────────────────
    if (action.startsWith("bank_")) {
      if (!isStaff) return respond({ success: false, error: "Teachers/admins only" }, 403);

      if (action === "bank_list") {
        const { data: all, error } = await sb.from("defense_items").select("kind, skill, cefr_level, status, needs_review").limit(20000);
        if (error) return respond({ success: false, error: `The question bank needs migration 20261205150000 (${error.message})` }, 409);
        const coverage: Record<string, Record<string, Record<string, number>>> = {};
        for (const r of all || []) {
          const cell = ((coverage[r.cefr_level] ??= {})[r.skill] ??= { draft: 0, pretest: 0, live: 0, retired: 0, needs_review: 0 });
          cell[r.status] = (cell[r.status] ?? 0) + 1;
          if (r.needs_review && r.status !== "retired") cell.needs_review++;
        }
        const live = Object.fromEntries(LEVELS.map((l) => [l, (all || []).filter((r: any) => r.kind === "mcq" && r.status === "live" && !r.needs_review && r.cefr_level === l).length]));
        const ready = Object.fromEntries(LEVELS.map((l) => [l, bankReady(live, l)]));
        let q = sb.from("defense_items").select("*").order("created_at", { ascending: false });
        const status = String(body.status || "draft");
        if (status === "needs_review") q = q.eq("needs_review", true).neq("status", "retired");
        else if (["draft", "pretest", "live", "retired"].includes(status)) q = q.eq("status", status);
        if (body.level && LEVELS.includes(body.level)) q = q.eq("cefr_level", body.level);
        if (body.skill) q = q.eq("skill", String(body.skill));
        const offset = Math.max(0, Number(body.offset) || 0);
        const { data: items, error: lErr } = await q.range(offset, offset + 49);
        if (lErr) throw lErr;
        const pageItems = (items || []) as any[];
        const signed = await signDefenseAudioUrls(sb, pageItems.filter((r) => r.skill === "listening"), 1800);
        const enrichedItems = await Promise.all(pageItems.map(async (it) => {
          if (it.skill !== "listening" || !it.audio_script) return it;
          const expected = await scriptAudioHash(it.audio_script);
          const ready = !!it.audio_path && it.audio_hash === expected;
          return {
            ...it,
            audio_ready: ready,
            audio_url: it.audio_path ? (signed[it.audio_path] ?? null) : null,
          };
        }));
        let missingAudioCount = 0;
        try {
          const { data: listenRows, error: mErr } = await sb.from("defense_items")
            .select("id, audio_script, audio_path, audio_hash")
            .eq("skill", "listening").neq("status", "retired").limit(5000);
          if (!mErr && listenRows) {
            for (const lr of listenRows as any[]) {
              if (!lr.audio_script) continue;
              const expected = await scriptAudioHash(lr.audio_script);
              if (!lr.audio_path || lr.audio_hash !== expected) missingAudioCount++;
            }
          }
        } catch { /* audio columns may wait on pending migration */ }
        const { data: lastRun } = await sb.from("defense_calibration_runs").select("*").eq("trigger", "manual")
          .order("created_at", { ascending: false }).limit(1);
        return respond({
          success: true,
          coverage,
          ready,
          items: enrichedItems,
          missing_audio_count: missingAudioCount,
          last_run: lastRun?.[0] ?? null,
        });
      }

      if (action === "bank_save") {
        const clean = cleanItem(body.item);
        if (typeof clean === "string") return respond({ success: false, error: clean }, 400);
        const row = itemRow(clean);
        const now = new Date().toISOString();
        const ttsEnv = ttsEnvFromDeno();
        if (!body.id) {
          const { data, error } = await sb.from("defense_items")
            .insert({ ...row, source: "teacher", status: "draft", created_by: user.id }).select("*").single();
          if (error) throw error;
          let audioError: string | null = null;
          if (data?.skill === "listening") {
            try {
              const res = await ensureItemAudio(sb, data, ttsEnv);
              if (res.audio_path) { data.audio_path = res.audio_path; data.audio_hash = res.audio_hash; }
            } catch (e) {
              audioError = e instanceof Error ? e.message : "Audio generation failed";
            }
          }
          return respond({ success: true, item: data, ...(audioError ? { audio_error: audioError } : {}) });
        }
        const { data: was } = await sb.from("defense_items").select("*").eq("id", String(body.id)).maybeSingle();
        if (!was) return respond({ success: false, error: "Question not found" }, 404);
        if (was.status === "retired") return respond({ success: false, error: "Restore the question before changing it" }, 400);
        // Changed words are a new question to measure: a checked one goes back to unscored (pretest) until answered again.
        const measuredAgain = was.status === "live" || was.status === "pretest";
        const { data, error } = await sb.from("defense_items").update({
          ...row,
          content_changed_at: now,
          calibration_n: 0, calibrated_at: null, difficulty_se: null, fit: null, needs_review: false,
          ...(measuredAgain ? { status: clean.kind === "writing" ? "live" : "pretest", reviewed_by: user.id, reviewed_at: now } : {}),
          updated_at: now,
        }).eq("id", was.id).select("*").single();
        if (error) throw error;
        let audioError: string | null = null;
        if (data?.skill === "listening") {
          try {
            const res = await ensureItemAudio(sb, data, ttsEnv);
            if (res.audio_path) { data.audio_path = res.audio_path; data.audio_hash = res.audio_hash; }
          } catch (e) {
            audioError = e instanceof Error ? e.message : "Audio generation failed";
          }
        } else if (was.audio_path) {
          await clearItemAudio(sb, was);
        }
        return respond({ success: true, item: data, ...(audioError ? { audio_error: audioError } : {}) });
      }

      if (action === "bank_review") {
        const ids: string[] = (Array.isArray(body.ids) ? body.ids : [body.id]).map(String).filter(Boolean).slice(0, 200);
        const decision = String(body.decision || "");
        if (!ids.length || !["approve", "retire", "restore"].includes(decision)) {
          return respond({ success: false, error: "ids and a decision (approve, retire, restore) are required" }, 400);
        }
        const { data: rows, error } = await sb.from("defense_items").select("*").in("id", ids);
        if (error) throw error;
        const { data: liveRows } = await sb.from("defense_items").select("cefr_level").eq("kind", "mcq").eq("status", "live");
        const liveAt: Record<string, number> = {};
        for (const r of liveRows || []) liveAt[r.cefr_level] = (liveAt[r.cefr_level] ?? 0) + 1;
        const now = new Date().toISOString();
        const ttsEnv = ttsEnvFromDeno();
        let changed = 0;
        for (const r of rows || []) {
          let patch: Record<string, unknown> | null = null;
          if (decision === "approve" && (r.status === "draft" || r.needs_review)) {
            // While a level has few checked questions, a new one counts at once (its difficulty from its level);
            // after that it is asked unscored until it has been measured.
            const status = r.status !== "draft" ? r.status
              : r.kind === "writing" || (liveAt[r.cefr_level] ?? 0) < LIVE_BEFORE_PRETEST ? "live" : "pretest";
            if (status === "live" && r.kind === "mcq" && r.status === "draft") liveAt[r.cefr_level] = (liveAt[r.cefr_level] ?? 0) + 1;
            patch = { status, needs_review: false, reviewed_by: user.id, reviewed_at: now };
          } else if (decision === "retire" && r.status !== "retired") {
            patch = { status: "retired", review_note: body.note ? String(body.note).slice(0, 300) : null };
          } else if (decision === "restore" && r.status === "retired") {
            patch = { status: "draft", reviewed_by: null, reviewed_at: null };
          }
          if (!patch) continue;
          const { error: uErr } = await sb.from("defense_items").update({ ...patch, updated_at: now }).eq("id", r.id);
          if (uErr) throw uErr;
          changed++;
          if (decision === "approve" && r.skill === "listening" && r.audio_script) {
            try { await ensureItemAudio(sb, r, ttsEnv); } catch (e) {
              console.warn("cefr-defense: approved listening audio skipped:", e instanceof Error ? e.message : e);
            }
          }
        }
        return respond({ success: true, changed });
      }

      if (action === "bank_draft") {
        const level = String(body.level || "");
        const skill = String(body.skill || "");
        const count = Math.max(1, Math.min(10, Number(body.count) || 5));
        if (!LEVELS.includes(level as Level) || !["grammar", "vocabulary", "reading", "listening", "writing"].includes(skill)) {
          return respond({ success: false, error: "Choose a level and a skill" }, 400);
        }
        { const limited = overSpend(); if (limited) return limited; }
        const { data: existing } = await sb.from("defense_items").select("prompt")
          .eq("cefr_level", level).eq("skill", skill).neq("status", "retired").order("created_at", { ascending: false }).limit(80);
        const avoid = (existing || []).map((e: any) => `- ${String(e.prompt).slice(0, 90)}`).join("\n") || "(none)";
        const isWriting = skill === "writing";
        const drafted = await openaiJson(key, {
          model: "gpt-4o",
          temperature: 0.7,
          max_tokens: 3500,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                `You write questions for a school's CEFR placement bank, level ${level}, skill ${skill}. ` +
                "Test takers are Vietnamese young learners aged 6 to 16: age-appropriate, culturally neutral topics " +
                "(school, friends, hobbies, animals, travel, food). A teacher checks every question before it is used.\n\n" +
                CEFR_DESCRIPTORS + "\n\nRULES:\n" +
                (isWriting
                  ? `1. Each task is a short writing prompt a ${level} learner can do well and a learner one level below cannot; state the length (words).\n` +
                    '2. Return JSON: {"items": [{"prompt": string, "expected_words": number, "descriptor": string}]}.\n'
                  : `1. Each question discriminates AT ${level}: a learner who has just reached ${level} gets it right about 6 times in 10; ` +
                    "a learner one level below usually does not. Anchor it to one descriptor.\n" +
                    "2. Exactly 4 options, ONE unambiguously correct; wrong options are mistakes a learner one level below would make. " +
                    "No trick questions, trivia or culture-bound knowledge. Vary the position of the right answer.\n" +
                    (skill === "reading" ? "3. Each has a self-contained passage of 2-6 sentences (longer at higher levels) and one question on it.\n" : "") +
                    (skill === "listening"
                      ? "3. Each has an audio_script: what the child HEARS (read aloud by the computer), 1-5 sentences or a short two-person " +
                        "exchange written as 'Tom: ... Anna: ...'; the prompt is the question about it. The answer must need the audio.\n"
                      : "") +
                    (skill === "grammar" || skill === "vocabulary" ? "3. The item is a sentence in context with a gap (___) or a short question.\n" : "") +
                    '4. Return JSON: {"items": [{"prompt": string, "passage": string|null, "audio_script": string|null, ' +
                    '"options": [string,string,string,string], "correct_index": 0-3, "explanation": string, "descriptor": string}]}.\n') +
                `Do NOT repeat or trivially rephrase these existing ones:\n${avoid}\n` +
                `Produce exactly ${count}.`,
            },
            { role: "user", content: `Write ${count} ${skill} ${isWriting ? "tasks" : "questions"} at ${level}.` },
          ],
        }, "bank drafting");
        const rows: any[] = [];
        let refused = 0;
        for (const raw of Array.isArray(drafted.items) ? drafted.items : []) {
          const clean = cleanItem({ ...raw, kind: isWriting ? "writing" : "mcq", skill, cefr_level: level });
          if (typeof clean === "string") { refused++; continue; }
          rows.push({ ...itemRow(clean), source: "ai_draft", status: "draft", created_by: user.id });
        }
        if (!rows.length) return respond({ success: false, error: "The assistant's questions did not pass the checks; try again" }, 502);
        const { data, error } = await sb.from("defense_items").insert(rows).select("*");
        if (error) throw error;
        if (skill === "listening" && data?.length) {
          const ttsEnv = ttsEnvFromDeno();
          const pool = [...data];
          await Promise.all(Array.from({ length: Math.min(3, pool.length) }, async () => {
            while (pool.length) {
              const item = pool.shift();
              if (!item) break;
              try { await ensureItemAudio(sb, item, ttsEnv); } catch (e) {
                console.warn("cefr-defense: draft listening audio skipped:", e instanceof Error ? e.message : e);
              }
            }
          }));
        }
        return respond({ success: true, drafted: data?.length ?? 0, refused });
      }

      if (action === "bank_generate_audio") {
        const ttsEnv = ttsEnvFromDeno();
        if (body.id) {
          const { data: item, error: itErr } = await sb.from("defense_items").select("*").eq("id", String(body.id)).maybeSingle();
          if (itErr) throw itErr;
          if (!item) return respond({ success: false, error: "Question not found" }, 404);
          if (item.skill !== "listening" || !item.audio_script) {
            return respond({ success: false, error: "Only listening questions have audio" }, 400);
          }
          { const limited = overSpend(); if (limited) return limited; }
          const res = await ensureItemAudio(sb, item, ttsEnv, { force: body.force === true });
          const signed = await signDefenseAudioUrls(sb, [{ audio_path: res.audio_path }], 1800);
          return respond({
            success: true,
            generated: res.generated ? 1 : 0,
            audio_url: res.audio_path ? (signed[res.audio_path] ?? null) : null,
          });
        }
        { const limited = overSpend(); if (limited) return limited; }
        const limit = Math.max(1, Math.min(10, Number(body.limit) || 10));
        const { data: listenRows, error: lErr } = await sb.from("defense_items")
          .select("*").eq("skill", "listening").neq("status", "retired")
          .order("created_at", { ascending: false }).limit(5000);
        if (lErr) throw lErr;
        const stale: any[] = [];
        for (const it of (listenRows || []) as any[]) {
          if (!it.audio_script) continue;
          const expected = await scriptAudioHash(it.audio_script);
          if (!it.audio_path || it.audio_hash !== expected) stale.push(it);
        }
        const batch = stale.slice(0, limit);
        let generated = 0;
        let failed = 0;
        let firstError: string | null = null;
        await Promise.all(Array.from({ length: Math.min(3, batch.length || 1) }, async () => {
          while (batch.length) {
            const it = batch.shift();
            if (!it) break;
            try {
              const res = await ensureItemAudio(sb, it, ttsEnv);
              if (res.generated) generated++;
            } catch (e) {
              failed++;
              if (!firstError) firstError = e instanceof Error ? e.message : "Audio generation failed";
            }
          }
        }));
        return respond({
          success: true,
          generated,
          failed,
          remaining: Math.max(0, stale.length - generated),
          ...(firstError ? { error: firstError } : {}),
        });
      }

      if (action === "bank_calibrate") {
        if (!roles.has("admin")) return respond({ success: false, error: "Admins only" }, 403);
        const summary = await recalibrate(sb, null, "manual", user.id);
        return respond({ success: true, summary });
      }

      return respond({ success: false, error: `Unknown action: ${action}` }, 400);
    }

    // ── set_defense_bulk ─────────────────────────────────────────────────
    // Set the level and open (or close) the defence for many children at once:
    // chosen children, whole classes, or (admins) everyone enrolled now. A
    // teacher reaches only the classes they teach and the children in them;
    // the whole call is refused if it names any other.
    if (action === "set_defense_bulk") {
      if (!isStaff) return respond({ success: false, error: "Teachers/admins only" }, 403);
      const isAdmin = roles.has("admin");
      const level = body.level ? String(body.level) : "";
      if (level && !LEVELS.includes(level as Level)) return respond({ success: false, error: "Not a valid level" }, 400);
      const open = body.open === true;
      const note = body.note == null ? null : String(body.note).trim().slice(0, 300) || null;
      const everyone = body.everyone === true;
      const classIds: string[] = Array.isArray(body.class_ids) ? [...new Set(body.class_ids.map(String))] as string[] : [];
      const studentIds: string[] = Array.isArray(body.student_ids) ? [...new Set(body.student_ids.map(String))] as string[] : [];
      if (everyone && !isAdmin) return respond({ success: false, error: "Only an admin can change everyone at once" }, 403);
      if (!everyone && !classIds.length && !studentIds.length) return respond({ success: false, error: "Choose children or classes" }, 400);
      for (const c of classIds) if (!(await callerHoldsClass(sb, caller, c))) return notYours();
      if (!isAdmin) for (const sid of studentIds) if (!(await callerHoldsStudent(sb, caller, sid))) return notYours();

      // Who: enrolled now (no end date) in the classes, or anywhere for everyone, plus the children named.
      const enrolled: any[] = [];
      if (everyone || classIds.length) {
        for (let from = 0; from < 50000; from += 1000) {
          let q = sb.from("enrollments").select("student_id, class_id, start_date").is("end_date", null).order("id").range(from, from + 999);
          if (!everyone) q = q.in("class_id", classIds);
          const { data, error } = await q;
          if (error) throw error;
          enrolled.push(...(data || []));
          if (!data || data.length < 1000) break;
        }
      }
      const targets = [...new Set([...enrolled.map((e) => String(e.student_id)), ...studentIds])];
      if (!targets.length) return respond({ success: true, changed: 0, skipped: [] });
      if (targets.length > BULK_LIMIT) return respond({ success: false, error: `At most ${BULK_LIMIT} children at a time` }, 400);

      // The class a new claim is filed under: the earliest-started current enrolment (as set_level does).
      const firstClass = new Map<string, string>();
      const allEnrol: any[] = [...enrolled];
      const named = studentIds.filter((id) => !enrolled.some((e) => e.student_id === id));
      for (let k = 0; k < named.length; k += 200) {
        const { data } = await sb.from("enrollments").select("student_id, class_id, start_date").is("end_date", null).in("student_id", named.slice(k, k + 200));
        allEnrol.push(...(data || []));
      }
      for (const e of allEnrol.sort((a, b) => String(a.start_date).localeCompare(String(b.start_date)))) {
        if (!firstClass.has(e.student_id)) firstClass.set(e.student_id, e.class_id);
      }

      const claims = new Map<string, any>();
      const running = new Set<string>();
      for (let k = 0; k < targets.length; k += 200) {
        const chunk = targets.slice(k, k + 200);
        const [{ data: cl, error: cErr }, { data: tr, error: tErr }] = await Promise.all([
          sb.from("cefr_level_claims").select("*").in("student_id", chunk),
          sb.from("cefr_defense_tests").select("student_id").in("student_id", chunk).neq("status", "graded"),
        ]);
        if (cErr) throw cErr;
        if (tErr) throw tErr;
        for (const c of cl || []) claims.set(c.student_id, c);
        for (const t of tr || []) running.add(t.student_id);
      }

      const skipped: Array<{ student_id: string; reason: string }> = [];
      const now = new Date().toISOString();
      const relevel: any[] = [];
      const touch: string[] = [];
      for (const sid of targets) {
        const claim = claims.get(sid);
        if (running.has(sid)) { skipped.push({ student_id: sid, reason: "A test is under way" }); continue; }
        if (!claim && !level) { skipped.push({ student_id: sid, reason: "No level set yet" }); continue; }
        if (level && (!claim || claim.claimed_level !== level)) {
          relevel.push({
            student_id: sid, class_id: claim?.class_id ?? firstClass.get(sid) ?? null, claimed_level: level, set_by: user.id,
            status: "unverified", evidence: null, evidence_checked_at: null, updated_at: now,
          });
        }
        touch.push(sid);
      }
      for (let k = 0; k < relevel.length; k += 500) {
        const { error } = await sb.from("cefr_level_claims").upsert(relevel.slice(k, k + 500), { onConflict: "student_id" });
        if (error) throw error;
      }
      for (let k = 0; k < touch.length; k += 200) {
        const { error } = await sb.from("cefr_level_claims").update({
          defense_open: open,
          defense_opened_by: open ? user.id : null,
          defense_opened_at: open ? now : null,
          ...(note !== null || body.note !== undefined ? { defense_note: note } : {}),
          updated_at: now,
        }).in("student_id", touch.slice(k, k + 200));
        if (error) return respond({ success: false, error: `Opening a defence needs migration 20261128200000 (${error.message})` }, 409);
      }
      return respond({ success: true, changed: touch.length, relevelled: relevel.length, skipped });
    }

    // ── submit_stage ─────────────────────────────────────────────────────
    if (action === "submit_stage") {
      const testId = String(body.test_id || "");
      const answers: Array<{ item_id: string; answer: number | string }> =
        Array.isArray(body.answers) ? body.answers : [];
      const { data: test } = await sb
        .from("cefr_defense_tests").select("*").eq("id", testId).maybeSingle();
      if (!test) return respond({ success: false, error: "Test not found" }, 404);
      const staffView = await staffHolds(test.student_id);
      if (!staffView && ownStudent?.id !== test.student_id) {
        return respond({ success: false, error: "Not your test" }, 403);
      }
      if (test.status === "graded") return respond({ success: false, error: "Already graded" }, 400);
      if (test.engine === "cat") return respond({ success: false, error: "This test is answered one question at a time" }, 400);

      const stages: any[] = Array.isArray(test.stages) ? test.stages : [];
      const stage = stages[test.current_stage - 1];
      if (!stage) return respond({ success: false, error: "Stage missing" }, 500);
      { const limited = overSpend(); if (limited) return limited; }

      // Grade the MCQs server-side.
      const answerMap = new Map(answers.map((a) => [String(a.item_id), a.answer]));
      let correct = 0;
      const itemResults = (stage.items || []).map((it: any) => {
        const given = Number(answerMap.get(it.id));
        const isCorrect = Number.isInteger(given) && given === it.correct_index;
        if (isCorrect) correct++;
        return { item_id: it.id, given: Number.isInteger(given) ? given : null, correct: isCorrect, skill: it.skill };
      });
      const score = (stage.items || []).length ? correct / stage.items.length : 0;
      const writingAnswers = (stage.writing_tasks || []).map((w: any) => ({
        task_id: w.id,
        prompt: w.prompt,
        text: String(answerMap.get(w.id) ?? "").slice(0, 3000),
      }));

      const responses = [...(Array.isArray(test.responses) ? test.responses : []), {
        stage: test.current_stage,
        level: stage.level,
        mcq: itemResults,
        score,
        writing: writingAnswers,
        submitted_at: new Date().toISOString(),
      }];

      // ── Route / finalize ───────────────────────────────────────────────
      if (test.current_stage < 3) {
        const cur = levelIdx(stage.level);
        const nextLevel =
          score >= 0.75 ? clampLevel(cur + 1) : score <= 0.375 ? clampLevel(cur - 1) : clampLevel(cur);
        const { data: studentRow } = await sb
          .from("students").select("date_of_birth").eq("id", test.student_id).maybeSingle();
        const age = studentRow?.date_of_birth
          ? Math.floor((Date.now() - new Date(studentRow.date_of_birth).getTime()) / 31_557_600_000)
          : null;
        const priorPrompts = stages.flatMap((s: any) => (s.items || []).map((i: any) => String(i.prompt).slice(0, 80)));
        const nextStage = await generateStage(key, test.current_stage + 1, nextLevel, age, priorPrompts);

        const { data: updated, error } = await sb
          .from("cefr_defense_tests")
          .update({
            stages: [...stages, nextStage],
            responses,
            current_stage: test.current_stage + 1,
            status: "in_progress",
            updated_at: new Date().toISOString(),
          })
          .eq("id", testId).select("*").single();
        if (error) throw error;
        return staffView
          ? respond({ success: true, test: sanitizeTest(updated), stage_score: score })
          : respond({ success: true, test: childTest(updated) });
      }

      // Stage 3 submitted — grade writing + synthesize the final estimate.
      const performance = responses.map((r: any) =>
        `Stage ${r.stage} at ${r.level}: ${Math.round(r.score * 100)}% MCQ` +
        (r.writing?.length
          ? `\nWriting:\n${r.writing.map((w: any) => `PROMPT: ${w.prompt}\nSTUDENT WROTE: ${w.text || "(blank)"}`).join("\n---\n")}`
          : ""),
      ).join("\n\n");

      const result = await openaiJson(key, {
        model: "gpt-4o",
        temperature: 0.2,
        max_tokens: 2000,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are grading a multistage adaptive CEFR defense test.\n\n" + CEFR_DESCRIPTORS +
              "\n\nMETHOD:\n" +
              "1. Grade each writing sample against the CEFR writing descriptors for the stage's level: " +
              "range, accuracy, coherence, task fulfilment. Quote from the student's text.\n" +
              "2. Combine: the level where the student scored ~solidly (≥60%) on MCQs, adjusted by the " +
              "routing path (climbing = stronger; dropping = weaker), and the writing band. Writing " +
              "caps the estimate: nobody exceeds their writing band by more than one level.\n" +
              "3. Be honest — this defends (or not) a claimed level of " + `${test.target_level}.\n\n` +
              'Return JSON: {"level_estimate": one of ' + JSON.stringify(LEVELS) + ", " +
              '"defended": boolean (does the estimate reach the claimed level?), ' +
              '"confidence": number 0-1, ' +
              '"writing_assessment": [{"task_id": string, "band": string, "comment": string (with a quote)}], ' +
              '"skill_notes": {"grammar": string, "vocabulary": string, "reading": string, "writing": string}, ' +
              '"rationale": string (4-6 sentences, parent-readable), ' +
              '"next_steps": [string] (2-3 concrete study steps)}',
          },
          { role: "user", content: `Claimed level: ${test.target_level}\n\n${performance}` },
        ],
      }, "final grading");

      const estimate = LEVELS.includes(result.level_estimate) ? result.level_estimate : test.target_level;
      const defended = typeof result.defended === "boolean"
        ? result.defended
        : levelIdx(estimate) >= levelIdx(test.target_level);

      const { data: graded, error: gradeErr } = await sb
        .from("cefr_defense_tests")
        .update({ responses, result: { ...result, level_estimate: estimate, defended }, status: "graded", updated_at: new Date().toISOString() })
        .eq("id", testId).select("*").single();
      if (gradeErr) throw gradeErr;

      // The claim's status is the WHOLE case - standardized results, levels
      // teachers approved, this test, the evidence audit - not the test alone.
      let caseDefended = defended;
      try {
        const { data: claimNow } = await sb.from("cefr_level_claims").select("*").eq("id", test.claim_id).maybeSingle();
        if (claimNow) {
          const ev = await loadEvidence(sb, test.student_id);
          const theCase = caseFor(claimNow, ev, [graded]);
          if (typeof theCase.defended === "boolean") caseDefended = theCase.defended;
          const { error: cErr } = await sb.from("cefr_level_claims")
            .update({ portfolio: ev.portfolio, case_summary: theCase }).eq("id", test.claim_id);
          if (cErr) console.error("cefr-defense: case not saved:", cErr.message);
        }
      } catch (e) {
        console.error("cefr-defense: case not built:", (e as Error).message);
      }
      await sb.from("cefr_level_claims")
        .update({ status: caseDefended ? "defended" : "not_defended", updated_at: new Date().toISOString() })
        .eq("id", test.claim_id);

      await saveDraft(sb, {
        student_id: test.student_id,
        class_id: test.class_id,
        source: "level_defense_test",
        source_id: testId,
        level: estimate,
        confidence: result.confidence,
        evidence: result.rationale,
        requested_by: user.id,
      });

      return staffView
        ? respond({ success: true, test: sanitizeTest(graded), stage_score: score })
        : respond({ success: true, test: childTest(graded), message: CHILD_SUBMITTED });
    }

    // ── proctor_event (student active-test telemetry & integrity events) ──
    if (action === "proctor_event") {
      const testId = String(body.test_id || "");
      const eventType = String(body.event_type || "heartbeat");
      const allowedTypes = new Set([
        "tab_switch", "window_blur", "paste_attempt", "copy_attempt",
        "context_menu", "devtools_shortcut", "fullscreen_exit", "session_start", "heartbeat",
      ]);
      if (!testId || !allowedTypes.has(eventType)) {
        return respond({ success: false, error: "Invalid proctor event" }, 400);
      }
      const { data: test } = await sb
        .from("cefr_defense_tests").select("*").eq("id", testId).maybeSingle();
      if (!test) return respond({ success: false, error: "Test not found" }, 404);
      const staffView = await staffHolds(test.student_id);
      if (!staffView && ownStudent?.id !== test.student_id) {
        return respond({ success: false, error: "Not your test" }, 403);
      }
      if (test.status === "graded") {
        return respond({ success: true, ignored: "graded" });
      }

      const now = new Date().toISOString();
      const stageLabel = typeof body.stage_label === "string" ? body.stage_label.slice(0, 120) : null;
      const phase = typeof body.phase === "string" ? body.phase.slice(0, 40) : null;
      const questionNum = Number.isFinite(Number(body.question_num)) ? Math.max(0, Math.round(Number(body.question_num))) : null;
      const skill = typeof body.skill === "string" ? body.skill.slice(0, 40) : null;
      const focused = typeof body.focused === "boolean"
        ? body.focused
        : !(eventType === "tab_switch" || eventType === "window_blur");
      const rawDetails = body.details && typeof body.details === "object" && !Array.isArray(body.details)
        ? body.details as Record<string, unknown>
        : {};
      const severity =
        eventType === "paste_attempt" || eventType === "tab_switch" || eventType === "devtools_shortcut"
          ? "high"
          : eventType === "window_blur" || eventType === "copy_attempt" || eventType === "fullscreen_exit"
            ? "warning"
            : "info";

      const isFlag = ["paste_attempt", "tab_switch", "window_blur", "copy_attempt", "devtools_shortcut", "fullscreen_exit"].includes(eventType);
      const isPaste = eventType === "paste_attempt";
      const isAway = eventType === "tab_switch" || eventType === "window_blur";
      const clientEventId = typeof body.client_event_id === "string"
        ? body.client_event_id.slice(0, 80)
        : typeof rawDetails.client_event_id === "string"
          ? String(rawDetails.client_event_id).slice(0, 80)
          : null;

      try {
        let alreadyLogged = false;
        if (eventType !== "heartbeat") {
          // Deduplicate mobile keepalive + return-flush pairs by client_event_id so we
          // guarantee 100% delivery on iOS/Android while never double-counting one switch.
          if (clientEventId) {
            const { data: dupRows } = await sb
              .from("cefr_defense_proctor_events")
              .select("id, details")
              .eq("test_id", test.id)
              .eq("event_type", eventType)
              .contains("details", { client_event_id: clientEventId })
              .limit(1);
            if (dupRows && dupRows.length > 0) {
              alreadyLogged = true;
              const prevDetails = (dupRows[0].details && typeof dupRows[0].details === "object")
                ? dupRows[0].details as Record<string, unknown>
                : {};
              await sb
                .from("cefr_defense_proctor_events")
                .update({ details: { ...prevDetails, ...rawDetails } })
                .eq("id", dupRows[0].id);
            }
          }
          if (!alreadyLogged) {
            const { error: insErr } = await sb.from("cefr_defense_proctor_events").insert({
              test_id: test.id,
              student_id: test.student_id,
              class_id: test.class_id ?? null,
              event_type: eventType,
              severity,
              stage_label: stageLabel,
              details: rawDetails,
              created_at: now,
            });
            if (insErr) console.error("cefr-defense proctor insert error:", insErr.message);
          }
        }
        const patch: Record<string, unknown> = {
          live_focused: focused,
          live_last_seen_at: now,
          updated_at: now,
        };
        if (stageLabel !== null) patch.live_stage_label = stageLabel;
        if (phase !== null) patch.live_phase = phase;
        if (questionNum !== null) patch.live_question_num = questionNum;
        if (skill !== null) patch.live_skill = skill;
        if (isFlag && !alreadyLogged) patch.proctor_flag_count = Number(test.proctor_flag_count ?? 0) + 1;
        if (isPaste && !alreadyLogged) patch.proctor_paste_count = Number(test.proctor_paste_count ?? 0) + 1;
        if (isAway && !alreadyLogged) patch.proctor_away_count = Number(test.proctor_away_count ?? 0) + 1;
        const { error: updErr } = await sb.from("cefr_defense_tests").update(patch).eq("id", test.id);
        if (updErr) console.error("cefr-defense proctor test update error:", updErr.message);
        // Fan out a non-PII live pulse to Firebase RTDB so Teacher Live Monitor updates instantly
        // without opening a Supabase Postgres Realtime slot or polling every 5 seconds.
        void pushFirebaseLive("hec_live/defense_monitor/pulse", {
          updated_at: now,
          test_id: test.id,
          event_type: eventType,
          focused,
          flag_count: patch.proctor_flag_count ?? Number(test.proctor_flag_count ?? 0),
          away_count: patch.proctor_away_count ?? Number(test.proctor_away_count ?? 0),
        });
      } catch (e) {
        console.error("cefr-defense proctor_event error:", (e as Error)?.message ?? e);
      }

      return respond({ success: true, recorded: eventType !== "heartbeat" });
    }

    // ── ack_proctor_events (staff marks a student's alerts as reviewed) ──
    if (action === "ack_proctor_events") {
      if (!isStaff) return respond({ success: false, error: "Teachers/admins only" }, 403);
      const testId = String(body.test_id || "");
      if (!testId) return respond({ success: false, error: "test_id required" }, 400);
      const { data: test } = await sb
        .from("cefr_defense_tests").select("id, student_id").eq("id", testId).maybeSingle();
      if (!test) return respond({ success: false, error: "Test not found" }, 404);
      if (!(await staffHolds(test.student_id))) return notYours();

      const now = new Date().toISOString();
      const { error } = await sb
        .from("cefr_defense_proctor_events")
        .update({ acknowledged_by: user.id, acknowledged_at: now })
        .eq("test_id", testId)
        .is("acknowledged_at", null);
      if (error) return respond({ success: false, error: `Could not acknowledge alerts (${error.message})` }, 409);
      void pushFirebaseLive("hec_live/defense_monitor/pulse", {
        updated_at: now,
        test_id: testId,
        event_type: "ack",
        focused: true,
      });
      return respond({ success: true });
    }

    // ── live_monitor (staff-only real-time classroom stage & proctor view) ─
    if (action === "live_monitor") {
      if (!isStaff) return respond({ success: false, error: "Teachers/admins only" }, 403);
      const classFilter = typeof body.class_id === "string" && body.class_id && body.class_id !== "all"
        ? body.class_id
        : null;
      if (classFilter && !(await callerHoldsClass(sb, caller, classFilter))) {
        return notYours();
      }

      const recentCutoff = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
      let q = sb
        .from("cefr_defense_tests")
        .select("*")
        .or(`status.neq.graded,updated_at.gte.${recentCutoff}`)
        .order("updated_at", { ascending: false })
        .limit(120);
      if (classFilter) q = q.eq("class_id", classFilter);

      const { data: rawTests, error: tErr } = await q;
      if (tErr) throw tErr;
      const allTests = (rawTests || []) as any[];

      // Scope strictly to the caller's own classes when caller is not an admin
      const isAdmin = roles.has("admin");
      const allowedTests: any[] = [];
      for (const t of allTests) {
        if (isAdmin || (await staffHolds(t.student_id))) {
          allowedTests.push(t);
        }
      }

      if (!allowedTests.length) {
        return respond({ success: true, sessions: [], server_time: new Date().toISOString() });
      }

      const studentIds = [...new Set(allowedTests.map((t) => t.student_id))];
      const classIds = [...new Set(allowedTests.map((t) => t.class_id).filter(Boolean))];
      const testIds = allowedTests.map((t) => t.id);

      const [{ data: students }, { data: classesData }] = await Promise.all([
        sb.from("students").select("id, full_name").in("id", studentIds),
        classIds.length
          ? sb.from("classes").select("id, name").in("id", classIds)
          : Promise.resolve({ data: [] as any[] }),
      ]);

      let events: any[] = [];
      try {
        const { data: evRows, error: evErr } = await sb
          .from("cefr_defense_proctor_events")
          .select("*")
          .in("test_id", testIds)
          .order("created_at", { ascending: false })
          .limit(500);
        if (!evErr && evRows) events = evRows;
      } catch { /* migration pending */ }

      const nameById = new Map((students || []).map((s: any) => [s.id, s.full_name ?? "Student"]));
      const classById = new Map((classesData || []).map((c: any) => [c.id, c.name ?? "Class"]));
      const eventsByTest = new Map<string, any[]>();
      for (const ev of events) {
        const list = eventsByTest.get(ev.test_id) ?? [];
        if (list.length < 25) list.push(ev);
        eventsByTest.set(ev.test_id, list);
      }

      const sessions = allowedTests.map((t) => {
        const engine: "cat" | "staged" = t.engine === "cat" ? "cat" : "staged";
        const evList = eventsByTest.get(t.id) ?? [];
        const unack = evList.filter((e) => !e.acknowledged_at && e.event_type !== "session_start" && e.event_type !== "context_menu").length;

        // Derive accurate stage even before the student's first heartbeat arrives
        let stageLabel = t.live_stage_label as string | null;
        let phase = t.live_phase as string | null;
        let qNum = typeof t.live_question_num === "number" ? t.live_question_num : 0;
        let totalHint: number | null = null;

        if (t.status === "graded") {
          stageLabel = "Submitted for teacher review";
          phase = "submitted";
        } else if (engine === "cat") {
          const cs = t.cat_state as any;
          const answered = Array.isArray(cs?.asked) ? cs.asked.length : 0;
          if (!phase) phase = cs?.phase || "mcq";
          if (!stageLabel) {
            stageLabel = phase === "writing" ? "Writing tasks" : `Adaptive Q${answered + 1}`;
          }
          if (!qNum) qNum = phase === "writing" ? answered : answered + 1;
          totalHint = 25;
        } else {
          const st = Math.max(1, Number(t.current_stage) || 1);
          const stages = Array.isArray(t.stages) ? t.stages : [];
          const curStage = stages[st - 1];
          const itemCount = (curStage?.items?.length ?? 0) + (curStage?.writing_tasks?.length ?? 0);
          totalHint = itemCount || 8;
          if (!phase) phase = `stage_${st}`;
          if (!stageLabel) stageLabel = `Stage ${st} of 3`;
        }

        return {
          test_id: t.id,
          student_id: t.student_id,
          student_name: nameById.get(t.student_id) ?? "Student",
          class_id: t.class_id ?? null,
          class_name: t.class_id ? (classById.get(t.class_id) ?? "Class") : "No class",
          target_level: t.target_level,
          engine,
          status: t.status,
          live_stage_label: stageLabel ?? "Starting test",
          live_phase: phase ?? "mcq",
          live_question_num: qNum,
          live_total_hint: totalHint,
          live_skill: t.live_skill ?? null,
          live_focused: t.status === "graded" ? true : (t.live_focused ?? true),
          live_last_seen_at: t.live_last_seen_at ?? t.updated_at,
          started_at: t.created_at,
          updated_at: t.updated_at,
          proctor_flag_count: Number(t.proctor_flag_count ?? 0),
          proctor_paste_count: Number(t.proctor_paste_count ?? 0),
          proctor_away_count: Number(t.proctor_away_count ?? 0),
          unacknowledged_count: unack,
          events: evList,
        };
      });

      return respond({ success: true, sessions, server_time: new Date().toISOString() });
    }

    return respond({ success: false, error: `Unknown action: ${action}` }, 400);
  } catch (error) {
    console.error("cefr-defense error:", error);
    return respond({ success: false, error: (error as Error).message }, 500);
  }
});
