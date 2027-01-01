// Voice points: how the listening service is asked (11 Dec 2026). supabase/functions/_lib/voice-award-ask.ts
// and supabase/functions/voice-award/index.ts.
//
// Why: the record of tries for 10 Dec 2026 (the owner pasted Admin > Fix it: "6 of 13 voice commands were saved
// ... the listening service failed (2)"). Of 9 clips sent, 2 came back "model_failed" after 7.8 and 8.9 s and 1
// "I could not understand that"; every answer took 5 to 7 s. The edge logs show no Gemini error for the two
// failures: they were the function's own 6 s cut-off. Three faults, all in the function:
//   1. it asked for thinking level "minimal", which gemini-3.8-flash refuses (400), then asked again with no
//      level at all, the model's default "medium": two requests and a long think for every command;
//   2. the answer was capped at 300 tokens and thinking counts toward the cap, so a long think left a cut-off
//      answer, read as "I could not understand that";
//   3. one ask, cut off at 6 s, never asked again.
// Holds:
//   - the thinking setting sent first is one the model takes (never "minimal" to 3.8 Flash or 4 Argon), and a
//     400 walks down a ladder that ends with no setting at all;
//   - a second ask starts beside a slow first one and the first to answer wins; a failed ask is replaced at
//     once; never more than three asks; everything ends at the total time limit; a refused key is not asked again;
//   - an empty or cut-off answer is a failed ask (asked again), not "nothing was said";
//   - the function says how the ask went (svc, why) and still writes nothing, logs no words and no sound.
import { transform } from "esbuild";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "..", "..");
const read = (...p) => readFileSync(join(repo, ...p), "utf8");
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { console.log(`  ${c ? "PASS" : "FAIL"}  ${n}${x ? " :: " + x : ""}`); c ? pass++ : fail++; };

const src = read("supabase", "functions", "_lib", "voice-award-ask.ts");
ok("voice-award-ask.ts imports nothing", !/^\s*import\s/m.test(src));
const out = join(mkdtempSync(join(tmpdir(), "hec-voice-ask-")), "ask.mjs");
writeFileSync(out, (await transform(src, { loader: "ts", format: "esm" })).code);
const A = await import(pathToFileURL(out).href);

// ---------------------------------------------------------------- the thinking setting
console.log("the thinking setting a model takes");
{
  const first = (m) => A.thinkingLadder(m)[0];
  const levels = (m) => A.thinkingLadder(m).map(A.rungName).join(",");
  ok("gemini-3.8-flash is asked for 'low' first, never 'minimal' first (it refuses that: 400)", first("gemini-3.8-flash").thinkingLevel === "low", levels("gemini-3.8-flash"));
  ok("gemini-4-argon too", first("gemini-4-argon").thinkingLevel === "low");
  ok("a model nobody knows starts at 'low', which every level-taking model accepts", first("gemini-9-whatever").thinkingLevel === "low" && first("").thinkingLevel === "low");
  ok("the Flash-Lite models and 3.6 Flash take 'minimal'", ["gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-3-flash-preview"].every((m) => first(m).thinkingLevel === "minimal"));
  ok("2.5 Flash has no levels: thinking is switched off with a budget of 0", first("gemini-2.5-flash").thinkingBudget === 0 && first("gemini-2.5-flash-lite").thinkingBudget === 0 && !("thinkingLevel" in first("gemini-2.5-flash")));
  ok("every ladder ends with no setting at all (the model's own default), so a refused setting never ends the asking",
    ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-2.5-pro", "x"].every((m) => { const l = A.thinkingLadder(m); return l.length >= 2 && l[l.length - 1] === null; }));
  ok("no ladder sends a level and a budget together (that is a 400)", ["gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-2.5-flash", "x"].every((m) => A.thinkingLadder(m).every((r) => !r || Object.keys(r).length === 1)));
  ok("names for the record", A.rungName({ thinkingLevel: "low" }) === "low" && A.rungName({ thinkingBudget: 0 }) === "budget 0" && A.rungName(null) === "default");
}

// ---------------------------------------------------------------- the answer's text
console.log("the answer's text");
{
  ok("a JSON object is read", A.readAnswerJson('{"heard":"add 5 to Bella","intent":"award"}')?.intent === "award");
  ok("fenced JSON is read too", A.readAnswerJson('```json\n{"intent":"none"}\n```')?.intent === "none");
  ok("an empty answer is no answer", A.readAnswerJson("") === null && A.readAnswerJson("   ") === null && A.readAnswerJson(undefined) === null);
  ok("an answer cut off by the token cap is no answer (10 Dec: it read as 'I could not understand that')", A.readAnswerJson('{"heard":"add twenty stars to Ba') === null);
  ok("a list or a bare word is no answer", A.readAnswerJson("[1,2]") === null && A.readAnswerJson('"yes"') === null && A.readAnswerJson("null") === null);
}

// ---------------------------------------------------------------- asking, with a clock of our own
console.log("asking: a second ask beside a slow one, a failed ask replaced, a limit on it all");
function world() {
  let now = 0;
  const timers = [];
  const calls = []; // { n, at, signal, done(result), fail(err) }
  const flush = async () => { for (let i = 0; i < 8; i++) await new Promise((r) => setImmediate(r)); };
  const opts = {
    now: () => now,
    setTimer: (fn, ms) => { const t = { fn, at: now + ms, live: true }; timers.push(t); return t; },
    clearTimer: (t) => { if (t) t.live = false; },
  };
  const attempt = (n, signal) => new Promise((done, failWith) => {
    const c = { n, at: now, signal, done, fail: failWith };
    calls.push(c);
    // like fetch: an aborted ask rejects
    signal.addEventListener("abort", () => failWith(new Error("aborted")), { once: true });
  });
  const advance = async (ms) => {
    const end = now + ms;
    for (;;) {
      const due = timers.filter((t) => t.live && t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      now = due.at;
      due.live = false;
      due.fn();
      await flush();
    }
    now = end;
    await flush();
  };
  return { opts, attempt, calls, advance, flush, at: () => now };
}
{
  const w = world();
  const p = A.askWithHedge(w.attempt, w.opts);
  await w.advance(1200);
  ok("one ask to begin with", w.calls.length === 1);
  w.calls[0].done({ ok: true, value: "A" });
  const r = await p;
  ok("answered in 1.2 s: one ask, no second", r.ok && r.value === "A" && r.tries === 1 && r.winner === 1 && r.ms === 1200 && w.calls.length === 1, JSON.stringify(r));
  await w.advance(20000);
  ok("and nothing is asked afterwards", w.calls.length === 1);
}
{
  const w = world();
  const p = A.askWithHedge(w.attempt, w.opts);
  await w.advance(A.HEDGE_MS - 1);
  ok("no second ask before 3.5 s", w.calls.length === 1);
  await w.advance(1);
  ok("at 3.5 s with no answer, a second ask starts beside the first", w.calls.length === 2 && w.calls[1].at === A.HEDGE_MS && !w.calls[0].signal.aborted);
  await w.advance(800);
  w.calls[1].done({ ok: true, value: "B" });
  const r = await p;
  ok("the second answers first and wins; the first is let go", r.ok && r.value === "B" && r.winner === 2 && r.tries === 2 && r.ms === A.HEDGE_MS + 800 && w.calls[0].signal.aborted, JSON.stringify(r));
}
{
  const w = world();
  const p = A.askWithHedge(w.attempt, w.opts);
  await w.advance(A.HEDGE_MS + 500);
  w.calls[0].done({ ok: true, value: "A" });
  const r = await p;
  ok("the slow first answers before the second: it wins (the 6.5 s answers of 10 Dec are kept now)", r.ok && r.value === "A" && r.winner === 1 && r.tries === 2 && w.calls[1].signal.aborted);
  await w.advance(20000);
  ok("never a third ask beside two", w.calls.length === 2);
}
{
  const w = world();
  const p = A.askWithHedge(w.attempt, w.opts);
  await w.advance(300);
  w.calls[0].done({ ok: false, why: "http_503" });
  await w.flush();
  ok("a failed ask is replaced at once", w.calls.length === 2 && w.calls[1].at === 300);
  await w.advance(A.HEDGE_MS);
  ok("and the 3.5 s timer does not add a third beside it", w.calls.length === 2);
  w.calls[1].done({ ok: true, value: "B" });
  const r = await p;
  ok("the replacement's answer is the answer", r.ok && r.value === "B" && r.tries === 2);
}
{
  const w = world();
  const p = A.askWithHedge(w.attempt, w.opts);
  await w.advance(200); w.calls[0].done({ ok: false, why: "empty" }); await w.flush();
  await w.advance(200); w.calls[1].done({ ok: false, why: "cut_off" }); await w.flush();
  await w.advance(200); w.calls[2].done({ ok: false, why: "http_500" });
  const r = await p;
  ok("three failed asks: it gives up, says why the last failed, and asks no fourth time", !r.ok && r.why === "http_500" && r.tries === 3 && w.calls.length === 3 && A.MAX_TRIES === 3, JSON.stringify(r));
}
{
  const w = world();
  const p = A.askWithHedge(w.attempt, w.opts);
  await w.advance(100);
  w.calls[0].done({ ok: false, why: "http_403", fatal: true });
  const r = await p;
  ok("a refused key is not asked again", !r.ok && r.why === "http_403" && r.tries === 1 && w.calls.length === 1);
}
{
  const w = world();
  const p = A.askWithHedge(w.attempt, w.opts);
  await w.advance(A.TOTAL_MS + 10);
  const r = await p;
  ok("nothing ever answers: 'timeout' at the total limit, every ask let go", !r.ok && r.why === "timeout" && r.ms === A.TOTAL_MS && w.calls.every((c) => c.signal.aborted), JSON.stringify(r));
  ok("in that time: the first ask, the second at 3.5 s, and a third when the first ran out at 8 s", w.calls.length === 3 && w.calls[1].at === A.HEDGE_MS && w.calls[2].at === A.ATTEMPT_MS, w.calls.map((c) => c.at).join(","));
}
{
  const w = world();
  const p = A.askWithHedge(w.attempt, w.opts);
  await w.advance(A.TOTAL_MS - 1000);
  w.calls[1].done({ ok: false, why: "http_503" });
  await w.flush();
  const n = w.calls.length;
  await w.advance(2000);
  const r = await p;
  ok("with under 1.5 s left a failed ask is not replaced", w.calls.length === n && !r.ok, `${n} -> ${w.calls.length}`);
}
{
  const w = world();
  const p = A.askWithHedge(() => { throw new Error("boom"); }, { ...w.opts, maxTries: 2 });
  const r = await p;
  ok("an ask that throws counts as a failed ask, never as a crash", !r.ok && r.why === "network" && r.tries === 2);
}
{
  const w = world();
  const p = A.askWithHedge(w.attempt, { ...w.opts, maxTries: 1 });
  await w.advance(A.ATTEMPT_MS + 1);
  const r = await p;
  ok("one ask allowed: it is given 8 s, then 'timeout'", !r.ok && r.why === "timeout" && r.tries === 1 && w.calls.length === 1, JSON.stringify(r));
}
ok("the limits: second ask at 3.5 s, one ask 8 s, all of it 11 s", A.HEDGE_MS === 3500 && A.ATTEMPT_MS === 8000 && A.TOTAL_MS === 11000 && A.HEDGE_MS < A.ATTEMPT_MS && A.ATTEMPT_MS < A.TOTAL_MS);

// ---------------------------------------------------------------- the function
console.log("the function");
{
  const fn = read("supabase", "functions", "voice-award", "index.ts");
  ok("it asks through askWithHedge", /askWithHedge<Heard>\(\(_n, signal\) => askOnce\(key, audio, prompt, signal\)\)/.test(fn));
  ok("no thinking level is written in the function itself: the ladder decides", !/thinkingLevel:\s*"/.test(fn) && fn.includes("thinkingLadder(GEMINI_MODEL)"));
  ok("a 400 walks down the ladder, and the setting that worked is remembered", /while \(res\.status === 400 && used < LADDER\.length - 1\)/.test(fn) && /rung = used;/.test(fn));
  const cap = Number((/const MAX_OUTPUT_TOKENS = (\d+);/.exec(fn) ?? [])[1]);
  ok("the answer has room after the thinking (cap of 600 tokens or more; it was 300)", cap >= 600 && fn.includes("maxOutputTokens: MAX_OUTPUT_TOKENS"), String(cap));
  ok("an empty or cut-off answer is a failed ask", /const json = readAnswerJson\(text\);\s*if \(!json\) \{[\s\S]{0,400}why: finish === "MAX_TOKENS" \? "cut_off" : "empty"/.test(fn));
  ok("a failure says why, how many asks and how long", /fail\("model_failed",[\s\S]{0,200}why: asked\.why, tries: asked\.tries, ms: Date\.now\(\) - t0/.test(fn));
  ok("slow is told apart from broken in the sentence too", fn.includes('"The listening service took too long."') && fn.includes('"The listening service could not answer."'));
  ok("an answer says how the ask went", /svc: \{\s*model: GEMINI_MODEL,\s*level: asked\.value\.level,\s*tries: asked\.tries,\s*askMs: asked\.value\.askMs/.test(fn));
  ok("voice points may have a model of its own", fn.includes('Deno.env.get("VOICE_AWARD_MODEL") || Deno.env.get("GEMINI_MODEL") || "gemini-3.8-flash"'));
  const logs = [...fn.matchAll(/console\.error\(([^;]*)\);/g)].map((m) => m[1]);
  ok("the logs never hold the words heard or the sound", logs.length >= 3 && logs.every((l) => !/\btext\b(?!\.length)|json|audio|heard|prompt/i.test(l.replace(/text\.length/g, ""))), logs.join(" | ").slice(0, 200));
  ok("it still writes nothing and uses no service role for data", !/\.(insert|update|upsert|delete)\(/.test(fn) && !/SERVICE_ROLE/.test(fn));

  const types = read("src", "lib", "voiceAward", "types.ts");
  ok("the contract carries svc and why", /svc\?: VoiceAwardService/.test(types) && /why\?: string;/.test(types) && /askMs: number;/.test(types));
  const flow = read("src", "lib", "voiceAward", "flow.ts");
  ok("the teacher is told 'too slow', not 'I could not understand that'", /res\.why === "timeout"\) return TOO_SLOW_SENTENCE/.test(flow) && /TOO_SLOW_SENTENCE = "The listening service was too slow just now/.test(flow) && !flow.includes("I could not understand that just now"));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
