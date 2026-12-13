import test from "node:test";
import assert from "node:assert/strict";
import {
  corsOriginFor,
  decideDbWatchdogAction,
  normalizeGameSpeechText,
  normalizePace,
  parsePrometheusSwapMb,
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

test("TTS normalization and deterministic cache hash match game-tts", () => {
  const clean = normalizeGameSpeechText("Hello  ___  class → today!");
  assert.equal(clean, "Hello ... class, today!");
  assert.equal(normalizePace("slow"), "slow");
  assert.equal(normalizePace("fast"), "normal");
  assert.equal(ttsCacheHash(clean, "normal").length, 32);
  assert.notEqual(ttsCacheHash(clean, "slow"), ttsCacheHash(clean, "normal"));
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
