import { describe, expect, test } from "bun:test";
import {
  formatErrorMessage,
  formatProviderError,
  isDeprecatedModelError,
  pickBestFallback,
  rankReplacementCandidates,
  type GuardianModel,
} from "../supabase/functions/_lib/llm-model-guardian";
import { isDraftBuildStale, parseDraftError, lessonLifecycle } from "../src/lib/lessonWorkspace";

const SAMPLE_CATALOG: GuardianModel[] = [
  {
    id: "openai/gpt-5",
    provider: "openai",
    model_id: "gpt-5",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    input_usd_per_1m: 1.25,
    output_usd_per_1m: 10.0,
    quality_tier: "frontier",
    speed_tier: "balanced",
    is_available: false,
  },
  {
    id: "openai/gpt-5.6-luna",
    provider: "openai",
    model_id: "gpt-5.6-luna",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    input_usd_per_1m: 0.2,
    output_usd_per_1m: 1.2,
    quality_tier: "frontier",
    speed_tier: "balanced",
    is_available: true,
  },
  {
    id: "openai/gpt-5.4-pro",
    provider: "openai",
    model_id: "gpt-5.4-pro",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    input_usd_per_1m: 30.0,
    output_usd_per_1m: 180.0,
    quality_tier: "frontier",
    speed_tier: "balanced",
    is_available: true,
  },
  {
    id: "openai/gpt-5-search-api",
    provider: "openai",
    model_id: "gpt-5-search-api",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    input_usd_per_1m: 0.1,
    output_usd_per_1m: 0.2,
    quality_tier: "frontier",
    speed_tier: "fast",
    is_available: true,
  },
  {
    id: "anthropic/claude-sonnet-5",
    provider: "anthropic",
    model_id: "claude-sonnet-5",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "streaming", "thinking"],
    input_usd_per_1m: 2.0,
    output_usd_per_1m: 10.0,
    quality_tier: "frontier",
    speed_tier: "balanced",
    is_available: true,
  },
  {
    id: "google/gemini-4-helium",
    provider: "google",
    model_id: "gemini-4-helium",
    modality: "chat",
    capabilities: ["text", "json", "tools", "vision", "audio_in", "video_in", "streaming", "thinking"],
    input_usd_per_1m: 0.2,
    output_usd_per_1m: 0.8,
    quality_tier: "high",
    speed_tier: "fast",
    is_available: true,
  },
  {
    id: "deepseek/deepseek-v4.1-flash-1214",
    provider: "deepseek",
    model_id: "deepseek-v4.1-flash-1214",
    modality: "chat",
    capabilities: ["text", "json", "tools", "streaming"],
    input_usd_per_1m: 0.034,
    output_usd_per_1m: 0.46,
    quality_tier: "high",
    speed_tier: "fast",
    is_available: true,
  },
];

describe("formatProviderError & formatErrorMessage", () => {
  test("parses OpenAI deprecated 404 JSON cleanly without truncation", () => {
    const raw = JSON.stringify({
      error: {
        message: "The model `gpt-5` has been deprecated, learn more here: https://platform.openai.com/docs/deprecations",
        type: "invalid_request_error",
        code: "model_not_found",
      },
    });
    const out = formatProviderError("openai", 404, raw);
    expect(out).toBe(
      "openai 404 (model_not_found): The model `gpt-5` has been deprecated, learn more here: https://platform.openai.com/docs/deprecations",
    );
    expect(isDeprecatedModelError(out)).toBe(true);
  });

  test("parses Anthropic and Google Gemini JSON errors", () => {
    const anth = formatProviderError(
      "anthropic",
      529,
      JSON.stringify({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }),
    );
    expect(anth).toBe("anthropic 529 (overloaded_error): Overloaded");
    expect(isDeprecatedModelError(anth)).toBe(false);

    const gem = formatProviderError(
      "google",
      404,
      JSON.stringify({ error: { code: 404, status: "NOT_FOUND", message: "models/gemini-3-pro is not found for API version v1beta" } }),
    );
    expect(gem).toBe("google 404 (NOT_FOUND): models/gemini-3-pro is not found for API version v1beta");
    expect(isDeprecatedModelError(gem)).toBe(true);
  });

  test("recovers message from already-truncated JSON error blobs and leaves plain errors intact", () => {
    const truncated = `openai error (404): {\n    "error": {\n        "message": "The model \`gpt-5\` has been deprecated, learn more here: https://platform.openai.com/docs/deprecations",\n        "type": "in`;
    const cleaned = formatErrorMessage(truncated);
    expect(cleaned).toContain("openai 404:");
    expect(cleaned).toContain("The model `gpt-5` has been deprecated");
    expect(formatErrorMessage(new Error("overloaded"))).toBe("overloaded");
  });
});

describe("rankReplacementCandidates & pickBestFallback", () => {
  test("picks lowest-cost frontier model matching capabilities, skips specialized & $30/1M pro models", () => {
    const ranked = rankReplacementCandidates({
      taskKey: "lesson-report-draft",
      catalog: SAMPLE_CATALOG,
      configuredProviders: new Set(["openai", "anthropic", "google"]),
      oldProvider: "openai",
      oldModelId: "gpt-5",
      oldModel: SAMPLE_CATALOG[0],
    });
    expect(ranked[0]?.id).toBe("openai/gpt-5.6-luna");
    expect(ranked.some((m) => m.model_id === "gpt-5-search-api")).toBe(false);
    expect(ranked.some((m) => m.model_id === "deepseek-v4.1-flash-1214")).toBe(false);
    expect(ranked.findIndex((m) => m.model_id === "gpt-5.4-pro")).toBe(-1);
  });

  test("picks cross-provider fallback for resilience", () => {
    const fb = pickBestFallback({
      taskKey: "lesson-report-draft",
      catalog: SAMPLE_CATALOG,
      configuredProviders: new Set(["openai", "anthropic", "google"]),
      oldProvider: "openai",
      oldModelId: "gpt-5.6-luna",
      oldModel: SAMPLE_CATALOG[1],
    });
    expect(fb?.provider).toBe("anthropic");
    expect(fb?.model_id).toBe("claude-sonnet-5");
  });
});

describe("lessonWorkspace parseDraftError & lifecycle failure details", () => {
  test("turns Jupiter's legacy truncated JSON error into a clear reason and Admin action", () => {
    const legacy = `openai error (404): {\n    "error": {\n        "message": "The model \`gpt-5\` has been deprecated, learn more here: https://platform.openai.com/docs/deprecations",\n        "type": "in`;
    const info = parseDraftError(legacy);
    expect(info?.kind).toBe("deprecated_model");
    expect(info?.model).toBe("gpt-5");
    expect(info?.summary).toContain("gpt-5");
    expect(info?.action).toContain("Admin → LLM models");

    const life = lessonLifecycle({
      recording: null,
      recordingRead: "none",
      canListen: "yes",
      recordedS: null,
      lark: null,
      draft: "failed",
      draftError: legacy,
      approvedAt: null,
      runsVisible: true,
    });
    expect(life.current?.id).toBe("draft");
    expect(life.current?.state).toBe("failed");
    expect(life.current?.errorReason).toContain("gpt-5");
    expect(life.current?.errorKind).toBe("deprecated_model");
    expect(life.current?.detail).toContain("gpt-5");
  });

  test("marks a draft stuck in building for >10 minutes as timed out instead of spinning forever", () => {
    const nowMs = Date.parse("2026-12-23T07:00:00Z");
    expect(isDraftBuildStale("2026-12-23T06:55:00Z", nowMs)).toBe(false);
    expect(isDraftBuildStale("2026-12-23T03:11:06Z", nowMs)).toBe(true);

    const staleLife = lessonLifecycle({
      recording: null,
      recordingRead: "none",
      canListen: "yes",
      recordedS: null,
      lark: null,
      draft: "building",
      draftStartedAt: "2026-12-23T03:11:06Z",
      nowMs,
      approvedAt: null,
      runsVisible: true,
    });
    expect(staleLife.current?.id).toBe("draft");
    expect(staleLife.current?.state).toBe("failed");
    expect(staleLife.current?.errorKind).toBe("timeout");
    expect(staleLife.current?.errorReason).toContain("10 minutes");
  });
});
