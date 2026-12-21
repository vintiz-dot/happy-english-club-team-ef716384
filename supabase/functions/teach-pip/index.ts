/**
 * teach-pip Edge Function - a child teaches Pip an idea from their lessons (owner, 10 Dec 2026).
 *
 * Pip is the school's mascot, a bird of seven, who ONLY ASKS: "why?", "can you give me an example?", "what if?".
 * The child speaks (the browser's ear writes the words), this function asks the model for Pip's next question,
 * and the browser reads it aloud. Pip never teaches, corrects, praises or marks: the rules, the fixed opening and
 * closing lines and every check on what the model returns are in _lib/teach-pip.ts.
 *
 * Actions (POST, JSON):
 *   start { student_id, class_id, topic }   opens today's talk, or gives it back if it is still open.
 *                                           One talk a child a day; no model call (Pip's first line is fixed).
 *   turn  { talk_id, said, seconds? }       saves what the child said and answers with Pip's next question, or
 *                                           with the closing line when the talk is over.
 *   stop  { talk_id, seconds? }             the child left: the talk ends with what was said so far.
 *   draft { talk_id }                       staff only: (re)make the teacher's draft for a talk.
 *
 * Who: the child's own login or family, or a teacher of the child (start / turn / stop); a teacher of the class
 * or an admin (draft). Teach Pip is OFF until an admin switches it on (pip_settings), because every talk spends
 * the school's Claude credit.
 *
 * The result of a talk is a DRAFT for the teacher (pip_talks.draft, staff only). The child and the family see
 * nothing about how it went until the teacher approves (pip_review).
 */
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.75.0";
import { callerHoldsClass, callerHoldsStudent, callerOwnsStudent, type CallerIdentity } from "../_lib/auth.ts";
import { isStaff, requireSpender, type SpendGate } from "../_lib/ai-gate.ts";
import { askClaudeJson } from "../_lib/claude-json.ts";
import {
  CLOSING, CONCERN_CLOSING, DRAFT_SCHEMA, DRAFT_SYSTEM, PIP_TURNS_MAX, TURN_SCHEMA, TURN_SYSTEM,
  cleanDraft, cleanSaid, cleanSay, cleanTopic, draftPrompt, openingLine, turnPrompt,
  type PipTopic, type PipTurn,
} from "../_lib/teach-pip.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// A talk is a start and at most ten turns; a family with three children fits, a script does not.
const GATE: SpendGate = { name: "teach-pip", limit: 45, windowMs: 10 * 60_000 };
/** Pip stops only after the child has had a fair go, whatever the model says. */
const MIN_TURNS_BEFORE_DONE = 3;

/** A child is waiting for Pip: after this long Pip asks a plain question instead of the model's. */
const TURN_WAIT_MS = 20_000;
const within = <T>(work: Promise<T>, ms: number): Promise<T> =>
  Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error(`no answer in ${ms} ms`)), ms))]);

const hanoiDay = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Talk {
  id: string; student_id: string; class_id: string; day: string; unit_key: string; unit_title: string; question: string;
  ideas: string[]; words: string[]; level: number; status: string; child_turns: number; tokens_in: number; tokens_out: number;
}
const topicOf = (t: Talk): PipTopic => ({ key: t.unit_key, title: t.unit_title, question: t.question, ideas: t.ideas, words: t.words ?? [], level: t.level });

async function mayTalk(sb: SupabaseClient, caller: CallerIdentity, studentId: string): Promise<boolean> {
  if (await callerOwnsStudent(sb, caller, studentId)) return true;
  return isStaff(caller) && (await callerHoldsStudent(sb, caller, studentId));
}

async function turnsOf(sb: SupabaseClient, talkId: string): Promise<PipTurn[]> {
  const { data, error } = await sb.from("pip_turns").select("n, who, said").eq("talk_id", talkId).order("n");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: any) => ({ who: r.who === "pip" ? "pip" : "child", said: String(r.said) }));
}

/** The ideas (1-based) a teacher has already approved as explained in this child's earlier talks about the unit. */
async function taughtBefore(sb: SupabaseClient, t: Talk): Promise<number[]> {
  const { data } = await sb.from("pip_talks").select("covered")
    .eq("student_id", t.student_id).eq("unit_key", t.unit_key).eq("status", "reviewed");
  const all = new Set<number>();
  for (const r of data ?? []) for (const n of (r as any).covered ?? []) all.add(Number(n));
  const list = [...all].filter((n) => n >= 1 && n <= t.ideas.length).sort((a, b) => a - b);
  // Every idea approved already: today's talk goes over all of them again.
  return list.length >= t.ideas.length ? [] : list;
}

async function addTokens(sb: SupabaseClient, t: Talk, usage: { input_tokens: number; output_tokens: number }) {
  t.tokens_in += usage.input_tokens;
  t.tokens_out += usage.output_tokens;
  await sb.from("pip_talks").update({ tokens_in: t.tokens_in, tokens_out: t.tokens_out }).eq("id", t.id);
}

/** The teacher's draft for a talk: made once the talk has ended, kept beside it, never shown to the child. */
async function makeDraft(sb: SupabaseClient, t: Talk): Promise<unknown> {
  const turns = await turnsOf(sb, t.id);
  if (!turns.some((x) => x.who === "child")) return null;
  const topic = topicOf(t);
  const res = await askClaudeJson<unknown>({
    system: DRAFT_SYSTEM,
    content: [{ type: "text", text: draftPrompt(topic, turns) }],
    schema: DRAFT_SCHEMA,
    maxTokens: 6000,
    effort: "medium",
    task: "teach-pip:draft",
  });
  const draft = { ...cleanDraft(res.data, topic.ideas.length, turns), model: res.model, made_at: new Date().toISOString() };
  const { error } = await sb.from("pip_talks").update({ draft }).eq("id", t.id);
  if (error) throw new Error(error.message);
  await addTokens(sb, t, res.usage);
  return draft;
}

function inBackground(work: Promise<unknown>) {
  const guarded = work.catch((e) => console.error("teach-pip background:", e instanceof Error ? e.message : e));
  const er = (globalThis as any).EdgeRuntime;
  if (er?.waitUntil) er.waitUntil(guarded);
}

/** Ends the talk (points are decided in pip_close) and starts the teacher's draft. */
async function endTalk(sb: SupabaseClient, t: Talk, seconds: number): Promise<number> {
  const { data, error } = await sb.rpc("pip_close", { p_talk: t.id, p_seconds: Math.round(seconds) || 0 });
  if (error) throw new Error(error.message);
  inBackground(makeDraft(sb, t));
  return Number((data as any)?.points ?? 0);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const spender = await requireSpender(req, corsHeaders, GATE);
  if (spender instanceof Response) return spender;
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Body must be JSON" }, 400);
  }
  const action = String(body.action ?? "");
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    // ---------------------------------------------------------------- the teacher's draft
    if (action === "draft") {
      const talkId = String(body.talk_id ?? "");
      if (!UUID.test(talkId)) return json({ error: "talk_id is required" }, 400);
      const { data: t } = await sb.from("pip_talks").select("*").eq("id", talkId).maybeSingle();
      if (!t) return json({ error: "No such talk" }, 404);
      if (!isStaff(spender) || !(await callerHoldsClass(sb, spender, (t as Talk).class_id))) return json({ error: "Not your class" }, 403);
      const draft = await makeDraft(sb, t as Talk);
      return draft ? json({ draft }) : json({ error: "Nothing was said in this talk" }, 400);
    }

    const { data: settings } = await sb.from("pip_settings").select("enabled").maybeSingle();
    if (!settings?.enabled) return json({ error: "Teach Pip is switched off", off: true }, 403);

    // ---------------------------------------------------------------- start
    if (action === "start") {
      const studentId = String(body.student_id ?? ""), classId = String(body.class_id ?? "");
      if (!UUID.test(studentId) || !UUID.test(classId)) return json({ error: "student_id and class_id are required" }, 400);
      if (!(await mayTalk(sb, spender, studentId))) return json({ error: "Not your child" }, 403);
      const { data: enrolled } = await sb.rpc("speak__enrolled", { p_student: studentId, p_class: classId });
      if (enrolled !== true) return json({ error: "Not in this class" }, 403);

      const day = hanoiDay();
      const today = async () => (await sb.from("pip_talks").select("*").eq("student_id", studentId).eq("day", day).maybeSingle()).data as Talk | null;
      let t = await today();
      if (!t) {
        const topic = cleanTopic(body.topic);
        if (!topic) return json({ error: "This unit has nothing for Pip to ask about yet" }, 400);
        const { data: made, error } = await sb.from("pip_talks").insert({
          student_id: studentId, class_id: classId, day, unit_key: topic.key, unit_title: topic.title, question: topic.question,
          ideas: topic.ideas, words: topic.words, level: topic.level, started_by: spender.userId || null,
        }).select("*").maybeSingle();
        if (error || !made) {
          // Two taps at once: the other one made today's talk.
          t = await today();
          if (!t) return json({ error: "Could not start the talk" }, 500);
        } else {
          t = made as Talk;
          const { error: e2 } = await sb.from("pip_turns").insert({ talk_id: t.id, n: 1, who: "pip", said: openingLine(topic) });
          if (e2) return json({ error: "Could not start the talk" }, 500);
        }
      }
      if (t.status !== "open") return json({ error: "Pip has had today's talk. Come back tomorrow.", done_today: true }, 409);
      const turns = await turnsOf(sb, t.id);
      return json({ talk_id: t.id, unit_key: t.unit_key, unit_title: t.unit_title, turns, turns_left: Math.max(0, PIP_TURNS_MAX - t.child_turns) });
    }

    // ---------------------------------------------------------------- turn / stop
    if (action !== "turn" && action !== "stop") return json({ error: "Unknown action" }, 400);
    const talkId = String(body.talk_id ?? "");
    if (!UUID.test(talkId)) return json({ error: "talk_id is required" }, 400);
    const { data: row } = await sb.from("pip_talks").select("*").eq("id", talkId).maybeSingle();
    const t = row as Talk | null;
    if (!t) return json({ error: "No such talk" }, 404);
    if (!(await mayTalk(sb, spender, t.student_id))) return json({ error: "Not your child" }, 403);
    const seconds = Math.min(3600, Math.max(0, Number(body.seconds) || 0));

    if (action === "stop") {
      // Nothing said yet: the talk stays open, so the child can come back to it today.
      if (t.status !== "open" || t.child_turns === 0) return json({ ended: t.status !== "open", points: 0 });
      return json({ ended: true, points: await endTalk(sb, t, seconds) });
    }

    if (t.status !== "open" || t.day !== hanoiDay()) return json({ error: "This talk is over", ended: true }, 409);
    const said = cleanSaid(body.said);
    if (!said) return json({ error: "Nothing was heard" }, 400);

    const turns = await turnsOf(sb, t.id);
    const add = async (who: "pip" | "child", text: string) => {
      turns.push({ who, said: text });
      const { error } = await sb.from("pip_turns").insert({ talk_id: t.id, n: turns.length, who, said: text });
      if (error) throw new Error(error.message);
    };
    await add("child", said);
    t.child_turns += 1;
    {
      const { error } = await sb.from("pip_talks").update({ child_turns: t.child_turns }).eq("id", t.id);
      if (error) throw new Error(error.message);
    }

    const finish = async (line: string) => {
      await add("pip", line);
      return json({ say: line, ended: true, points: await endTalk(sb, t, seconds), turns_left: 0 });
    };
    if (t.child_turns >= PIP_TURNS_MAX) return await finish(CLOSING);

    // Pip's next question. If the model cannot be asked, Pip still asks a plain one: the child keeps talking.
    let say = cleanSay("", t.level, t.child_turns), done = false, concern = false;
    try {
      const res = await within(askClaudeJson<{ say: string; done: boolean; concern: boolean }>({
        system: TURN_SYSTEM,
        content: [{ type: "text", text: turnPrompt(topicOf(t), turns, await taughtBefore(sb, t)) }],
        schema: TURN_SCHEMA,
        maxTokens: 2000,
        effort: "low",
        task: "teach-pip:turn",
      }), TURN_WAIT_MS);
      say = cleanSay(res.data?.say, t.level, t.child_turns);
      done = res.data?.done === true;
      concern = res.data?.concern === true;
      await addTokens(sb, t, res.usage);
    } catch (e) {
      console.error("teach-pip turn: the model was not asked:", e instanceof Error ? e.message : e);
    }

    if (concern) {
      await sb.from("pip_talks").update({ concern: true }).eq("id", t.id);
      return await finish(CONCERN_CLOSING);
    }
    if (done && t.child_turns >= MIN_TURNS_BEFORE_DONE) return await finish(CLOSING);
    await add("pip", say);
    return json({ say, ended: false, turns_left: PIP_TURNS_MAX - t.child_turns });
  } catch (e) {
    console.error("teach-pip:", e instanceof Error ? e.message : e);
    return json({ error: "Pip could not answer. Please try again." }, 500);
  }
});
