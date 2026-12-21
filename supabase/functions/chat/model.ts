/**
 * chat/model.ts - the assistant's model loop.
 *
 * Owner, 5 Dec 2026: "the current version is dumb". The saved conversations
 * showed gpt-4o-mini misreading plain questions (a month's bill given as the
 * price of one lesson, children who owe money listed as "on 0 tuition", a
 * child's name looked up as a class). The assistant now runs on Claude Opus
 * (the house pattern of _lib/claude-json.ts: the beta endpoint with the
 * server-side refusal fallback), with thinking on, more tool rounds and the
 * tools run side by side.
 *
 * The old OpenAI loop is kept as the fallback: if the Claude call cannot be
 * made (no key, an API error, a timeout), the same question is answered by
 * gpt-4o-mini rather than failing. The response says which model answered
 * (`model`, and `fallback_reason` when it was not Claude), so a silent
 * fallback is visible in the browser and the logs.
 *
 * Nothing here reads or writes the database. The caller hands in `runTool`,
 * which is where every permission check lives.
 */
import Anthropic from "npm:@anthropic-ai/sdk@0.136.0";
import {
  getProviderApiKey,
  modeToEffort,
  providerSecretName,
  recordLlmUsage,
  resolveTaskConfig,
  type LlmMode,
  type LlmProvider,
} from "../_lib/llm-router.ts";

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
  /** How hard the model thinks: staff questions cross more data than a child's. */
  effort: "low" | "medium";
  /** Wall-clock time (ms since epoch) by which the reply must be on its way. */
  deadline: number;
}

export interface RunResult {
  reply: string;
  model: string;
  rounds: number;
}

/** What a declined request says to the person; never the classifier's words. */
const DECLINED =
  "Sorry, I can't help with that one. If it is about the school, try asking it another way, or ask a teacher or the school office.";

/**
 * A conversation the Messages API accepts: it must open with the user, and
 * no turn may be empty. The browser sends its last N messages, which can
 * begin with one of the assistant's.
 */
export function claudeHistory(history: ChatTurn[]): ChatTurn[] {
  const turns = history.filter((m) => m.content.trim().length > 0);
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns;
}

/**
 * The assistant turn to send back. After a server-side fallback the blocks
 * before the last `fallback` block belong to the model that declined: its
 * thinking and tool calls are left out, and the `fallback` block stays where
 * it was (the API checks the thinking around it by its position).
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
  const cfg = await resolveTaskConfig("chat", {
    provider: "anthropic",
    modelId: CHAT_CLAUDE_MODEL,
    mode: o.effort === "low" ? "fast" : "balanced",
    fallbackProvider: "openai",
    fallbackModelId: CHAT_OPENAI_MODEL,
  });

  if (cfg.hasOverride && cfg.provider !== "anthropic") {
    return await runOpenAICompatible(o, {
      provider: cfg.provider,
      modelId: cfg.modelId,
      mode: cfg.mode,
      isFallback: false,
    });
  }

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) throw new ModelUnavailable("ANTHROPIC_API_KEY is not set");
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: CLAUDE_CALL_TIMEOUT_MS });
  const chosenModel = cfg.hasOverride ? cfg.modelId : CHAT_CLAUDE_MODEL;
  const chosenMode = cfg.hasOverride ? cfg.mode : (o.effort === "low" ? "fast" : "balanced");
  const chosenEffort: "low" | "medium" | "high" = cfg.hasOverride ? modeToEffort(chosenMode) : o.effort;
  const isHaiku = /haiku/i.test(chosenModel);
  const disableThinking = isHaiku || (cfg.hasOverride && chosenMode === "instant");
  const startedAt = Date.now();
  let totalIn = 0;
  let totalOut = 0;

  // The tool list is the same for everyone with the same role, so it is
  // cached on its own; the top-level cache_control then carries the rest of
  // the request (who is asking, the conversation so far) from round to round.
  const tools = o.tools.map((t, i) => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
    ...(i === o.tools.length - 1 ? { cache_control: { type: "ephemeral" } } : {}),
  }));
  const messages: any[] = claudeHistory(o.history).map((m) => ({ role: m.role, content: m.content }));
  if (!messages.length) throw new Error("no user message to answer");

  let model = chosenModel;
  for (let round = 0; ; round++) {
    const remaining = o.deadline - Date.now();
    if (remaining < 5_000) throw new Error("out of time before the model could answer");
    // The last round answers from what is already in hand.
    const mustAnswer = round >= MAX_TOOL_ROUNDS || remaining < FINAL_ANSWER_RESERVE_MS;

    const response: any = await (client.beta.messages as any).create(
      {
        model: chosenModel,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: disableThinking ? { type: "disabled" } : { type: "adaptive" },
        output_config: { effort: chosenEffort },
        cache_control: { type: "ephemeral" },
        system: o.system,
        tools,
        ...(mustAnswer ? { tool_choice: { type: "none" } } : {}),
        messages,
      },
      { timeout: Math.min(CLAUDE_CALL_TIMEOUT_MS, remaining) },
    );
    model = String(response.model ?? model);
    totalIn += Number(response.usage?.input_tokens ?? 0);
    totalOut += Number(response.usage?.output_tokens ?? 0);

    if (response.stop_reason === "refusal") {
      recordLlmUsage({ taskKey: "chat", provider: "anthropic", modelId: model, mode: chosenMode, inputTokens: totalIn, outputTokens: totalOut, latencyMs: Date.now() - startedAt, status: "ok" });
      return { reply: DECLINED, model, rounds: round + 1 };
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
      recordLlmUsage({ taskKey: "chat", provider: "anthropic", modelId: model, mode: chosenMode, inputTokens: totalIn, outputTokens: totalOut, latencyMs: Date.now() - startedAt, status: "ok" });
      return { reply: text, model, rounds: round + 1 };
    }

    // Thinking blocks go back exactly as they came.
    messages.push({ role: "assistant", content: echo });
    const results = await Promise.all(
      calls.map(async (c: any) => {
        const out = await o.runTool(String(c.name), c.input ?? {});
        return {
          type: "tool_result",
          tool_use_id: c.id,
          content: out.text,
          ...(out.failed ? { is_error: true } : {}),
        };
      }),
    );
    // Every result in ONE user message, or the model stops calling tools side by side.
    messages.push({ role: "user", content: results });

    if (o.finished()) {
      recordLlmUsage({ taskKey: "chat", provider: "anthropic", modelId: model, mode: chosenMode, inputTokens: totalIn, outputTokens: totalOut, latencyMs: Date.now() - startedAt, status: "ok" });
      return { reply: "", model, rounds: round + 1 };
    }
  }
}

function chatEndpointFor(provider: LlmProvider): string {
  switch (provider) {
    case "google": return "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
    case "deepseek": return "https://api.deepseek.com/chat/completions";
    case "xai": return "https://api.x.ai/v1/chat/completions";
    case "openrouter": return "https://openrouter.ai/api/v1/chat/completions";
    default: return "https://api.openai.com/v1/chat/completions";
  }
}

async function openaiChat(key: string, body: Record<string, unknown>, timeoutMs: number, endpoint = "https://api.openai.com/v1/chat/completions"): Promise<any> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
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
  target: { provider: LlmProvider; modelId: string; mode: LlmMode; isFallback: boolean },
): Promise<RunResult> {
  const key = getProviderApiKey(target.provider);
  if (!key) throw new ModelUnavailable(`${providerSecretName(target.provider)} is not set`);
  const endpoint = chatEndpointFor(target.provider);
  const reasoning = /^(o1|o3|o4|gpt-5|astra)/i.test(target.modelId);
  const toolSchemas = o.tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));
  const messages: any[] = [{ role: "system", content: o.system }, ...o.history];
  const maxRounds = target.isFallback ? OPENAI_MAX_TOOL_ROUNDS : MAX_TOOL_ROUNDS;
  const startedAt = Date.now();
  let totalIn = 0;
  let totalOut = 0;

  for (let round = 0; round <= maxRounds; round++) {
    const remaining = o.deadline - Date.now();
    if (remaining < 5_000) throw new Error("The assistant timed out — try again.");
    const lastRound = round === maxRounds;
    const reqBody: Record<string, unknown> = {
      model: target.modelId,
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
    const data = await openaiChat(key, reqBody, Math.min(OPENAI_TIMEOUT_MS, remaining), endpoint);
    totalIn += Number(data.usage?.prompt_tokens ?? 0);
    totalOut += Number(data.usage?.completion_tokens ?? 0);
    const msg = data.choices?.[0]?.message;
    if (!msg) throw new Error("empty model response");

    const calls: any[] = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    if (!calls.length) {
      recordLlmUsage({
        taskKey: "chat",
        provider: target.provider,
        modelId: target.modelId,
        mode: target.mode,
        inputTokens: totalIn,
        outputTokens: totalOut,
        latencyMs: Date.now() - startedAt,
        isFallback: target.isFallback,
        status: "ok",
      });
      return { reply: String(msg.content || "").trim(), model: target.modelId, rounds: round + 1 };
    }

    messages.push(msg);
    for (const call of calls) {
      let args: unknown = {};
      try {
        args = JSON.parse(call.function?.arguments || "{}");
      } catch {
        args = {};
      }
      const out = await o.runTool(String(call.function?.name || "unknown"), args);
      messages.push({ role: "tool", tool_call_id: call.id, content: out.text });
    }
    if (o.finished()) {
      recordLlmUsage({
        taskKey: "chat",
        provider: target.provider,
        modelId: target.modelId,
        mode: target.mode,
        inputTokens: totalIn,
        outputTokens: totalOut,
        latencyMs: Date.now() - startedAt,
        isFallback: target.isFallback,
        status: "ok",
      });
      return { reply: "", model: target.modelId, rounds: round + 1 };
    }
  }
  return { reply: "", model: target.modelId, rounds: maxRounds + 1 };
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
