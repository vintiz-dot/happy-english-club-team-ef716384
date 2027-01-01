/**
 * chat/model.ts - the assistant's model loop (Tiered Routing + Project Aurelia LLM Router + Token Observability).
 *
 * Owner, 5 Dec 2026: "the current version is dumb". The assistant runs on Claude
 * (routed by Layer 6 between fast low-cost Claude Haiku for simple FAQs/lookups
 * and primary frontier Claude Opus for multi-step reasoning, money/policy
 * synthesis, and admin work, with dynamic mid-flight escalation — while respecting
 * any live Admin > LLM Models override from `_lib/llm-router.ts`).
 *
 * The OpenAI-compatible loop is kept as the fallback (and for cross-provider
 * overrides): if the primary Claude call cannot be made (no key, an API error,
 * a timeout), the same question is answered by the configured fallback rather
 * than failing. The response says which model answered (`model`, and
 * `fallback_reason` when it fell back).
 *
 * Nothing here reads or writes the school's operational tables. The caller hands
 * in `runTool`, which is where every permission check lives.
 */
import Anthropic from "npm:@anthropic-ai/sdk@0.136.0";
import {
  defaultProviderBaseUrl,
  enforceStandinDailyLimit,
  getProviderApiKey,
  getProviderBaseUrl,
  isGeminiStandinEnabled,
  modeToEffort,
  providerSecretName,
  recordLlmUsage,
  resolveTaskConfig,
  type LlmMode,
  type LlmProvider,
} from "../_lib/llm-router.ts";
import type { TokenUsage } from "../_lib/chat-tracing.ts";

export const CHAT_CLAUDE_MODEL = Deno.env.get("CHAT_CLAUDE_MODEL") || "claude-opus-5-5";
export const CHAT_OPENAI_MODEL = "gpt-4o-mini";

/** Tool rounds before the model must answer with what it has. */
export const MAX_TOOL_ROUNDS = 8;
/** The fallback keeps the old model's old budget. */
const OPENAI_MAX_TOOL_ROUNDS = 4;
const CLAUDE_CALL_TIMEOUT_MS = 70_000;
const OPENAI_TIMEOUT_MS = 45_000;
/** Time kept back for the last answer once the budget is nearly spent. */
const FINAL_ANSWER_RESERVE_MS = 30_000;

export class ModelUnavailable extends Error {}

export interface ModelTool {
  name: string;
  description: string;
  /** JSON schema of the arguments. */
  parameters: Record<string, unknown>;
}

export interface ToolOutcome {
  /** What the model reads. */
  text: string;
  /** The tool broke (as opposed to answering "not allowed" or "nothing found"). */
  failed?: boolean;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface RunOptions {
  system: string;
  /** Ends with the user's message. */
  history: ChatTurn[];
  tools: ModelTool[];
  runTool: (name: string, args: unknown) => Promise<ToolOutcome>;
  /** True once a tool produced something that ends the turn (a card to confirm). */
  finished: () => boolean;
  /** Selected model from the Layer 6 Tiered Model Router (defaults to CHAT_CLAUDE_MODEL). */
  model?: string;
  /** Max output tokens for this tier (defaults to 16000). */
  maxTokens?: number;
  /** Optional mid-flight escalation hook after a tool round completes. */
  checkEscalation?: (
    round: number,
    calledTools: string[],
  ) => { model: string; effort: "low" | "medium"; maxTokens: number } | null;
  /** How hard the model thinks: staff questions cross more data than a child's. */
  effort: "low" | "medium";
  /** Wall-clock time (ms since epoch) by which the reply must be on its way. */
  deadline: number;
  /** Optional custom fetch implementation for pretend-provider unit tests. */
  fetchImpl?: typeof fetch;
}

export interface RunResult {
  reply: string;
  model: string;
  rounds: number;
  declined?: boolean;
  usage: TokenUsage;
}

/** What a declined request says to the person; never the classifier's words. */
const DECLINED =
  "Sorry, I can't help with that one. If it is about the school, try asking it another way, or ask a teacher or the school office.";

/**
 * A conversation the Messages API accepts: it must open with the user, and
 * no turn may be empty.
 */
export function claudeHistory(history: ChatTurn[]): ChatTurn[] {
  const turns = history.filter((m) => m.content.trim().length > 0);
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns;
}

/**
 * The assistant turn to send back. After a server-side fallback the blocks
 * before the last `fallback` block belong to the model that declined.
 */
export function echoContent(content: any[]): { echo: any[]; live: any[] } {
  let boundary = -1;
  content.forEach((b, i) => {
    if (b?.type === "fallback") boundary = i;
  });
  if (boundary < 0) return { echo: content, live: content };
  return {
    echo: content.filter((b, i) => i >= boundary || b?.type === "text"),
    live: content.slice(boundary + 1),
  };
}

export async function runClaude(o: RunOptions): Promise<RunResult> {
  const routedDefaultModel = o.model || CHAT_CLAUDE_MODEL;
  const cfg = await resolveTaskConfig("chat", {
    provider: "anthropic",
    modelId: routedDefaultModel,
    mode: o.effort === "low" ? "fast" : "balanced",
    fallbackProvider: "openai",
    fallbackModelId: CHAT_OPENAI_MODEL,
  });

  if (cfg.hasOverride && cfg.provider !== "anthropic") {
    const standinTierModel =
      isGeminiStandinEnabled() && o.model && o.model.startsWith("gemini-") ? o.model : cfg.modelId;
    return await runOpenAICompatible(o, {
      provider: cfg.provider,
      modelId: standinTierModel,
      mode: cfg.mode,
      isFallback: false,
      allowEscalation: isGeminiStandinEnabled(),
    });
  }

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) throw new ModelUnavailable("ANTHROPIC_API_KEY is not set");
  const anthBase = getProviderBaseUrl("anthropic");
  const client = new Anthropic({
    apiKey,
    ...(anthBase !== defaultProviderBaseUrl("anthropic") ? { baseURL: anthBase } : {}),
    maxRetries: 1,
    timeout: CLAUDE_CALL_TIMEOUT_MS,
  });

  let activeModel = cfg.hasOverride ? cfg.modelId : routedDefaultModel;
  const chosenMode = cfg.hasOverride ? cfg.mode : o.effort === "low" ? "fast" : "balanced";
  let activeEffort: "low" | "medium" | "high" = cfg.hasOverride ? modeToEffort(chosenMode) : o.effort;
  let activeMaxTokens = cfg.hasOverride && cfg.maxTokens ? cfg.maxTokens : (o.maxTokens ?? 16_000);
  let lastReportedModel = activeModel;
  const startedAt = Date.now();

  const usage: TokenUsage = {
    input_tokens: 0,
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  };

  const tools = o.tools.map((t, i) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
    ...(i === o.tools.length - 1 ? { cache_control: { type: "ephemeral" } } : {}),
  }));
  const messages: any[] = claudeHistory(o.history).map((m) => ({ role: m.role, content: m.content }));
  if (!messages.length) throw new Error("no user message to answer");

  const logUsage = () => {
    recordLlmUsage({
      taskKey: "chat",
      provider: "anthropic",
      modelId: lastReportedModel,
      mode: chosenMode,
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      latencyMs: Date.now() - startedAt,
      status: "ok",
    });
  };

  for (let round = 0; ; round++) {
    const remaining = o.deadline - Date.now();
    if (remaining < 5_000) throw new Error("out of time before the model could answer");
    const mustAnswer = round >= MAX_TOOL_ROUNDS || remaining < FINAL_ANSWER_RESERVE_MS;

    const isHaiku = /haiku/i.test(activeModel);
    const disableThinking = isHaiku || (cfg.hasOverride && chosenMode === "instant");

    const response: any = await (client.beta.messages as any).create(
      {
        model: activeModel,
        max_tokens: activeMaxTokens,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: disableThinking ? { type: "disabled" } : { type: "adaptive" },
        output_config: { effort: activeEffort },
        cache_control: { type: "ephemeral" },
        system: o.system,
        tools,
        ...(mustAnswer ? { tool_choice: { type: "none" } } : {}),
        messages,
      },
      { timeout: Math.min(CLAUDE_CALL_TIMEOUT_MS, remaining) },
    );
    lastReportedModel = String(response.model ?? activeModel);

    if (response.usage) {
      usage.input_tokens += Number(response.usage.input_tokens ?? 0);
      usage.output_tokens += Number(response.usage.output_tokens ?? 0);
      usage.cache_read_input_tokens += Number(response.usage.cache_read_input_tokens ?? 0);
      usage.cache_creation_input_tokens += Number(response.usage.cache_creation_input_tokens ?? 0);
    }

    if (response.stop_reason === "refusal") {
      logUsage();
      return { reply: DECLINED, model: lastReportedModel, rounds: round + 1, declined: true, usage };
    }

    const { echo, live } = echoContent(Array.isArray(response.content) ? response.content : []);
    const text = live
      .filter((b: any) => b.type === "text")
      .map((b: any) => b.text)
      .join("")
      .trim();
    const calls = live.filter((b: any) => b.type === "tool_use");

    if (response.stop_reason !== "tool_use" || !calls.length || mustAnswer) {
      if (!text && response.stop_reason === "max_tokens") throw new Error("the model ran out of room");
      logUsage();
      return { reply: text, model: lastReportedModel, rounds: round + 1, usage };
    }

    messages.push({ role: "assistant", content: echo });
    const calledNames: string[] = [];
    const results = await Promise.all(
      calls.map(async (c: any) => {
        const name = String(c.name);
        calledNames.push(name);
        const out = await o.runTool(name, c.input ?? {});
        return {
          type: "tool_result",
          tool_use_id: c.id,
          content: out.text,
          ...(out.failed ? { is_error: true } : {}),
        };
      }),
    );
    messages.push({ role: "user", content: results });

    if (o.finished()) {
      logUsage();
      return { reply: "", model: lastReportedModel, rounds: round + 1, usage };
    }

    // Mid-flight router escalation hook (only when no explicit admin override locks the model)
    if (!cfg.hasOverride && o.checkEscalation) {
      const upgraded = o.checkEscalation(round, calledNames);
      if (upgraded) {
        activeModel = upgraded.model;
        activeEffort = upgraded.effort;
        activeMaxTokens = upgraded.maxTokens;
      }
    }
  }
}

function chatEndpointFor(provider: LlmProvider): string {
  if (provider === "google") {
    return `${getProviderBaseUrl("google")}/openai/chat/completions`;
  }
  return `${getProviderBaseUrl(provider)}/chat/completions`;
}

async function openaiChat(
  key: string,
  body: Record<string, unknown>,
  timeoutMs: number,
  endpoint = "https://api.openai.com/v1/chat/completions",
  fetchImpl?: typeof fetch,
): Promise<any> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await (fetchImpl ?? fetch)(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!res.ok) throw new Error(`OpenAI error (${res.status}): ${(await res.text()).slice(0, 300)}`);
    return await res.json();
  } catch (e) {
    if ((e as Error)?.name === "AbortError") throw new Error("The assistant timed out — try again.");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function runOpenAICompatible(
  o: RunOptions,
  target: {
    provider: LlmProvider;
    modelId: string;
    mode: LlmMode;
    isFallback: boolean;
    allowEscalation?: boolean;
  },
): Promise<RunResult> {
  const key = getProviderApiKey(target.provider);
  if (!key) throw new ModelUnavailable(`${providerSecretName(target.provider)} is not set`);
  const endpoint = chatEndpointFor(target.provider);
  let activeModelId = target.modelId;
  const toolSchemas = o.tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));
  const messages: any[] = [{ role: "system", content: o.system }, ...o.history];
  const maxRounds = target.isFallback ? OPENAI_MAX_TOOL_ROUNDS : MAX_TOOL_ROUNDS;
  const startedAt = Date.now();
  const usage: TokenUsage = {
    input_tokens: 0,
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  };

  const logCompatUsage = () => {
    recordLlmUsage({
      taskKey: "chat",
      provider: target.provider,
      modelId: activeModelId,
      mode: target.mode,
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      latencyMs: Date.now() - startedAt,
      isFallback: target.isFallback,
      status: "ok",
    });
  };

  for (let round = 0; round <= maxRounds; round++) {
    const remaining = o.deadline - Date.now();
    if (remaining < 5_000) throw new Error("The assistant timed out — try again.");
    if (target.provider === "google" && isGeminiStandinEnabled()) {
      await enforceStandinDailyLimit({ fetchImpl: o.fetchImpl });
    }
    const reasoning = /^(o1|o3|o4|gpt-5|astra)/i.test(activeModelId);
    const lastRound = round === maxRounds;
    const reqBody: Record<string, unknown> = {
      model: activeModelId,
      messages,
      ...(lastRound ? {} : { tools: toolSchemas }),
    };
    if (reasoning) {
      reqBody.max_completion_tokens = 4096;
      reqBody.reasoning_effort = modeToEffort(target.mode);
    } else {
      reqBody.temperature = 0.4;
      reqBody.max_tokens = target.isFallback ? 1200 : 2500;
    }
    if (target.provider === "openrouter") {
      reqBody.provider = { sort: "latency", allow_fallbacks: true };
    }
    const data = await openaiChat(key, reqBody, Math.min(OPENAI_TIMEOUT_MS, remaining), endpoint, o.fetchImpl);
    if (data?.usage) {
      usage.input_tokens += Number(data.usage.prompt_tokens ?? 0);
      usage.output_tokens += Number(data.usage.completion_tokens ?? 0);
    }
    const msg = data.choices?.[0]?.message;
    if (!msg) throw new Error("empty model response");

    const calls: any[] = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    if (!calls.length) {
      logCompatUsage();
      return { reply: String(msg.content || "").trim(), model: activeModelId, rounds: round + 1, usage };
    }

    messages.push(msg);
    const calledNames: string[] = [];
    for (const call of calls) {
      let args: unknown = {};
      try {
        args = JSON.parse(call.function?.arguments || "{}");
      } catch {
        args = {};
      }
      const toolName = String(call.function?.name || "unknown");
      calledNames.push(toolName);
      const out = await o.runTool(toolName, args);
      messages.push({ role: "tool", tool_call_id: call.id, content: out.text });
    }
    if (o.finished()) {
      logCompatUsage();
      return { reply: "", model: activeModelId, rounds: round + 1, usage };
    }
    if (target.allowEscalation && o.checkEscalation) {
      const upgraded = o.checkEscalation(round, calledNames);
      if (upgraded && upgraded.model) {
        activeModelId = upgraded.model;
      }
    }
  }
  return { reply: "", model: activeModelId, rounds: maxRounds + 1, usage };
}

/** The assistant as it ran before 5 Dec 2026, kept for when the primary model cannot be reached. */
export async function runOpenAI(o: RunOptions): Promise<RunResult> {
  const cfg = await resolveTaskConfig("chat", {
    provider: "anthropic",
    modelId: CHAT_CLAUDE_MODEL,
    mode: "balanced",
    fallbackProvider: "openai",
    fallbackModelId: CHAT_OPENAI_MODEL,
  });
  const fbProv = cfg.fallbackProvider ?? "openai";
  const fbModel = cfg.fallbackModelId ?? CHAT_OPENAI_MODEL;
  return await runOpenAICompatible(o, {
    provider: fbProv,
    modelId: fbModel,
    mode: "fast",
    isFallback: true,
  });
}

/** A failure worth showing in a log line, without a key or a long body. */
export function shortReason(e: unknown): string {
  const status = (e as any)?.status;
  const msg = String((e as Error)?.message ?? e).replace(/\s+/g, " ");
  return `${typeof status === "number" ? `${status} ` : ""}${msg}`.slice(0, 200);
}
