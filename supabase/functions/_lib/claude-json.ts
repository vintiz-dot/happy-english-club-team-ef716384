/**
 * _lib/claude-json.ts - one Claude call that must come back as JSON.
 *
 * Used by video-rubric and analyze-video-submission. Structured outputs
 * (output_config.format) hold the reply to the schema, so the caller
 * parses JSON rather than hoping for it. The server-side fallback is on:
 * if the model declines a request (rare for homework, but children's
 * content trips classifiers more than adults'), the API retries it on a
 * fallback model inside the same call instead of failing the analysis.
 *
 * Needs ANTHROPIC_API_KEY. CLAUDE_MODEL overrides the model.
 */
import Anthropic from "npm:@anthropic-ai/sdk@0.136.0";
import {
  isGeminiStandinEnabled,
  LlmKeyMissingError,
  modeToEffort,
  recordLlmUsage,
  resolveTaskConfig,
  runLlmJson,
  type LlmMode,
} from "./llm-router.ts";

export const CLAUDE_MODEL = Deno.env.get("CLAUDE_MODEL") || "claude-opus-5-5";

export class ClaudeUnavailable extends Error {}

export interface ClaudeJsonResult<T> {
  data: T;
  model: string;
  usage: { input_tokens: number; output_tokens: number };
}

function effortToMode(effort?: "low" | "medium" | "high"): LlmMode {
  if (effort === "low") return "fast";
  if (effort === "medium") return "balanced";
  return "deep";
}

export async function askClaudeJson<T>(opts: {
  system: string;
  content: unknown[];
  schema: Record<string, unknown>;
  /**
   * Default true: structured outputs enforce the schema. false for a shape too
   * big for the API's grammar ("The compiled grammar is too large" - the lesson
   * report draft, 21 Nov 2026): the schema then goes into the instructions as
   * text, the reply is parsed, and the CALLER must check every field
   * (lesson-report-draft's cleanDraft does).
   */
  strict?: boolean;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  /** A model id for this call only (lesson-highlights-judge). Unset: CLAUDE_MODEL, as for every other caller. */
  model?: string;
  /** Identifies the logical LLM task for Admin > LLM API Control Center routing and cost telemetry. */
  task?: string;
  /** True when the caller explicitly requested an exact dry-run model that must not be overridden by DB config. */
  lockModel?: boolean;
  /** Safety wall-clock deadline (ms) so edge callers can record a timeout error before hard kill. */
  timeoutMs?: number;
  /** Optional custom fetch implementation for pretend-provider unit tests. */
  fetchImpl?: typeof fetch;
}): Promise<ClaudeJsonResult<T>> {
  const defaultModel = opts.model || CLAUDE_MODEL;
  const defaultMode = effortToMode(opts.effort);
  const taskKey = opts.task || "claude-json";

  const cfg = opts.lockModel && !isGeminiStandinEnabled()
    ? null
    : await resolveTaskConfig(taskKey, {
        provider: "anthropic",
        modelId: defaultModel,
        mode: defaultMode,
        maxTokens: opts.maxTokens ?? 16000,
      });

  if (cfg && cfg.hasOverride && cfg.provider !== "anthropic") {
    try {
      const routed = await runLlmJson<T>({
        task: taskKey,
        defaults: {
          provider: "anthropic",
          modelId: defaultModel,
          mode: defaultMode,
          maxTokens: opts.maxTokens ?? 16000,
        },
        system: opts.system,
        userContent: opts.content,
        jsonSchema: opts.schema,
        strictJsonSchema: opts.strict,
        maxTokens: opts.maxTokens ?? 16000,
        timeoutMs: opts.timeoutMs ?? 115_000,
        fetchImpl: opts.fetchImpl,
      });
      return {
        data: routed.data,
        model: routed.model,
        usage: {
          input_tokens: routed.usage.input_tokens,
          output_tokens: routed.usage.output_tokens,
        },
      };
    } catch (e) {
      if (e instanceof LlmKeyMissingError) throw new ClaudeUnavailable(e.message);
      throw e;
    }
  }

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) throw new ClaudeUnavailable("ANTHROPIC_API_KEY is not set");

  const chosenModel = cfg && cfg.hasOverride ? cfg.modelId : defaultModel;
  const chosenMode = cfg && cfg.hasOverride ? cfg.mode : defaultMode;
  const chosenEffort = cfg && cfg.hasOverride ? modeToEffort(chosenMode) : (opts.effort ?? "high");
  const isHaiku = /haiku/i.test(chosenModel);
  const disableThinking = isHaiku || (cfg && cfg.hasOverride && chosenMode === "instant");

  const t0 = Date.now();
  const strict = opts.strict !== false;
  const client = new Anthropic({ apiKey });
  const system = strict ? opts.system
    : `${opts.system}\n\nReply with ONE JSON object and nothing else (no prose, no code fences), shaped as this JSON schema:\n${JSON.stringify(opts.schema)}`;
  const createPromise = client.beta.messages.create({
    model: chosenModel,
    max_tokens: cfg?.maxTokens ?? opts.maxTokens ?? 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: disableThinking ? { type: "disabled" } : { type: "adaptive" },
    output_config: strict
      ? { effort: chosenEffort, format: { type: "json_schema", schema: opts.schema } }
      : { effort: chosenEffort },
    system,
    messages: [{ role: "user", content: opts.content }],
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const response = opts.timeoutMs && opts.timeoutMs > 0
    ? await Promise.race([
        createPromise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`Anthropic ${chosenModel} timed out after ${Math.round(opts.timeoutMs! / 1000)}s (mode: ${chosenMode}). Switch lesson-report-draft to Fast mode or click Build again.`));
          }, opts.timeoutMs);
        }),
      ]).finally(() => { if (timer) clearTimeout(timer); })
    : await createPromise;

  if (response.stop_reason === "refusal") {
    throw new Error(`The model declined this request (${response.stop_details?.category ?? "no category"})`);
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("The model ran out of room before finishing");
  }

  const text = (response.content ?? [])
    .filter((b: any) => b.type === "text")
    .map((b: any) => b.text)
    .join("");
  let data: T;
  try {
    // Without structured outputs the object may arrive wrapped in a fence or a line of prose.
    const body = strict ? text : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
    data = JSON.parse(body) as T;
  } catch {
    throw new Error("The model's reply was not valid JSON");
  }
  const usedModel = String(response.model ?? chosenModel);
  const inTok = Number(response.usage?.input_tokens ?? 0);
  const outTok = Number(response.usage?.output_tokens ?? 0);
  recordLlmUsage({
    taskKey,
    provider: "anthropic",
    modelId: usedModel,
    mode: chosenMode,
    inputTokens: inTok,
    outputTokens: outTok,
    latencyMs: Date.now() - t0,
    status: "ok",
  });
  return {
    data,
    model: usedModel,
    usage: {
      input_tokens: inTok,
      output_tokens: outTok,
    },
  };
}
