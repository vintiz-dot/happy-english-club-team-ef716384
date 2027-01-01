import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  clearLlmConfigCache, GEMINI_STANDIN_MODELS, getStandinDailyState, isGeminiStandinEnabled, resetStandinDailyLimitCache,
  resolveTaskConfig, runLlmJson, StandinDailyLimitError, transcribeAudioWithGeminiStandin,
} from "../supabase/functions/_lib/llm-router";
import { sonnetJsonFromChat, SonnetUnavailable } from "../supabase/functions/_lib/claude-sonnet-chat";

// The temporary stand-in (AI_STANDIN=gemini): every AI task through one Gemini key, with a daily limit. Pretend
// providers only: no test here talks to Google, Anthropic or OpenAI.
const g = globalThis as any;
const oldDeno = g.Deno;
let env: Record<string, string>;
let calls: { url: string; headers: any }[];

const answer = (text: string, more: Record<string, unknown> = {}, status = 200) =>
  (async (url: any, init: any) => {
    calls.push({ url: String(url), headers: init?.headers ?? {} });
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP", ...more }],
      usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 100 },
      content: [{ type: "text", text }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 },
    }), { status });
  }) as unknown as typeof fetch;

const report = (fetchImpl: typeof fetch, timeoutMs = 2000) => runLlmJson<any>({
  task: "generate-student-report",
  defaults: { provider: "anthropic", modelId: "claude-opus-5-6", mode: "balanced" },
  system: "s", userContent: "u", timeoutMs, fetchImpl,
});

beforeEach(() => {
  calls = [];
  env = { GEMINI_API_KEY: "pretend-gemini", ANTHROPIC_API_KEY: "pretend-claude", AI_STANDIN: "gemini" };
  g.Deno = { env: { get: (k: string) => env[k], toObject: () => env } };
  clearLlmConfigCache();
  resetStandinDailyLimitCache();
});
afterEach(() => { g.Deno = oldDeno; resetStandinDailyLimitCache(); });

describe("the switch", () => {
  test("is off unless it says gemini", async () => {
    for (const v of ["", "0", "on", "openai"]) {
      env.AI_STANDIN = v;
      expect(isGeminiStandinEnabled()).toBe(false);
    }
    const r = await report(answer('{"ok":1}'));
    expect(r.provider).toBe("anthropic");
    expect(calls[0].url).toContain("anthropic.com");
    expect(getStandinDailyState().requests).toBe(0);
  });

  test("on: reports go to the stronger model, simple work to the cheap one, and only Google is called", async () => {
    const r = await report(answer('{"ok":1}'));
    expect(r.data).toEqual({ ok: 1 });
    expect(calls.map((c) => c.url).every((u) => u.includes("generativelanguage.googleapis.com"))).toBe(true);
    expect(calls[0].url).toContain(GEMINI_STANDIN_MODELS.strong);
    const simple = await resolveTaskConfig("word-enrichment", { provider: "anthropic", modelId: "claude-haiku-5-5", mode: "instant" });
    expect(simple.provider).toBe("google");
    expect(simple.modelId).toBe(GEMINI_STANDIN_MODELS.cheap);
  });
});

describe("when Gemini does not answer well", () => {
  test("a refused key is not tried again and nothing falls back to another company", async () => {
    await expect(report(answer("no", {}, 403))).rejects.toThrow();
    expect(calls.length).toBe(1);
  });
  test("a bad answer, a cut-off answer and a refusal are errors, never a made-up result", async () => {
    await expect(report(answer("not json at all"))).rejects.toThrow();
    await expect(report(answer('{"ok":', { finishReason: "MAX_TOKENS" }))).rejects.toThrow(/ran out of room/);
    await expect(report(answer("", { finishReason: "SAFETY" }))).rejects.toThrow(/declined/);
  });
  test("a slow answer stops at its time limit", async () => {
    const slow = ((_u: any, i: any) => new Promise((_r, no) => {
      i.signal.addEventListener("abort", () => no(Object.assign(new Error("x"), { name: "AbortError" })));
    })) as unknown as typeof fetch;
    await expect(report(slow, 30)).rejects.toThrow(/timed out/);
  });
});

describe("the daily limit", () => {
  test("stops at the number of requests, with a sentence a person can read", async () => {
    env.AI_STANDIN_DAILY_REQUEST_LIMIT = "2";
    await report(answer('{"ok":1}'));
    await report(answer('{"ok":1}'));
    const before = calls.length;
    await expect(report(answer('{"ok":1}'))).rejects.toThrow(StandinDailyLimitError);
    expect(calls.length).toBe(before);
  });
  test("stops at the estimated cost", async () => {
    env.AI_STANDIN_DAILY_COST_USD_LIMIT = "0.000001";
    await report(answer('{"ok":1}'));
    await expect(report(answer('{"ok":1}'))).rejects.toThrow(/limit has been reached/);
  });
});

describe("the calls that do not go through the router", () => {
  const body = { messages: [{ role: "system", content: "s" }, { role: "user", content: "u" }] };
  test("lesson analysis uses Gemini, counts towards the limit, and needs the Gemini key", async () => {
    expect(await sonnetJsonFromChat(body, "analysis", 2000, { fetchImpl: answer('{"a":1}') })).toEqual({ a: 1 });
    expect(calls[0].url).toContain("generativelanguage");
    expect(getStandinDailyState().requests).toBe(1);
    expect(getStandinDailyState().costUsd).toBeGreaterThan(0);
    delete env.GEMINI_API_KEY;
    await expect(sonnetJsonFromChat(body, "analysis", 2000, {})).rejects.toThrow(SonnetUnavailable);
  });
  test("speech to text returns what was said, with times", async () => {
    const r = await transcribeAudioWithGeminiStandin({
      taskKey: "transcribe-lesson-audio:stt", audioBytes: new Uint8Array([1, 2, 3]), mimeType: "audio/mpeg",
      fetchImpl: answer('{"duration":3,"segments":[{"start":0,"end":3,"text":"I goed home"}]}'),
    });
    expect(r.text).toBe("I goed home");
    expect(r.segments[0].end).toBe(3);
  });
});
