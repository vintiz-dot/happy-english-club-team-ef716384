import test from "node:test";
import assert from "node:assert/strict";
import {
  GOOGLE_TTS_DEFAULT_EN_VOICE,
  GOOGLE_TTS_DEFAULT_VI_VOICE,
  corsOriginFor,
  decideDbWatchdogAction,
  googleSpeakingRate,
  normalizeGameSpeechText,
  normalizePace,
  parsePrometheusSwapMb,
  pickGoogleTtsVoice,
  synthesizeWithFallback,
  timingSafeMatch,
  ttsCacheHash,
} from "./helpers.mjs";
import { buildSimplePdfBuffer } from "./pdf.mjs";

test("CORS allows HEC origins and blocks arbitrary domains", () => {
  assert.equal(corsOriginFor("https://user.hanoienglish.com"), "https://user.hanoienglish.com");
  assert.equal(corsOriginFor("https://abc123.happy-class-mate.pages.dev"), "https://abc123.happy-class-mate.pages.dev");
  assert.equal(corsOriginFor("https://evil.example.com"), "");
});

test("timingSafeMatch checks secrets strictly", () => {
  assert.equal(timingSafeMatch("secret-123", "secret-123"), true);
  assert.equal(timingSafeMatch("secret-123", "secret-124"), false);
  assert.equal(timingSafeMatch("secret-123", "short"), false);
  assert.equal(timingSafeMatch("", ""), false);
});

test("TTS normalization, Google Neural2 voice selection, and deterministic cache hash", () => {
  const clean = normalizeGameSpeechText("Hello  ___  class → today!");
  assert.equal(clean, "Hello ... class, today!");
  assert.equal(normalizePace("slow"), "slow");
  assert.equal(normalizePace("fast"), "normal");
  assert.equal(googleSpeakingRate("slow"), 0.82);
  assert.equal(googleSpeakingRate("normal"), 0.94);
  assert.equal(googleSpeakingRate("brisk"), 1.06);

  assert.deepEqual(pickGoogleTtsVoice("Hello class"), {
    name: GOOGLE_TTS_DEFAULT_EN_VOICE,
    languageCode: "en-US",
  });
  assert.deepEqual(pickGoogleTtsVoice("Xin chào các con"), {
    name: GOOGLE_TTS_DEFAULT_VI_VOICE,
    languageCode: "vi-VN",
  });
  assert.deepEqual(pickGoogleTtsVoice("Hello", "british_male"), {
    name: "en-GB-Neural2-B",
    languageCode: "en-GB",
  });
  assert.deepEqual(pickGoogleTtsVoice("Hello", "en-US-Neural2-C"), {
    name: "en-US-Neural2-C",
    languageCode: "en-US",
  });

  assert.equal(ttsCacheHash(clean, "normal").length, 32);
  assert.notEqual(ttsCacheHash(clean, "slow"), ttsCacheHash(clean, "normal"));
  assert.notEqual(ttsCacheHash(clean, "normal", "en-US-Neural2-F"), ttsCacheHash(clean, "normal", "vi-VN-Neural2-A"));
});

test("synthesizeWithFallback prefers Google Cloud TTS and falls back to OpenAI on Google error", async () => {
  let openAiCalled = false;
  const primary = await synthesizeWithFallback({
    googleSynth: async () => ({ bytes: Buffer.from("google-mp3"), provider: "google-cloud-tts", voice: "en-US-Neural2-F" }),
    openAiSynth: async () => {
      openAiCalled = true;
      return { bytes: Buffer.from("openai-mp3"), provider: "openai-fallback-tts-1", voice: "coral" };
    },
  });
  assert.equal(primary.provider, "google-cloud-tts");
  assert.equal(openAiCalled, false);

  let loggedErr = "";
  const fallback = await synthesizeWithFallback({
    googleSynth: async () => {
      throw new Error("Google Cloud TTS HTTP 429");
    },
    openAiSynth: async () => ({ bytes: Buffer.from("openai-mp3"), provider: "openai-fallback-gpt-4o-mini-tts", voice: "coral" }),
    onFallback: (err) => {
      loggedErr = err.message;
    },
  });
  assert.equal(fallback.provider, "openai-fallback-gpt-4o-mini-tts");
  assert.equal(loggedErr, "Google Cloud TTS HTTP 429");
});

test("Prometheus swap parser extracts MB accurately", () => {
  const sample = [
    "node_memory_SwapTotal_bytes 1073741824",
    "node_memory_SwapFree_bytes 549453824",
  ].join("\n");
  assert.equal(parsePrometheusSwapMb(sample), 500);
  assert.equal(parsePrometheusSwapMb("unrelated_metric 42"), null);
});

test("External DB watchdog restarts on unresponsive auth, high swap, or 44h overdue", () => {
  assert.equal(
    decideDbWatchdogAction({
      authOk: false,
      swapMb: null,
      hoursSinceLastRestart: 2,
      isNightWindowUtc: false,
      busyLesson: false,
    }).action,
    "restart",
  );
  assert.equal(
    decideDbWatchdogAction({
      authOk: true,
      swapMb: 455,
      hoursSinceLastRestart: 24,
      isNightWindowUtc: true,
      busyLesson: false,
    }).action,
    "restart",
  );
  assert.equal(
    decideDbWatchdogAction({
      authOk: true,
      swapMb: 320,
      hoursSinceLastRestart: 48,
      isNightWindowUtc: true,
      busyLesson: false,
    }).action,
    "restart",
  );
  assert.equal(
    decideDbWatchdogAction({
      authOk: true,
      swapMb: 455,
      hoursSinceLastRestart: 48,
      isNightWindowUtc: true,
      busyLesson: true,
    }).action,
    "skip",
  );
  assert.equal(
    decideDbWatchdogAction({
      authOk: true,
      swapMb: 310,
      hoursSinceLastRestart: 24,
      isNightWindowUtc: true,
      busyLesson: false,
    }).action,
    "skip",
  );
});

test("buildSimplePdfBuffer creates a valid multi-page A4 PDF", () => {
  const buf = buildSimplePdfBuffer({
    title: "HEC Lesson Pack",
    subtitle: "Oxford Discover 2 - Unit 4",
    sections: Array.from({ length: 12 }, (_, i) => ({
      heading: `Section ${i + 1}`,
      paragraphs: ["Practice reading aloud with clear pronunciation and steady rhythm."],
      bullets: ["Point one for class review", "Point two for home practice"],
    })),
  });
  const text = buf.toString("utf8");
  assert.ok(text.startsWith("%PDF-1.4\n"));
  assert.ok(text.includes("%%EOF"));
  assert.ok(text.includes("Page 1 of"));
  assert.ok(text.includes("Page 2 of"));
});
