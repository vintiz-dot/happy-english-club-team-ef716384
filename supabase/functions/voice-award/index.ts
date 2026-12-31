/**
 * voice-award - the voice points assistant's ears (owner, 27 Nov 2026).
 *
 * The browser heard the wake word "HEC" and recorded ~4 s after it. This
 * function asks Gemini what was said and checks the answer against the
 * children marked Present / Late in the lesson running now
 * (_lib/voice-award-parse.ts). IT WRITES NOTHING: the browser saves through
 * awardPoints as the teacher, so RLS stays the boundary. Audio is never
 * stored or logged.
 *
 * Every read is made with the CALLER's own client (their JWT), never the
 * service role. Secrets: GEMINI_API_KEY; VOICE_AWARD_MODEL (optional: a model for
 * this function alone), else GEMINI_MODEL (optional).
 * Contract: src/lib/voiceAward/types.ts.
 *
 * The register (owner, 11 Dec 2026, "Give at once, hold absent children"): a register nobody has saved
 * holds every enrolled child as Present, so points are given at once, as before. A child marked Absent
 * or Excused can be named too; the answer then carries `parse.waiting` and the browser keeps the points
 * until the register says the child is in the room (src/lib/voiceAward/waiting.ts).
 *
 * Asking (11 Dec 2026, _lib/voice-award-ask.ts): the thinking setting the model
 * takes (never one it refuses), a second ask beside a slow first one, a failed
 * or cut-off answer asked again, all within 11 s; and the answer says how the
 * ask went (`svc`, `why`) so the record of tries can tell slow from broken.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireSpender, type SpendGate } from "../_lib/ai-gate.ts";
import { cleanNicknames } from "../_lib/student-name.ts";
import {
  buildPrompt,
  checkAnswer,
  GEMINI_RESPONSE_SCHEMA,
  type RosterEntry,
} from "../_lib/voice-award-parse.ts";
import { askWithHedge, readAnswerJson, rungName, thinkingLadder, type AttemptResult, type ThinkingRung } from "../_lib/voice-award-ask.ts";
import { recordLlmUsage, resolveTaskConfig } from "../_lib/llm-router.ts";

// A teacher or admin; a command is a few seconds long, a lesson has hundreds.
const GATE: SpendGate = { name: "voice-award", roles: ["teacher", "admin"], limit: 120, windowMs: 10 * 60_000 };

const DEFAULT_VOICE_MODEL = Deno.env.get("VOICE_AWARD_MODEL") || Deno.env.get("GEMINI_MODEL") || "gemini-3.8-flash";
let GEMINI_MODEL = DEFAULT_VOICE_MODEL;
// Thinking counts toward this cap. 300 left no room for the answer after a long think (10 Dec 2026:
// a cut-off answer read as "I could not understand that"); the answer itself is under 100 tokens.
const MAX_OUTPUT_TOKENS = 700;
const MAX_AUDIO_BYTES = 350_000;
// The thinking settings this model may take, lightest first; `rung` is the one that last worked
// (kept while this instance lives, so a refused setting costs one extra request, once).
let LADDER: ThinkingRung[] = thinkingLadder(GEMINI_MODEL);
let rung = 0;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const fail = (code: string, error: string, more: Record<string, unknown> = {}) => reply({ ok: false, code, error, ...more });

/** Today's date and the minute of the day in Hanoi. */
function hanoiNow(): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date());
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "0";
  return { date: `${g("year")}-${g("month")}-${g("day")}`, minutes: Number(g("hour")) * 60 + Number(g("minute")) };
}
const minutesOf = (t: string) => {
  const [h, m] = String(t).split(":");
  return Number(h) * 60 + Number(m);
};

/** base64 -> byte length without decoding it. */
function base64Bytes(b64: string): number {
  const pad = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.floor((b64.length * 3) / 4) - pad;
}

function askGemini(key: string, audioBase64: string, prompt: string, thinking: ThinkingRung, signal: AbortSignal): Promise<Response> {
  const generationConfig: Record<string, unknown> = {
    temperature: 0,
    responseMimeType: "application/json",
    responseSchema: GEMINI_RESPONSE_SCHEMA,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
  };
  if (thinking) generationConfig.thinkingConfig = thinking;
  return fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal,
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: "audio/wav", data: audioBase64 } }, { text: prompt }] }],
        generationConfig,
      }),
    },
  );
}

/** What one ask brought back, for the record of tries (numbers and names of settings, never the sound). */
interface Heard {
  json: Record<string, unknown>;
  askMs: number;
  level: string;
  finish: string | null;
  thoughts: number | null;
}

/** One ask. A 400 is the model refusing the thinking setting: the next lighter one is tried, and the one that works is remembered. */
async function askOnce(key: string, audio: string, prompt: string, signal: AbortSignal): Promise<AttemptResult<Heard>> {
  const t = Date.now();
  let used = Math.min(rung, LADDER.length - 1);
  let res = await askGemini(key, audio, prompt, LADDER[used], signal);
  while (res.status === 400 && used < LADDER.length - 1) {
    await res.body?.cancel().catch(() => undefined);
    used++;
    res = await askGemini(key, audio, prompt, LADDER[used], signal);
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => undefined);
    console.error(`voice-award: Gemini answered ${res.status} (${GEMINI_MODEL}, thinking ${rungName(LADDER[used])})`);
    // Asking again cannot help a refused request, a refused key or a model that does not exist.
    return { ok: false, why: `http_${res.status}`, fatal: [400, 401, 403, 404].includes(res.status) };
  }
  if (used !== rung) {
    console.error(`voice-award: ${GEMINI_MODEL} refused thinking ${rungName(LADDER[rung])}; using ${rungName(LADDER[used])}`);
    rung = used;
  }
  const out = await res.json().catch(() => null);
  const cand = out?.candidates?.[0];
  const text = cand?.content?.parts?.map((p: any) => (p?.thought ? "" : p?.text ?? "")).join("") ?? "";
  const finish = typeof cand?.finishReason === "string" ? cand.finishReason : null;
  const thoughts = typeof out?.usageMetadata?.thoughtsTokenCount === "number" ? out.usageMetadata.thoughtsTokenCount : null;
  const json = readAnswerJson(text);
  if (!json) {
    // No sound and no words are logged: only how the answer ended.
    console.error(`voice-award: no usable answer (finish ${finish ?? "?"}, thinking tokens ${thoughts ?? "?"}, ${text.length} chars)`);
    return { ok: false, why: finish === "MAX_TOKENS" ? "cut_off" : "empty" };
  }
  return { ok: true, value: { json, askMs: Date.now() - t, level: rungName(LADDER[used]), finish, thoughts } };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  const t0 = Date.now();

  const spender = await requireSpender(req, corsHeaders, GATE);
  if (spender instanceof Response) return spender;

  try {
    const body = await req.json().catch(() => null);
    const classId = body?.classId;
    const sessionId = body?.sessionId;
    const audio = body?.audioBase64;
    if (!UUID.test(String(classId)) || !UUID.test(String(sessionId))) return fail("bad_audio", "Missing class or lesson.");
    if (body?.mime !== "audio/wav" || typeof audio !== "string" || audio.length < 100 || !/^[A-Za-z0-9+/]+={0,2}$/.test(audio)) {
      return fail("bad_audio", "The recording was not readable.");
    }
    if (base64Bytes(audio) > MAX_AUDIO_BYTES) return fail("bad_audio", "The recording is too long.");

    const key = Deno.env.get("GEMINI_API_KEY");
    if (!key) return fail("model_failed", "The listening service is not set up.", { why: "no_key" });

    // The caller's own client: RLS is the boundary for everything read here.
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
      auth: { persistSession: false },
    });

    const [sessRes, teachRes, attRes] = await Promise.all([
      sb.from("sessions").select("id, class_id, date, start_time, end_time, status, teacher_id").eq("id", sessionId).maybeSingle(),
      sb.rpc("is_teacher_of_class", { user_id: spender.userId, class_id: classId }),
      // Every mark, not only Present and Late (11 Dec 2026): a child marked Absent or Excused can be named, and
      // the answer then says "waiting", so the browser keeps the points until the register changes. Nothing
      // is saved for a child who is not marked Present or Late.
      sb.from("attendance").select("student_id, status, students ( id, full_name )").eq("session_id", sessionId).in("status", ["Present", "Late", "Absent", "Excused"]),
    ]);

    const s: any = sessRes.data;
    const now = hanoiNow();
    // From 10 minutes before the start until the end of that day in Hanoi: covers pre-class setup
    // and after class too (owner, 5 Dec & 16 Dec 2026). Same rule as src/lib/voiceAward/lessonNow.ts lessonsOpenForPoints.
    const LESSON_OPEN_EARLY_MIN = 10;
    const lessonOk = !!s && s.class_id === classId && s.status !== "Canceled" && s.date === now.date &&
      now.minutes >= minutesOf(s.start_time) - LESSON_OPEN_EARLY_MIN;
    if (!lessonOk) return fail("no_lesson", "This class has no lesson today that has started.");

    const teaches = teachRes.data === true || spender.roles.has("admin");
    if (!teaches) return fail("not_teacher", "You do not teach this class.");

    const seen = new Set<string>();
    const roster: RosterEntry[] = [];
    const away: RosterEntry[] = [];
    for (const r of (attRes.data ?? []) as any[]) {
      const st = Array.isArray(r.students) ? r.students[0] : r.students;
      if (!st?.id || !st.full_name || seen.has(st.id)) continue;
      seen.add(st.id);
      if (r.status === "Absent" || r.status === "Excused") away.push({ id: st.id, fullName: String(st.full_name), mark: r.status });
      else roster.push({ id: st.id, fullName: String(st.full_name) });
    }
    if (!roster.length && !away.length) return fail("no_attendance", "No child is on this lesson's register yet.");
    // The children in the room first, then the ones marked away.
    roster.sort((a, b) => a.fullName.localeCompare(b.fullName));
    away.sort((a, b) => a.fullName.localeCompare(b.fullName));
    roster.push(...away);
    // Class nicknames (20261210030000) so "HEC, five points to Sushi" finds Vũ Bảo Yến (Sushi). Optional:
    // before that migration, or if the read fails, the roster is the official names alone.
    const nickRes = await sb.from("student_nicknames").select("student_id, nickname").in("student_id", roster.map((r) => r.id));
    if (!nickRes.error) {
      for (const e of roster) {
        e.nicknames = cleanNicknames((nickRes.data ?? []).filter((n: any) => n.student_id === e.id), e.fullName);
      }
    }

    const vCfg = await resolveTaskConfig("voice-award", {
      provider: "google",
      modelId: DEFAULT_VOICE_MODEL,
      mode: "fast",
    });
    const nextVoiceModel = vCfg.hasOverride && vCfg.provider === "google" ? vCfg.modelId : DEFAULT_VOICE_MODEL;
    if (nextVoiceModel !== GEMINI_MODEL) {
      GEMINI_MODEL = nextVoiceModel;
      LADDER = thinkingLadder(GEMINI_MODEL);
      rung = 0;
    }

    // The talk key or button (10 Dec 2026): the clip may hold no wake word.
    const prompt = buildPrompt(roster, { talkKey: body?.trigger === "key" || body?.trigger === "button" });
    const asked = await askWithHedge<Heard>((_n, signal) => askOnce(key, audio, prompt, signal));
    if (asked.ok === false) {
      console.error(`voice-award: no answer after ${asked.tries} ask(s) in ${asked.ms} ms: ${asked.why}`);
      const slow = asked.why === "timeout";
      return fail("model_failed", slow ? "The listening service took too long." : "The listening service could not answer.", {
        why: asked.why, tries: asked.tries, ms: Date.now() - t0, model: GEMINI_MODEL,
      });
    }

    recordLlmUsage({
      taskKey: "voice-award",
      provider: "google",
      modelId: GEMINI_MODEL,
      mode: asked.value.level,
      inputTokens: 420,
      outputTokens: 60 + (asked.value.thoughts ?? 0),
      reasoningTokens: asked.value.thoughts ?? 0,
      audioSeconds: 4,
      latencyMs: asked.value.askMs,
      status: "ok",
    });

    const parse = checkAnswer(asked.value.json, roster);
    return reply({
      ok: true,
      parse,
      ms: Date.now() - t0,
      // Was the register saved when this was said (the lesson is Held)? For the record of tries only:
      // a point is given either way, unless the child is marked away (parse.waiting).
      register: { saved: s.status === "Held" },
      svc: {
        model: GEMINI_MODEL,
        level: asked.value.level,
        tries: asked.tries,
        askMs: asked.value.askMs,
        ...(asked.value.finish ? { finish: asked.value.finish } : {}),
        ...(asked.value.thoughts !== null ? { thoughts: asked.value.thoughts } : {}),
      },
    });
  } catch (e) {
    console.error("voice-award failed:", e instanceof Error ? e.message : "unknown");
    return fail("model_failed", "Something went wrong. Please say it again.", { why: "crashed", ms: Date.now() - t0 });
  }
});
