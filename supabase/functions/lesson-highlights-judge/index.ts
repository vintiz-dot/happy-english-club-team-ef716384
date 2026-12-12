/**
 * lesson-highlights-judge - drafts a lesson's highlight cards (docs/LESSON_HIGHLIGHTS_BUILD.md, WP4).
 *
 * The lesson monitor server sends the moments it transcribed (around speaker taps, stars and awards), with each
 * word flagged by whether both engines agreed on it. This function:
 *   1. lets only an admin through for a live run (the lesson monitor's job account), after requireSpender;
 *   2. loads the lesson's facts ITSELF, as the caller: the class, who was marked Present / Late, who is enrolled,
 *      whose family said no to the reception screen, the lesson plan's targets. Nothing the caller says about
 *      who may be shown is believed;
 *   3. measures each moment in code on agreed words (`_lib/lesson-highlights.ts`) and asks Claude, once, to choose a
 *      span of words per moment, judge it and translate it. The model never writes the English line: code copies
 *      the span's words and takes out only the fixed fillers;
 *   4. picks at most one card per child (every child present may have one) and writes them as DRAFTS with the run's class-level
 *      figures. A person on the lesson's staff approves them (lesson_highlights_decide) before the TV shows any.
 *
 * Rerunnable: drafts nobody decided are replaced; approved and removed cards are never touched, and their children
 * get no new draft. A refusal or a reply of the wrong shape fails the run and writes no card. Until migration
 * 20261201180000 is pasted the tables are missing and the answer is `failed` with a plain reason.
 *
 * POST { session_id, recording_id, final: true, candidates: [{ key, student_id, source, t_start_ms, t_end_ms,
 *        words: [{ w, agree }] }], dry_run?, model? }      model is honoured only with dry_run
 *   -> { status: "ready" | "failed" | "skipped", reason?, cards, picks? (dry_run) }
 *   Register not taken yet (the lesson has no attendance row at all): nothing is judged or written, the run goes back
 *   to "live" with reason register_not_taken, and the answer is 200
 *   { status: "failed", reason: "The register has not been taken yet.", retry: true, cards: 0 }: ask again later.
 *
 * FILL-IN (owner, 7 Dec 2026: a highlight for every child present). POST { session_id, final: true, mode: "fill" }
 *   from the lesson's own staff (or an admin), after the teacher has named voices, tapped or seated children. The
 *   function reads the lines the teacher tied to each child (lesson_highlights_child_lines), judges them the same
 *   way, and adds ONE draft for each present child who has no card at all yet, through
 *   lesson_highlights_add_line_draft (which checks the quote is that child's own words from such a line). It never
 *   deletes or replaces a card and never writes the run directly. Stars, taps and awards keep coming first: the live
 *   run drafts those children, the fill-in only covers the rest.
 *
 * Logs carry codes and counts, never a child's name or words.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { requireSpender, type SpendGate } from "../_lib/ai-gate.ts";
import { askClaudeJson, ClaudeUnavailable } from "../_lib/claude-json.ts";
import {
  cleanCandidates, isUuid, lineCandidates, pickCards, prepare, promptFor, readVerdicts, SYSTEM_PROMPT, targetTerms, VERDICT_SCHEMA,
  type HlChildLine, type HlFacts, type HlPick, type HlStats, type HlTargets,
} from "../_lib/lesson-highlights.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// One call per lesson, two retries, and the owner's dry runs. Teachers only reach the fill-in (checked below).
const GATE: SpendGate = { name: "lesson-highlights-judge", roles: ["admin", "teacher"], limit: 30, windowMs: 10 * 60_000 };

/** The models a dry run may try. A live run uses HIGHLIGHTS_MODEL, else Sonnet. */
const DRY_RUN_MODELS = new Set(["claude-haiku-5-5", "claude-sonnet-5-5"]);
const DEFAULT_MODEL = "claude-sonnet-5-5";
const MAX_BODY_BYTES = 2_000_000;
// Up to 45 verdicts at 150-180 tokens each (Vietnamese is token-heavy), plus the model's thinking at low effort.
// A cut-off reply fails the whole lesson, so the cap is generous: it is billed by use, not by the cap.
const MAX_TOKENS = 20000;

const TABLES_MISSING = "The lesson highlights tables are not installed yet (migration 20261201180000 is not pasted).";

type Err = { code?: string; message?: string } | null;
const tableMissing = (e: Err) => !!e && (e.code === "PGRST205" || e.code === "42P01" || /schema cache|does not exist/i.test(e.message ?? ""));
const short = (s: string) => s.replace(/\s+/g, " ").trim().slice(0, 300);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const spender = await requireSpender(req, corsHeaders, GATE);
  if (spender instanceof Response) return spender;
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const declared = Number(req.headers.get("Content-Length") ?? "");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return json({ error: "The request is too large." }, 413);
  const text = await req.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return json({ error: "The request is too large." }, 413);
  let body: Record<string, unknown>;
  try { body = JSON.parse(text); } catch { return json({ error: "The body is not JSON." }, 400); }
  if (!body || typeof body !== "object") return json({ error: "The body is not an object." }, 400);
  const sid = body.session_id;
  if (!isUuid(sid)) return json({ error: "session_id must be a lesson id." }, 400);
  if (body.final !== true) return json({ error: "final must be true: the judge runs once, when the recording is complete." }, 400);
  const fill = body.mode === "fill";
  if (!fill && !spender.roles.has("admin")) return json({ error: "Not permitted" }, 403);
  if (!fill && !Array.isArray(body.candidates)) return json({ error: "candidates must be a list." }, 400);
  const recordingAsked = isUuid(body.recording_id) ? String(body.recording_id) : null;
  const dryRun = body.dry_run === true;
  const explicitDryModel = dryRun && typeof body.model === "string" && DRY_RUN_MODELS.has(body.model);
  const model = explicitDryModel
    ? (body.model as string)
    : (Deno.env.get("HIGHLIGHTS_MODEL") || DEFAULT_MODEL).slice(0, 80);

  // Everything is read and written as the caller: an admin may read the register and write runs and drafts; RLS
  // and the cards' guard trigger stay the boundary. No service key is used here.
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
  });

  try {
    return await (fill ? fillIn() : judge());
  } catch (e) {
    console.error("lesson-highlights-judge: unexpected", e instanceof Error ? e.name : "error");
    return json({ status: "failed", reason: "The judge stopped on an unexpected error.", cards: 0 }, 500);
  }

  async function judge(): Promise<Response> {
    const sess = await sb.from("sessions").select("id, class_id, date, status").eq("id", sid).maybeSingle();
    if (sess.error) return json({ status: "failed", reason: "The lesson could not be read.", cards: 0 }, 503);
    if (!sess.data) return json({ status: "failed", reason: "There is no such lesson.", cards: 0 }, 404);
    const lesson = sess.data as { id: string; class_id: string; date: string; status: string };

    // The run row: also the check that the tables exist.
    const runRead = await sb.from("lesson_highlight_runs").select("id, status").eq("session_id", sid).maybeSingle();
    if (runRead.error) {
      if (tableMissing(runRead.error)) {
        if (!dryRun) return json({ status: "failed", reason: TABLES_MISSING, cards: 0 });
      } else return json({ status: "failed", reason: "The highlights run could not be read.", cards: 0 }, 503);
    }

    // The recording named must be this lesson's; anything else is left out of the run rather than trusted.
    let recordingId: string | null = null;
    if (recordingAsked) {
      const r = await sb.from("class_recordings").select("id, session_id, armed_session_id").eq("id", recordingAsked).maybeSingle();
      const row = r.data as { id: string; session_id: string | null; armed_session_id: string | null } | null;
      if (row && (row.session_id ?? row.armed_session_id) === sid) recordingId = row.id;
    }

    const { candidates, dropped: malformed } = cleanCandidates(body.candidates);

    const writeRun = async (status: "live" | "judging" | "ready" | "failed" | "skipped", fields: { reason?: string | null;
      stats?: HlStats; usage?: unknown; model?: string | null } = {}) => {
      if (dryRun) return null;
      const { error } = await sb.from("lesson_highlight_runs").upsert({
        session_id: sid,
        class_id: lesson.class_id,
        // Left out when unknown, so a recording the lesson monitor stored earlier is kept.
        ...(recordingId ? { recording_id: recordingId } : {}),
        status,
        reason: fields.reason ? short(fields.reason) : null,
        moments: candidates.length,
        stats: fields.stats ?? {},
        model: fields.model ?? null,
        usage: fields.usage ?? null,
      }, { onConflict: "session_id" });
      if (error) console.error("lesson-highlights-judge: run write", error.code ?? "error");
      return error;
    };
    const fail = async (reason: string, extra: { usage?: unknown; model?: string | null } = {}) => {
      const e = await writeRun("failed", { reason, ...extra });
      if (tableMissing(e)) return json({ status: "failed", reason: TABLES_MISSING, cards: 0 });
      return json({ status: "failed", reason: short(reason), cards: 0 });
    };

    if (String(lesson.status) === "Canceled") {
      await writeRun("skipped", { reason: "The lesson was cancelled." });
      return json({ status: "skipped", reason: "The lesson was cancelled.", cards: 0 });
    }

    // --------------------------------------------------------------------------------- the lesson's facts
    const facts = await loadFacts(lesson);
    if ("error" in facts) return fail(facts.error);

    // No register yet: every child would drop as absent and the lesson would be skipped for good. Nothing is
    // judged or written; the run goes back to live so the lesson monitor asks again once the register is taken.
    if (facts.registerRows === 0) {
      const e = await writeRun("live", { reason: "register_not_taken" });
      if (tableMissing(e)) return json({ status: "failed", reason: TABLES_MISSING, cards: 0 });
      return json({ status: "failed", reason: "The register has not been taken yet.", retry: true, cards: 0 });
    }
    const targets = await loadTargets();

    const { prepared, stats, dropped } = prepare(candidates, facts, targets);
    console.log("lesson-highlights-judge: moments", JSON.stringify({ received: candidates.length, malformed, sent: prepared.length, dropped }));

    if (prepared.length === 0) {
      const reason = candidates.length === 0 ? "No moments were marked in this lesson."
        : "No child marked present had an English moment the judge could use.";
      if (dryRun) return json({ status: "skipped", reason, cards: 0, picks: [], model });
      await writeRun("judging");
      const del = await deleteDrafts();
      if (del) return fail("The earlier drafts could not be replaced.");
      const status = facts.decided.size > 0 ? "ready" : "skipped";
      await writeRun(status, { reason: status === "skipped" ? reason : null, stats });
      return json({ status, ...(status === "skipped" ? { reason } : {}), cards: 0 });
    }

    // --------------------------------------------------------------------------------- the judge
    let reply;
    try {
      reply = await askClaudeJson<unknown>({
        system: SYSTEM_PROMPT,
        content: [{ type: "text", text: promptFor(prepared, targets) }],
        schema: VERDICT_SCHEMA,
        strict: true,
        maxTokens: MAX_TOKENS,
        effort: "low",
        model,
        task: "lesson-highlights-judge",
        lockModel: explicitDryModel,
      });
    } catch (e) {
      const reason = e instanceof ClaudeUnavailable ? "The judge is not set up (no model key)."
        : e instanceof Error && /declined/i.test(e.message) ? "The model declined to judge this lesson."
        : e instanceof Error && /ran out of room/i.test(e.message) ? "The judge's reply was cut off."
        : e instanceof Error && /not valid JSON/i.test(e.message) ? "The judge's reply was not valid JSON."
        : "The judge could not be reached.";
      console.error("lesson-highlights-judge: model", e instanceof Error ? e.name : "error");
      if (dryRun) return json({ status: "failed", reason, cards: 0, model });
      return fail(reason, { model });
    }
    const usage = reply.usage;
    const usedModel = String(reply.model ?? model).slice(0, 80);
    const read = readVerdicts(reply.data);
    if (!read.ok) {
      if (dryRun) return json({ status: "failed", reason: read.reason, cards: 0, model: usedModel });
      return fail(read.reason, { usage, model: usedModel });
    }
    const { picks, rejected } = pickCards(prepared, read.verdicts, targets);
    console.log("lesson-highlights-judge: picked", JSON.stringify({ picks: picks.length, rejected: countBy(rejected.map((r) => r.reason)) }));

    if (dryRun) {
      return json({
        status: picks.length > 0 ? "ready" : "skipped",
        ...(picks.length > 0 ? {} : { reason: "No line passed the checks." }),
        cards: picks.length,
        picks,
        rejected,
        stats,
        model: usedModel,
        usage,
      });
    }

    // --------------------------------------------------------------------------------- the drafts
    // Judging first, so the final "ready" is a real change: its trigger replaces the teachers' bell with the new
    // count (a run left "ready" from an earlier pass would only get the add-only notice of the first card).
    await writeRun("judging", { usage, model: usedModel });
    const del = await deleteDrafts();
    if (del) return fail("The earlier drafts could not be replaced.", { usage, model: usedModel });
    let inserted = 0, refused = 0;
    for (const p of picks) {
      if (await insertCard(p)) inserted++;
      else refused++;
    }
    const refusedLine = `${refused} card${refused === 1 ? " was" : "s were"} refused by the database.`;
    if (picks.length > 0 && inserted === 0) return fail(refusedLine, { usage, model: usedModel });
    const status = inserted > 0 || facts.decided.size > 0 ? "ready" : "skipped";
    const reason = status === "skipped" ? "No line passed the checks." : refused > 0 ? refusedLine : null;
    const e = await writeRun(status, { reason, stats, usage, model: usedModel });
    if (e) return json({ status: "failed", reason: "The cards were drafted but the run could not be saved.", cards: inserted });
    return json({ status, ...(reason ? { reason } : {}), cards: inserted });
  }

  /** A draft for every present child with no card yet, from the lines the teacher tied to them. */
  async function fillIn(): Promise<Response> {
    const staff = await sb.rpc("lesson_report_staff_can", { p_session: sid });
    if (staff.error) return json({ status: "failed", reason: "Who may draft could not be checked.", cards: 0 }, 503);
    if (staff.data !== true) return json({ error: "Not permitted" }, 403);
    const sess = await sb.from("sessions").select("id, class_id, date, status").eq("id", sid).maybeSingle();
    if (sess.error) return json({ status: "failed", reason: "The lesson could not be read.", cards: 0 }, 503);
    if (!sess.data) return json({ status: "failed", reason: "There is no such lesson.", cards: 0 }, 404);
    const lesson = sess.data as { id: string; class_id: string; date: string; status: string };
    if (String(lesson.status) === "Canceled") return json({ status: "skipped", reason: "The lesson was cancelled.", cards: 0 });

    const facts = await loadFacts(lesson);
    if ("error" in facts) return json({ status: "failed", reason: facts.error, cards: 0 });
    if (facts.registerRows === 0) return json({ status: "failed", reason: "Take the register first, then try again.", cards: 0 });

    const got = await sb.rpc("lesson_highlights_child_lines", { p_session: sid });
    if (got.error) {
      const missing = /lesson_highlights_child_lines|schema cache|does not exist/i.test(got.error.message ?? "");
      return json({ status: "failed", reason: missing
        ? "Drafting for every child needs migration 20261207120000 (not pasted yet)."
        : "The lesson's lines could not be read.", cards: 0 }, missing ? 200 : 503);
    }
    // Every child who already has a card (draft, approved or removed) keeps it: they get nothing new.
    const skip = new Set([...facts.decided, ...facts.anyCard]);
    const candidates = lineCandidates((got.data ?? []) as HlChildLine[], skip);
    const targets = await loadTargets();
    const { prepared, dropped } = prepare(candidates, { ...facts, decided: skip }, targets);
    console.log("lesson-highlights-judge: fill moments", JSON.stringify({ lines: candidates.length, sent: prepared.length, dropped }));
    if (prepared.length === 0) {
      return json({ status: "skipped", reason: candidates.length === 0
        ? "No child without a highlight has a line you tied to them yet."
        : "No line long enough, in English, from a child without a highlight.", cards: 0 });
    }

    let reply;
    try {
      reply = await askClaudeJson<unknown>({
        system: SYSTEM_PROMPT,
        content: [{ type: "text", text: promptFor(prepared, targets) }],
        schema: VERDICT_SCHEMA,
        strict: true,
        maxTokens: MAX_TOKENS,
        effort: "low",
        model,
        task: "lesson-highlights-judge",
        lockModel: explicitDryModel,
      });
    } catch (e) {
      console.error("lesson-highlights-judge: fill model", e instanceof Error ? e.name : "error");
      return json({ status: "failed", reason: e instanceof ClaudeUnavailable ? "The judge is not set up (no model key)."
        : "The judge could not be reached. Try again in a minute.", cards: 0 });
    }
    const read = readVerdicts(reply.data);
    if (!read.ok) return json({ status: "failed", reason: read.reason, cards: 0 });
    const { picks, rejected } = pickCards(prepared, read.verdicts, targets);
    console.log("lesson-highlights-judge: fill picked", JSON.stringify({ picks: picks.length, rejected: countBy(rejected.map((r) => r.reason)) }));
    if (dryRun) return json({ status: picks.length ? "ready" : "skipped", cards: picks.length, picks, rejected, model: reply.model });

    let inserted = 0, refused = 0;
    for (const p of picks) {
      const { error } = await sb.rpc("lesson_highlights_add_line_draft", {
        p_session: sid, p_student: p.student_id, p_t_start_ms: p.t_start_ms, p_quote_en: p.quote_en,
        p_quote_vi: p.quote_vi, p_tag: p.tag, p_tag_word: p.tag_word, p_why: p.why,
      });
      if (error) { refused++; console.error("lesson-highlights-judge: line draft refused", error.code ?? "error"); }
      else inserted++;
    }
    const status = inserted > 0 ? "ready" : "skipped";
    const reason = inserted === 0 ? (picks.length ? "The drafts were refused." : "No line passed the checks.")
      : refused > 0 ? `${refused} draft${refused === 1 ? " was" : "s were"} refused.` : null;
    return json({ status, ...(reason ? { reason } : {}), cards: inserted });
  }

  async function loadFacts(lesson: { class_id: string; date: string }): Promise<(HlFacts & { registerRows: number; anyCard: Set<string> }) | { error: string }> {
    const [att, enr, decided] = await Promise.all([
      // Rows are made a month ahead as "Present" with nobody in marked_by: those are not a register anyone took.
      sb.from("attendance").select("student_id, status").eq("session_id", sid).not("marked_by", "is", null),
      sb.from("enrollments").select("student_id, start_date, end_date").eq("class_id", lesson.class_id),
      sb.from("lesson_highlight_cards").select("student_id, status").eq("session_id", sid),
    ]);
    if (att.error || enr.error) return { error: "The lesson's register could not be read." };
    if (decided.error && !tableMissing(decided.error)) return { error: "The lesson's cards could not be read." };

    const present = new Set<string>();
    for (const a of (att.data ?? []) as { student_id: string; status: string }[]) {
      if (a.status === "Present" || a.status === "Late") present.add(String(a.student_id).toLowerCase());
    }
    // Enrolled on the lesson's date (the cards' guard refuses anyone else) and still enrolled today (Hanoi).
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    const day = String(lesson.date).slice(0, 10);
    const enrolledOn = (d: string) => (e: { start_date: string | null; end_date: string | null }) =>
      (!e.start_date || String(e.start_date).slice(0, 10) <= d) && (!e.end_date || String(e.end_date).slice(0, 10) >= d);
    const rows = (enr.data ?? []) as { student_id: string; start_date: string | null; end_date: string | null }[];
    const onDay = new Set(rows.filter(enrolledOn(day)).map((e) => String(e.student_id).toLowerCase()));
    const now = new Set(rows.filter(enrolledOn(today)).map((e) => String(e.student_id).toLowerCase()));
    const enrolled = new Set([...onDay].filter((id) => now.has(id)));

    // Opt-outs: read for every child who could be drafted. A child the read does not return is treated as opted out.
    const optedOut = new Set<string>();
    const ids = [...present].filter((id) => enrolled.has(id));
    if (ids.length > 0) {
      const st = await sb.from("students").select("id, reception_video_opt_out").in("id", ids);
      if (st.error) return { error: "Whose families said no to the reception screen could not be read." };
      const seen = new Set<string>();
      for (const s of (st.data ?? []) as { id: string; reception_video_opt_out: boolean | null }[]) {
        const id = String(s.id).toLowerCase();
        seen.add(id);
        if (s.reception_video_opt_out !== false) optedOut.add(id);
      }
      for (const id of ids) if (!seen.has(id)) optedOut.add(id);
    }

    const done = new Set<string>();
    const anyCard = new Set<string>();
    for (const c of ((decided.error ? [] : decided.data) ?? []) as { student_id: string; status: string }[]) {
      anyCard.add(String(c.student_id).toLowerCase());
      if (c.status === "approved" || c.status === "removed") done.add(String(c.student_id).toLowerCase());
    }
    return { present, enrolled, optedOut, decided: done, anyCard, registerRows: (att.data ?? []).length };
  }

  /** The lesson plan's targets. A missing plan (or plan tables) means no targets, never a failure. */
  async function loadTargets(): Promise<HlTargets> {
    const none: HlTargets = { words: [], grammar: null, bigQuestion: null };
    const plan = await sb.from("session_lesson_plans").select("lesson_id, position").eq("session_id", sid);
    if (plan.error || !plan.data?.length) return none;
    const order = new Map<string, number>();
    for (const p of plan.data as { lesson_id: string; position: number }[]) order.set(p.lesson_id, Number(p.position) || 0);
    const cl = await sb.from("curriculum_lessons").select("id, vocabulary, words_in_context, grammar, big_question").in("id", [...order.keys()]);
    if (cl.error || !cl.data?.length) return none;
    const lessons = (cl.data as { id: string; vocabulary: string[] | null; words_in_context: string[] | null; grammar: string | null; big_question: string | null }[])
      .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
    return {
      words: targetTerms(lessons.flatMap((l) => l.vocabulary ?? []), lessons.flatMap((l) => l.words_in_context ?? [])).slice(0, 60),
      grammar: lessons.map((l) => l.grammar?.trim()).filter(Boolean).join("; ").slice(0, 400) || null,
      bigQuestion: lessons.map((l) => l.big_question?.trim()).filter(Boolean).join(" / ").slice(0, 300) || null,
    };
  }

  /** Drafts nobody decided are replaced; approved and removed cards stay. */
  async function deleteDrafts(): Promise<Err> {
    const { error } = await sb.from("lesson_highlight_cards").delete().eq("session_id", sid).eq("status", "draft");
    if (error) console.error("lesson-highlights-judge: draft delete", error.code ?? "error");
    return error;
  }

  async function insertCard(p: HlPick): Promise<boolean> {
    const { error } = await sb.from("lesson_highlight_cards").insert({
      session_id: sid,
      student_id: p.student_id,
      quote_en: p.quote_en,
      quote_vi: p.quote_vi,
      tag: p.tag,
      tag_word: p.tag_word,
      source: p.source,
      t_start_ms: p.t_start_ms,
      t_end_ms: p.t_end_ms,
      why: p.why,
    });
    // 23514: the guard refused (enrolment or opt-out changed meanwhile); 23505: a card for that child already exists.
    if (error) console.error("lesson-highlights-judge: card refused", error.code ?? "error");
    return !error;
  }
});

function countBy(xs: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const x of xs) out[x] = (out[x] ?? 0) + 1;
  return out;
}
