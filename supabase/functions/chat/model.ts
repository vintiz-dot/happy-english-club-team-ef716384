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
  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) throw new ModelUnavailable("ANTHROPIC_API_KEY is not set");
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: CLAUDE_CALL_TIMEOUT_MS });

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

  let model = CHAT_CLAUDE_MODEL;
  for (let round = 0; ; round++) {
    const remaining = o.deadline - Date.now();
    if (remaining < 5_000) throw new Error("out of time before the model could answer");
    // The last round answers from what is already in hand.
    const mustAnswer = round >= MAX_TOOL_ROUNDS || remaining < FINAL_ANSWER_RESERVE_MS;

    const response: any = await (client.beta.messages as any).create(
      {
        model: CHAT_CLAUDE_MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: o.effort },
        cache_control: { type: "ephemeral" },
        system: o.system,
        tools,
        ...(mustAnswer ? { tool_choice: { type: "none" } } : {}),
        messages,
      },
      { timeout: Math.min(CLAUDE_CALL_TIMEOUT_MS, remaining) },
    );
    model = String(response.model ?? model);

    if (response.stop_reason === "refusal") return { reply: DECLINED, model, rounds: round + 1 };

    const { echo, live } = echoContent(Array.isArray(response.content) ? response.content : []);
    const text = live
      .filter((b: any) => b.type === "text")
      .map((b: any) => b.text)
      .join("")
      .trim();
    const calls = live.filter((b: any) => b.type === "tool_use");

    if (response.stop_reason !== "tool_use" || !calls.length || mustAnswer) {
      if (!text && response.stop_reason === "max_tokens") throw new Error("the model ran out of room");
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

    if (o.finished()) return { reply: "", model, rounds: round + 1 };
  }
}

async function openaiChat(key: string, body: Record<string, unknown>, timeoutMs: number): Promise<any> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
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

/** The assistant as it ran before 5 Dec 2026, kept for when Claude cannot be reached. */
export async function runOpenAI(o: RunOptions): Promise<RunResult> {
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) throw new ModelUnavailable("OPENAI_API_KEY is not set");
  const toolSchemas = o.tools.map((t) => ({
    type: "function",
    function: { name: t.name, description: t.description, parameters: t.parameters },
  }));
  const messages: any[] = [{ role: "system", content: o.system }, ...o.history];

  for (let round = 0; round <= OPENAI_MAX_TOOL_ROUNDS; round++) {
    const remaining = o.deadline - Date.now();
    if (remaining < 5_000) throw new Error("The assistant timed out — try again.");
    const lastRound = round === OPENAI_MAX_TOOL_ROUNDS;
    const data = await openaiChat(
      key,
      {
        model: CHAT_OPENAI_MODEL,
        temperature: 0.4,
        max_tokens: 1200,
        messages,
        ...(lastRound ? {} : { tools: toolSchemas }),
      },
      Math.min(OPENAI_TIMEOUT_MS, remaining),
    );
    const msg = data.choices?.[0]?.message;
    if (!msg) throw new Error("empty model response");

    const calls: any[] = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
    if (!calls.length) return { reply: String(msg.content || "").trim(), model: CHAT_OPENAI_MODEL, rounds: round + 1 };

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
    if (o.finished()) return { reply: "", model: CHAT_OPENAI_MODEL, rounds: round + 1 };
  }
  return { reply: "", model: CHAT_OPENAI_MODEL, rounds: OPENAI_MAX_TOOL_ROUNDS + 1 };
}

/** A failure worth showing in a log line, without a key or a long body. */
export function shortReason(e: unknown): string {
  const status = (e as any)?.status;
  const msg = String((e as Error)?.message ?? e).replace(/\s+/g, " ");
  return `${typeof status === "number" ? `${status} ` : ""}${msg}`.slice(0, 200);
}
