import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import {
  clearLlmConfigCache,
  CLOSEST_EDGE_REGION,
  estimateLlmCostUsd,
  getProviderBaseUrl,
  getProviderHost,
  inferPricingForModel,
  inferProviderFromModel,
  LlmDisabledError,
  resolveTaskConfig,
  runLlmJson,
  runLlmText,
} from "../supabase/functions/_lib/llm-router";
import { pinEdgeFunctionRegionUrl } from "../src/lib/supabaseUrl";
import { CLOSEST_FUNCTION_REGION, onRequest as sbProxyOnRequest } from "../functions/sb/[[path]].js";
import {
  BUILTIN_MODELS,
  BUILTIN_LLM_TASKS,
  estimateTaskCost,
  findCatalogModel,
  isModelCompatibleWithTask,
  mergeAllLlmTasks,
  mergeModelCatalog,
} from "../src/lib/llm/catalog";

const envStore = new Map<string, string>();
const prevDeno = (globalThis as any).Deno;

beforeEach(() => {
  envStore.clear();
  envStore.set("ANTHROPIC_API_KEY", "sk-ant-test-key");
  envStore.set("OPENAI_API_KEY", "sk-openai-test-key");
  envStore.set("GEMINI_API_KEY", "gem-test-key");
  envStore.set("DEEPSEEK_API_KEY", "ds-test-key");
  envStore.set("XAI_API_KEY", "xai-test-key");
  envStore.set("SUPABASE_URL", "https://example.supabase.co");
  (globalThis as any).Deno = {
    env: {
      get: (k: string) => envStore.get(k),
    },
  };
  clearLlmConfigCache();
});

afterEach(() => {
  (globalThis as any).Deno = prevDeno;
  clearLlmConfigCache();
});

describe("LLM API Router (_lib/llm-router.ts)", () => {
  test("infers providers and token/audio/image pricing accurately", () => {
    expect(inferProviderFromModel("claude-opus-5-5")).toBe("anthropic");
    expect(inferProviderFromModel("astra")).toBe("openai");
    expect(inferProviderFromModel("gpt-5")).toBe("openai");
    expect(inferProviderFromModel("o3")).toBe("openai");
    expect(inferProviderFromModel("gemini-3.8-flash")).toBe("google");
    expect(inferProviderFromModel("deepseek-reasoner")).toBe("deepseek");
    expect(inferProviderFromModel("grok-4")).toBe("xai");
    expect(inferProviderFromModel("anthropic/claude-3.7-sonnet")).toBe("openrouter");

    // Token pricing: 100k input ($5/1M = $0.50) + 20k output ($25/1M = $0.50) = $1.00
    expect(
      estimateLlmCostUsd({
        modelId: "claude-opus-5-5",
        inputTokens: 100_000,
        outputTokens: 20_000,
      }),
    ).toBeCloseTo(1.0, 5);

    // Date-stamped model release falls back to family pricing
    expect(inferPricingForModel("claude-sonnet-5-5-20261215").inputUsdPer1M).toBe(3.0);

    // Audio minute pricing: 150 seconds = 2.5 min * $0.006/min = $0.015
    expect(
      estimateLlmCostUsd({
        modelId: "gpt-4o-transcribe",
        audioSeconds: 150,
      }),
    ).toBeCloseTo(0.015, 6);

    // Image generation pricing: 2 images * $0.04 = $0.08
    expect(
      estimateLlmCostUsd({
        modelId: "gpt-image-1",
        imagesCount: 2,
      }),
    ).toBeCloseTo(0.08, 6);
  });

  test("switches Vocabulary task dynamically from Claude Haiku/Sonnet to OpenAI Astra or Claude Opus and switches mode", async () => {
    // 1. Default without override
    const def = await resolveTaskConfig("word-enrichment", {
      provider: "anthropic",
      modelId: "claude-haiku-5-5",
      mode: "fast",
    });
    expect(def.hasOverride).toBe(false);
    expect(def.provider).toBe("anthropic");
    expect(def.modelId).toBe("claude-haiku-5-5");
    expect(def.mode).toBe("fast");

    // 2. Live override switching Vocabulary to OpenAI Astra in Deep mode
    envStore.set(
      "LLM_TASK_OVERRIDES_JSON",
      JSON.stringify({
        "word-enrichment": {
          function_name: "word-enrichment",
          provider: "openai",
          model_id: "astra",
          mode: "deep",
          fallback_provider: "anthropic",
          fallback_model_id: "claude-opus-5-5",
          enabled: true,
        },
      }),
    );
    clearLlmConfigCache();

    let capturedUrl = "";
    let capturedBody: any = null;
    const fakeFetch: typeof fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(
        JSON.stringify({
          model: "astra",
          choices: [{ message: { content: JSON.stringify({ definition: "to shine brightly", pos: "verb" }) } }],
          usage: {
            prompt_tokens: 420,
            completion_tokens: 180,
            completion_tokens_details: { reasoning_tokens: 95 },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as any;

    const res = await runLlmJson<{ definition: string; pos: string }>({
      task: "word-enrichment",
      defaults: { provider: "anthropic", modelId: "claude-haiku-5-5", mode: "fast" },
      system: "Enrich English vocabulary.",
      userContent: "shimmer",
      fetchImpl: fakeFetch,
    });

    expect(capturedUrl).toBe("https://api.openai.com/v1/chat/completions");
    expect(capturedBody.model).toBe("astra");
    expect(capturedBody.reasoning_effort).toBe("high");
    expect(res.provider).toBe("openai");
    expect(res.model).toBe("astra");
    expect(res.mode).toBe("deep");
    expect(res.isFallback).toBe(false);
    expect(res.data).toEqual({ definition: "to shine brightly", pos: "verb" });
    expect(res.usage.reasoning_tokens).toBe(95);
  });

  test("translates Deep thinking mode to Anthropic Messages API and Google Gemini generateContent", async () => {
    // Anthropic Claude Opus in Deep mode
    envStore.set(
      "LLM_TASK_OVERRIDES_JSON",
      JSON.stringify({
        "smart-dictionary": {
          function_name: "smart-dictionary",
          provider: "anthropic",
          model_id: "claude-opus-4-6",
          mode: "deep",
          enabled: true,
        },
      }),
    );
    clearLlmConfigCache();

    let antBody: any = null;
    const antRes = await runLlmJson<{ word: string }>({
      task: "smart-dictionary",
      defaults: { provider: "anthropic", modelId: "claude-haiku-5-5", mode: "fast" },
      system: "Return dictionary entry.",
      userContent: "resilient",
      maxTokens: 1024,
      fetchImpl: (async (_url: any, init: any) => {
        antBody = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({
            model: "claude-opus-4-6",
            content: [
              { type: "thinking", thinking: "Checking learners level..." },
              { type: "text", text: '{"word":"resilient"}' },
            ],
            usage: { input_tokens: 200, output_tokens: 90 },
          }),
          { status: 200 },
        );
      }) as any,
    });

    expect(antBody.model).toBe("claude-opus-4-6");
    expect(antBody.thinking?.type).toBe("adaptive");
    expect(antBody.output_config?.effort).toBe("high");
    expect(antRes.data.word).toBe("resilient");

    // Google Gemini 3.8 Flash in Instant mode (0 thinking budget)
    envStore.set(
      "LLM_TASK_OVERRIDES_JSON",
      JSON.stringify({
        "smart-dictionary": {
          function_name: "smart-dictionary",
          provider: "google",
          model_id: "gemini-3.8-flash",
          mode: "instant",
          enabled: true,
        },
      }),
    );
    clearLlmConfigCache();

    let gemUrl = "";
    let gemBody: any = null;
    const gemRes = await runLlmJson<{ word: string }>({
      task: "smart-dictionary",
      defaults: { provider: "anthropic", modelId: "claude-haiku-5-5", mode: "fast" },
      system: "Return dictionary entry.",
      userContent: "resilient",
      fetchImpl: (async (url: any, init: any) => {
        gemUrl = String(url);
        gemBody = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '{"word":"resilient"}' }] } }],
            usageMetadata: { promptTokenCount: 140, candidatesTokenCount: 40, thoughtsTokenCount: 0 },
          }),
          { status: 200 },
        );
      }) as any,
    });

    expect(gemUrl).toContain("generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent");
    expect(gemBody.generationConfig.responseMimeType).toBe("application/json");
    expect(gemBody.generationConfig.thinkingConfig.thinkingLevel).toBe("low");
    expect(gemRes.provider).toBe("google");
    expect(gemRes.data.word).toBe("resilient");
  });

  test("automatically fails over across companies when primary LLM API fails, and respects Off mode", async () => {
    envStore.set(
      "LLM_TASK_OVERRIDES_JSON",
      JSON.stringify({
        "save-word": {
          function_name: "save-word",
          provider: "anthropic",
          model_id: "claude-sonnet-5-5",
          mode: "balanced",
          fallback_provider: "openai",
          fallback_model_id: "gpt-5-mini",
          enabled: true,
        },
      }),
    );
    clearLlmConfigCache();

    const calledUrls: string[] = [];
    const out = await runLlmJson<{ ok: boolean }>({
      task: "save-word",
      defaults: { provider: "anthropic", modelId: "claude-haiku-5-5", mode: "fast" },
      userContent: "curious",
      fetchImpl: (async (url: any) => {
        const u = String(url);
        calledUrls.push(u);
        if (u.includes("api.anthropic.com")) {
          return new Response("Overloaded", { status: 529 });
        }
        return new Response(
          JSON.stringify({
            model: "gpt-5-mini",
            choices: [{ message: { content: '{"ok":true}' } }],
            usage: { prompt_tokens: 90, completion_tokens: 20 },
          }),
          { status: 200 },
        );
      }) as any,
    });

    expect(calledUrls.length).toBe(2);
    expect(calledUrls[0]).toContain("api.anthropic.com");
    expect(calledUrls[1]).toContain("api.openai.com");
    expect(out.isFallback).toBe(true);
    expect(out.provider).toBe("openai");
    expect(out.model).toBe("gpt-5-mini");
    expect(out.data.ok).toBe(true);

    // Off mode throws LlmDisabledError so deterministic callers skip paid API calls
    envStore.set(
      "LLM_TASK_OVERRIDES_JSON",
      JSON.stringify({
        "explain-family-tuition": {
          function_name: "explain-family-tuition",
          provider: "anthropic",
          model_id: "claude-haiku-5-5",
          mode: "off",
          enabled: false,
        },
      }),
    );
    clearLlmConfigCache();

    await expect(
      runLlmText({
        task: "explain-family-tuition",
        defaults: { provider: "anthropic", modelId: "claude-haiku-5-5", mode: "instant" },
        userContent: "Explain invoice",
      }),
    ).rejects.toBeInstanceOf(LlmDisabledError);
  });
});

describe("Frontend Catalog, Recommendations & Auto-Discovery (src/lib/llm/catalog.ts)", () => {
  test("merges live-synced models from companies and preserves multi-lab coverage", () => {
    const merged = mergeModelCatalog([
      {
        id: "openai/astra-2",
        provider: "openai",
        model_id: "astra-2",
        display_name: "OpenAI Astra 2",
        family: "astra",
        modality: "chat",
        capabilities: ["text", "json", "tools", "vision", "thinking"],
        supported_modes: ["fast", "balanced", "deep"],
        input_usd_per_1m: 3.0,
        output_usd_per_1m: 12.0,
        unit_usd: null,
        unit_kind: "tokens",
        context_window: 400000,
        max_output_tokens: 64000,
        speed_tier: "balanced",
        quality_tier: "frontier",
        source: "live_api",
        is_available: true,
        notes: "Synced live from api.openai.com/v1/models",
      },
    ]);

    expect(merged.length).toBe(BUILTIN_MODELS.length + 1);
    expect(findCatalogModel(merged, "openai", "astra")).toBeDefined();
    expect(findCatalogModel(merged, "openai", "astra-2")?.display_name).toBe("OpenAI Astra 2");
    expect(findCatalogModel(merged, "anthropic", "claude-opus-5-5")).toBeDefined();
    expect(findCatalogModel(merged, "google", "gemini-3.8-flash")).toBeDefined();
  });

  test("auto-adds any newly written edge function or runtime task key onto the control page", () => {
    const tasks = mergeAllLlmTasks({
      scannedFunctions: [
        {
          functionName: "grammar-worksheet-builder",
          taskKeys: ["grammar-worksheet-builder"],
          detectedProviders: ["openai"],
          detectedModels: ["astra"],
          capabilities: ["text", "json", "vision"],
          routed: true,
          gateLimit: 30,
          gateWindowSec: 3600,
        },
      ],
      dbConfigs: [
        {
          task_key: "parent-weekly-digest",
          function_name: "parent-weekly-digest",
          provider: "anthropic",
          model_id: "claude-sonnet-5-5",
          mode: "balanced",
          fallback_provider: null,
          fallback_model_id: null,
          temperature: null,
          max_tokens: null,
          enabled: true,
          auto_discovered: true,
          notes: null,
          updated_at: "2026-12-21T10:00:00Z",
        },
      ],
    });

    expect(tasks.length).toBe(BUILTIN_LLM_TASKS.length + 2);

    const scannedTask = tasks.find((t) => t.taskKey === "grammar-worksheet-builder")!;
    expect(scannedTask).toBeDefined();
    expect(scannedTask.autoDiscovered).toBe(true);
    expect(scannedTask.defaultProvider).toBe("openai");
    expect(scannedTask.defaultModelId).toBe("astra");
    expect(scannedTask.requiredCapabilities).toContain("vision");
    expect(scannedTask.recommendations.length).toBeGreaterThanOrEqual(2);

    const runtimeTask = tasks.find((t) => t.taskKey === "parent-weekly-digest")!;
    expect(runtimeTask).toBeDefined();
    expect(runtimeTask.autoDiscovered).toBe(true);
    expect(runtimeTask.defaultProvider).toBe("anthropic");
  });

  test("computes task cost breakdown and enforces capability compatibility", () => {
    const ocrTask = BUILTIN_LLM_TASKS.find((t) => t.taskKey === "ocr-vocab-scan")!;
    const deepseekChat = findCatalogModel(BUILTIN_MODELS, "deepseek", "deepseek-chat")!;
    const claudeSonnet = findCatalogModel(BUILTIN_MODELS, "anthropic", "claude-sonnet-5-5")!;
    const geminiFlash = findCatalogModel(BUILTIN_MODELS, "google", "gemini-3.8-flash")!;

    // OCR requires vision: DeepSeek Chat lacks vision, Claude Sonnet & Gemini Flash support vision
    expect(isModelCompatibleWithTask(deepseekChat, ocrTask)).toBe(false);
    expect(isModelCompatibleWithTask(claudeSonnet, ocrTask)).toBe(true);
    expect(isModelCompatibleWithTask(geminiFlash, ocrTask)).toBe(true);

    // Deep mode costs more output tokens than Instant mode, and Gemini Flash is cheaper than Claude Sonnet
    const sonnetDeep = estimateTaskCost(ocrTask, claudeSonnet, "deep");
    const sonnetInstant = estimateTaskCost(ocrTask, claudeSonnet, "instant");
    const flashBalanced = estimateTaskCost(ocrTask, geminiFlash, "balanced");

    expect(sonnetDeep.monthlyUsd).toBeGreaterThan(sonnetInstant.monthlyUsd);
    expect(sonnetInstant.monthlyUsd).toBeGreaterThan(flashBalanced.monthlyUsd);
  });

  test("pins Edge Functions to Singapore (ap-southeast-1) and routes OpenRouter & regional endpoints to closest servers", async () => {
    expect(CLOSEST_EDGE_REGION).toBe("ap-southeast-1");
    expect(CLOSEST_FUNCTION_REGION).toBe("ap-southeast-1");

    // 1. Browser / client URL pinning
    expect(pinEdgeFunctionRegionUrl("https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/word-enrichment"))
      .toBe("https://aswgmbefikhsnhogtryv.supabase.co/functions/v1/word-enrichment?forceFunctionRegion=ap-southeast-1");
    expect(pinEdgeFunctionRegionUrl("/sb/functions/v1/pinky-assist"))
      .toBe("/sb/functions/v1/pinky-assist?forceFunctionRegion=ap-southeast-1");
    // REST endpoints are untouched
    expect(pinEdgeFunctionRegionUrl("https://aswgmbefikhsnhogtryv.supabase.co/rest/v1/students"))
      .toBe("https://aswgmbefikhsnhogtryv.supabase.co/rest/v1/students");

    // 2. Cloudflare /sb Pages proxy injects both x-region: ap-southeast-1 and forceFunctionRegion=ap-southeast-1
    const origFetch = globalThis.fetch;
    let proxiedReq: Request | null = null;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      proxiedReq = input instanceof Request ? input : new Request(input, init);
      return new Response('{"ok":true}', { status: 200, headers: { "Content-Type": "application/json" } });
    }) as any;
    try {
      await sbProxyOnRequest({
        request: new Request("https://user.hanoienglish.com/sb/functions/v1/word-enrichment", {
          method: "POST",
          body: '{"word":"hello"}',
        }),
      });
      expect(proxiedReq).not.toBeNull();
      expect(proxiedReq!.headers.get("x-region")).toBe("ap-southeast-1");
      expect(new URL(proxiedReq!.url).searchParams.get("forceFunctionRegion")).toBe("ap-southeast-1");
    } finally {
      globalThis.fetch = origFetch;
    }

    // 3. Regional base URL overrides (e.g. OpenAI APAC ap.api.openai.com & xAI US-West) + OpenRouter latency sorting
    envStore.set("OPENAI_API_BASE_URL", "https://ap.api.openai.com/v1/");
    envStore.set("XAI_API_BASE_URL", "https://us-west-1.api.x.ai/v1");
    envStore.set("OPENROUTER_API_KEY", "sk-or-test");
    expect(getProviderBaseUrl("openai")).toBe("https://ap.api.openai.com/v1");
    expect(getProviderHost("openai")).toBe("ap.api.openai.com");
    expect(getProviderHost("xai")).toBe("us-west-1.api.x.ai");

    envStore.set(
      "LLM_TASK_OVERRIDES_JSON",
      JSON.stringify({
        "word-enrichment": {
          function_name: "word-enrichment",
          provider: "openrouter",
          model_id: "anthropic/claude-sonnet-4.6",
          mode: "fast",
          enabled: true,
        },
      }),
    );
    clearLlmConfigCache();

    let orBody: any = null;
    await runLlmJson({
      task: "word-enrichment",
      defaults: { provider: "anthropic", modelId: "claude-haiku-5-5", mode: "fast" },
      system: "Enrich word",
      userContent: "lantern",
      fetchImpl: (async (_url: any, init: any) => {
        orBody = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({
            model: "anthropic/claude-sonnet-4.6",
            choices: [{ message: { content: '{"ok":true}' } }],
            usage: { prompt_tokens: 50, completion_tokens: 20 },
          }),
          { status: 200 },
        );
      }) as any,
    });
    expect(orBody.provider).toEqual({ sort: "latency", allow_fallbacks: true });
  });
});
