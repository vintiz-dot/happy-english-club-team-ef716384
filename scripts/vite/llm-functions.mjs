/**
 * Build-time codebase auto-discovery scanner for Admin > LLM API Control Center (`virtual:hec-llm-functions`).
 *
 * Scans every folder in `supabase/functions/*` (excluding `_lib` and `llm-control` itself) so that ANY edge
 * function calling an LLM API — whether through `_lib/llm-router.ts`, `_lib/claude-json.ts`, `_lib/claude-cheap.ts`,
 * `_lib/claude-sonnet-chat.ts`, or directly via OpenAI / Anthropic / Gemini / DeepSeek / xAI / OpenRouter HTTP
 * endpoints — is automatically discovered and surfaced on the LLM API Control page without manual registration.
 *
 * Kept as plain ESM JS so Vite, Bun unit tests, and `scripts/pgtest/llm-control.test.mjs` run it directly.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const VIRTUAL = "virtual:hec-llm-functions";

const EXCLUDED_DIRS = new Set(["_lib", "llm-control"]);
// Pure text-to-speech endpoints (not LLMs) that call `/v1/audio/speech` as a fallback behind Google/Azure TTS
const NON_LLM_FUNCTIONS = new Set(["game-tts", "get-speech-token", "pronounce-syllables", "pronounce-viseme", "sapling-grammar", "ocr-student-work"]);

function readTsFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...readTsFiles(full));
    else if (name.endsWith(".ts")) out.push({ file: name, text: readFileSync(full, "utf8") });
  }
  return out;
}

/**
 * Scans `functionsDir` (`supabase/functions`) and returns every edge function that calls an LLM or generative model.
 */
export function scanLlmFunctions(functionsDir) {
  const entries = readdirSync(functionsDir).sort();
  const discovered = [];

  for (const fnName of entries) {
    if (EXCLUDED_DIRS.has(fnName) || NON_LLM_FUNCTIONS.has(fnName)) continue;
    const fnPath = join(functionsDir, fnName);
    if (!statSync(fnPath).isDirectory()) continue;

    const files = readTsFiles(fnPath);
    if (files.length === 0) continue;
    const combined = files.map((f) => f.text).join("\n");

    const usesRouter = /\b(runLlmJson|runLlmText|resolveTaskConfig|callProviderChat)\b/.test(combined);
    const usesClaudeHelper = /\b(askClaudeJson|askClaudeCheap|sonnetJsonFromChat)\b/.test(combined);
    const usesAnthropicDirect = /api\.anthropic\.com|@anthropic-ai\/sdk/.test(combined);
    const usesOpenAiChat = /api\.openai\.com\/v1\/chat\/completions/.test(combined);
    const usesOpenAiAudio = /api\.openai\.com\/v1\/audio\/transcriptions/.test(combined);
    const usesOpenAiImages = /api\.openai\.com\/v1\/images\/generations/.test(combined);
    const usesGemini = /generativelanguage\.googleapis\.com/.test(combined);
    const usesOtherLlm = /api\.deepseek\.com|api\.x\.ai|openrouter\.ai\/api/.test(combined);

    const isLlmCaller =
      usesRouter ||
      usesClaudeHelper ||
      usesAnthropicDirect ||
      usesOpenAiChat ||
      usesOpenAiAudio ||
      usesOpenAiImages ||
      usesGemini ||
      usesOtherLlm;

    if (!isLlmCaller) continue;

    const providers = new Set();
    if (usesClaudeHelper || usesAnthropicDirect || /ANTHROPIC_API_KEY/.test(combined)) providers.add("anthropic");
    if (usesOpenAiChat || usesOpenAiAudio || usesOpenAiImages || /OPENAI_API_KEY/.test(combined)) providers.add("openai");
    if (usesGemini || /GEMINI_API_KEY/.test(combined)) providers.add("google");
    if (/DEEPSEEK_API_KEY|api\.deepseek\.com/.test(combined)) providers.add("deepseek");
    if (/XAI_API_KEY|api\.x\.ai/.test(combined)) providers.add("xai");
    if (/OPENROUTER_API_KEY|openrouter\.ai/.test(combined)) providers.add("openrouter");

    // Extract explicit task keys passed to `task: "..."` or `resolveTaskConfig("...")`
    const taskKeys = new Set();
    for (const m of combined.matchAll(/\btask\s*:\s*["'`]([a-z0-9:_-]+)["'`]/gi)) {
      taskKeys.add(m[1].toLowerCase());
    }
    for (const m of combined.matchAll(/\bresolveTaskConfig\s*\(\s*["'`]([a-z0-9:_-]+)["'`]/gi)) {
      taskKeys.add(m[1].toLowerCase());
    }
    if (taskKeys.size === 0) {
      taskKeys.add(fnName);
    }

    // Extract literal model IDs referenced in code
    const models = new Set();
    for (const m of combined.matchAll(/["'`]((?:claude|gpt|gemini|whisper|dall-e|o1|o3|o4|astra|deepseek|grok)-[a-z0-9._-]+|o3|astra)["'`]/gi)) {
      models.add(m[1]);
    }
    if (/\baskClaudeCheap\b/.test(combined) && ![...models].some((x) => x.startsWith("claude-"))) {
      models.add("claude-haiku-5-5");
    }
    if (/\baskClaudeJson\b/.test(combined) && ![...models].some((x) => x.startsWith("claude-"))) {
      models.add("claude-opus-5-5");
    }

    // Detect required capabilities from code shape
    const capabilities = new Set(["text"]);
    if (/json_schema|json_object|responseMimeType:\s*"application\/json"|askClaudeJson|askClaudeCheap|runLlmJson|openaiJson/.test(combined)) {
      capabilities.add("json");
    }
    if (/image_url|type:\s*"image"|inline_data.*image/.test(combined)) {
      capabilities.add("vision");
    }
    if (/audio\/wav|inline_data.*audio/.test(combined)) {
      capabilities.add("audio_in");
    }
    if (/upload\/v1beta\/files|video_mime/.test(combined)) {
      capabilities.add("video_in");
    }
    if (/tool_calls|tool_use|input_schema/.test(combined)) {
      capabilities.add("tools");
    }
    if (/stream:\s*true/.test(combined)) {
      capabilities.add("streaming");
    }
    if (usesOpenAiAudio) capabilities.add("stt");
    if (usesOpenAiImages) capabilities.add("image_gen");

    // Extract SpendGate rate limit metadata if present
    let gateLimit = null;
    let gateWindowSec = null;
    const gateMatch = /GATE\s*:\s*SpendGate\s*=\s*\{([^}]+)\}/.exec(combined);
    if (gateMatch) {
      const lim = /limit\s*:\s*(\d+)/.exec(gateMatch[1]);
      if (lim) gateLimit = Number(lim[1]);
      const win = /windowMs\s*:\s*([\d\s*_]+)/.exec(gateMatch[1]);
      if (win) {
        const parts = win[1].replace(/_/g, "").split("*").map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
        if (parts.length > 0) gateWindowSec = Math.round(parts.reduce((a, b) => a * b, 1) / 1000);
      }
    }

    discovered.push({
      functionName: fnName,
      taskKeys: [...taskKeys],
      detectedProviders: [...providers],
      detectedModels: [...models],
      capabilities: [...capabilities],
      routed: usesRouter || usesClaudeHelper || fnName === "chat",
      gateLimit,
      gateWindowSec,
    });
  }

  return discovered;
}

export function llmFunctionsPlugin({ dir }) {
  return {
    name: "hec-llm-functions",
    resolveId(id) {
      if (id === VIRTUAL) return "\0" + VIRTUAL;
      return null;
    },
    load(id) {
      if (id === "\0" + VIRTUAL) {
        const functions = scanLlmFunctions(dir);
        return `export const scannedLlmFunctions = ${JSON.stringify(functions)};`;
      }
      return null;
    },
  };
}
