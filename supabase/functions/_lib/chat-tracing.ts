/**
 * _lib/chat-tracing.ts — Layer 7: Full-Stack Observability & Distributed Tracing.
 *
 * Captures a structured, PII-masked JSON trace (`event: "hec_assistant_trace"`)
 * for every assistant turn with zero database writes (preserving chat's strict
 * read-only invariant):
 *   - trace_id (`trc_...`)
 *   - prompt_version, prompt_hash, kb_version
 *   - router_decision (tier, selected model, complexity, risk, cache status, mid-flight escalation)
 *   - rag_retrieval (chunk IDs, source_id, section, lexical/vector/rerank scores, confidence_gated)
 *   - tool_spans (tool name, redacted input preview, output byte size, duration_ms, status)
 *   - rbac_decisions (target_type, target, allow/deny, reason)
 *   - guardrails (inbound stripped chars, injection flag/score, outbound redactions)
 *   - latency_ms breakdown & token usage + estimated USD cost
 */
import type { AssistantRole } from "./chat-context.ts";
import { maskOutboundText } from "./chat-guardrails.ts";
import type { RetrievedChunk } from "./chat-rag.ts";
import type { RouterDecision } from "./chat-router-cache.ts";

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cache_creation_input_tokens: number;
}

export interface ToolSpan {
  tool: string;
  duration_ms: number;
  status: "ok" | "refused" | "error";
  arg_keys: string[];
  input_preview: string;
  output_bytes: number;
}

export interface RbacDecisionLog {
  target_type: "tool" | "rag" | "record";
  target: string;
  decision: "allow" | "deny";
  reason: string;
}

export interface RagChunkTrace {
  chunk_id: string;
  source_id: string;
  section: string;
  lexical_score: number;
  vector_score: number;
  rerank_score: number;
}

export interface AssistantTracePayload {
  event: "hec_assistant_trace";
  trace_id: string;
  timestamp: string;
  prompt_version: string;
  prompt_hash: string;
  kb_version: string;
  caller: {
    role: AssistantRole;
    roles_count: number;
  };
  router_decision: RouterDecision | null;
  guardrails: {
    inbound_stripped_chars: number;
    inbound_wrapped_untrusted: boolean;
    injection_detected: boolean;
    injection_score: number;
    injection_categories: string[];
    tool_breakouts_neutralized: number;
    outbound_redactions: string[];
    canary_triggered: boolean;
  };
  rag_confidence_gated: boolean;
  rag_retrieval: RagChunkTrace[];
  rbac_decisions: RbacDecisionLog[];
  tool_spans: ToolSpan[];
  model_answered: string;
  rounds: number;
  fallback_reason: string | null;
  latency_ms: {
    total: number;
    auth_and_context: number;
    guardrail_inbound: number;
    model_and_tools: number;
    guardrail_outbound: number;
  };
  tokens: TokenUsage;
  estimated_cost_usd: number;
}

/** Approximate per-1M-token USD pricing for cost observability. */
const MODEL_RATES_PER_1M: Record<string, { input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-5": { input: 15.0, output: 75.0, cacheRead: 1.5 },
  "claude-sonnet-5-5": { input: 3.0, output: 15.0, cacheRead: 0.3 },
  "claude-haiku-5-5": { input: 0.8, output: 4.0, cacheRead: 0.08 },
  "gpt-4o-mini": { input: 0.15, output: 0.6, cacheRead: 0.075 },
};

export function estimateTokenCostUsd(model: string, usage: TokenUsage): number {
  const key = Object.keys(MODEL_RATES_PER_1M).find((k) => model.includes(k)) ?? "claude-opus-5-5";
  const rate = MODEL_RATES_PER_1M[key];
  const cost =
    (usage.input_tokens / 1_000_000) * rate.input +
    (usage.output_tokens / 1_000_000) * rate.output +
    (usage.cache_read_input_tokens / 1_000_000) * rate.cacheRead +
    (usage.cache_creation_input_tokens / 1_000_000) * (rate.input * 1.25);
  return Number(cost.toFixed(6));
}

export function generateTraceId(): string {
  const raw =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 14)}`;
  return `trc_${raw.slice(0, 24)}`;
}

export class TraceCollector {
  readonly traceId: string;
  private readonly startedAt: number;
  private readonly promptVersion: string;
  private readonly promptHash: string;
  private readonly kbVersion: string;
  private role: AssistantRole = "student";
  private rolesCount = 0;
  private routerDecision: RouterDecision | null = null;
  private inboundStrippedChars = 0;
  private inboundWrappedUntrusted = false;
  private injectionDetected = false;
  private injectionScore = 0;
  private readonly injectionCategories = new Set<string>();
  private toolBreakoutsNeutralized = 0;
  private readonly outboundRedactions: string[] = [];
  private canaryTriggered = false;
  private ragConfidenceGated = false;
  private readonly ragChunks: RagChunkTrace[] = [];
  private readonly rbacDecisions: RbacDecisionLog[] = [];
  private readonly toolSpans: ToolSpan[] = [];
  private authMs = 0;
  private inboundGuardrailMs = 0;
  private modelAndToolsMs = 0;
  private outboundGuardrailMs = 0;
  private tokens: TokenUsage = {
    input_tokens: 0,
    output_tokens: 0,
    cache_read_input_tokens: 0,
    cache_creation_input_tokens: 0,
  };

  constructor(meta: { promptVersion: string; promptHash: string; kbVersion: string; now?: number }) {
    this.traceId = generateTraceId();
    this.startedAt = meta.now ?? Date.now();
    this.promptVersion = meta.promptVersion;
    this.promptHash = meta.promptHash;
    this.kbVersion = meta.kbVersion;
  }

  setCaller(role: AssistantRole, rolesCount: number): void {
    this.role = role;
    this.rolesCount = rolesCount;
  }

  setRouterDecision(decision: RouterDecision): void {
    this.routerDecision = { ...decision };
  }

  markAuthComplete(ms: number): void {
    this.authMs = Math.max(0, Math.round(ms));
  }

  markInboundGuardrail(opts: {
    durationMs: number;
    strippedChars: number;
    wrappedUntrusted: boolean;
    injectionFlagged: boolean;
    injectionScore: number;
    categories: string[];
  }): void {
    this.inboundGuardrailMs = Math.max(0, Math.round(opts.durationMs));
    this.inboundStrippedChars += opts.strippedChars;
    if (opts.wrappedUntrusted) this.inboundWrappedUntrusted = true;
    if (opts.injectionFlagged) this.injectionDetected = true;
    if (opts.injectionScore > this.injectionScore) this.injectionScore = opts.injectionScore;
    for (const c of opts.categories) this.injectionCategories.add(c);
  }

  recordIndirectInjection(score: number, categories: string[], breakoutNeutralized: boolean): void {
    if (breakoutNeutralized) this.toolBreakoutsNeutralized++;
    if (score >= 0.55) this.injectionDetected = true;
    if (score > this.injectionScore) this.injectionScore = score;
    for (const c of categories) this.injectionCategories.add(c);
  }

  recordRagRetrieval(chunks: readonly RetrievedChunk[], confidenceGated: boolean): void {
    if (confidenceGated) this.ragConfidenceGated = true;
    for (const c of chunks) {
      this.ragChunks.push({
        chunk_id: c.id,
        source_id: c.source_id,
        section: c.section,
        lexical_score: c.lexical_score,
        vector_score: c.vector_score,
        rerank_score: c.rerank_score,
      });
    }
  }

  recordRbac(
    targetType: RbacDecisionLog["target_type"],
    target: string,
    decision: RbacDecisionLog["decision"],
    reason: string,
  ): void {
    this.rbacDecisions.push({
      target_type: targetType,
      target,
      decision,
      reason: reason.slice(0, 160),
    });
  }

  recordToolSpan(opts: {
    tool: string;
    durationMs: number;
    status: ToolSpan["status"];
    args: Record<string, unknown>;
    outputBytes: number;
  }): void {
    const rawPreview = JSON.stringify(opts.args ?? {}).slice(0, 200);
    const maskedPreview = maskOutboundText(rawPreview, { role: this.role, forLog: true }).text;
    this.toolSpans.push({
      tool: opts.tool,
      duration_ms: Math.max(0, Math.round(opts.durationMs)),
      status: opts.status,
      arg_keys: Object.keys(opts.args ?? {}),
      input_preview: maskedPreview,
      output_bytes: opts.outputBytes,
    });
  }

  markModelComplete(durationMs: number, usage?: Partial<TokenUsage>): void {
    this.modelAndToolsMs = Math.max(0, Math.round(durationMs));
    if (usage) {
      this.tokens = {
        input_tokens: Number(usage.input_tokens ?? 0),
        output_tokens: Number(usage.output_tokens ?? 0),
        cache_read_input_tokens: Number(usage.cache_read_input_tokens ?? 0),
        cache_creation_input_tokens: Number(usage.cache_creation_input_tokens ?? 0),
      };
    }
  }

  markOutboundGuardrail(durationMs: number, redactions: string[], canaryTriggered: boolean): void {
    this.outboundGuardrailMs = Math.max(0, Math.round(durationMs));
    this.outboundRedactions.push(...redactions);
    if (canaryTriggered) this.canaryTriggered = true;
  }

  finalize(opts: { model: string; rounds: number; fallbackReason: string | null }): AssistantTracePayload {
    const total = Math.max(0, Date.now() - this.startedAt);
    return {
      event: "hec_assistant_trace",
      trace_id: this.traceId,
      timestamp: new Date().toISOString(),
      prompt_version: this.promptVersion,
      prompt_hash: this.promptHash,
      kb_version: this.kbVersion,
      caller: {
        role: this.role,
        roles_count: this.rolesCount,
      },
      router_decision: this.routerDecision,
      guardrails: {
        inbound_stripped_chars: this.inboundStrippedChars,
        inbound_wrapped_untrusted: this.inboundWrappedUntrusted,
        injection_detected: this.injectionDetected,
        injection_score: this.injectionScore,
        injection_categories: [...this.injectionCategories],
        tool_breakouts_neutralized: this.toolBreakoutsNeutralized,
        outbound_redactions: [...new Set(this.outboundRedactions)],
        canary_triggered: this.canaryTriggered,
      },
      rag_confidence_gated: this.ragConfidenceGated,
      rag_retrieval: this.ragChunks,
      rbac_decisions: this.rbacDecisions,
      tool_spans: this.toolSpans,
      model_answered: opts.model,
      rounds: opts.rounds,
      fallback_reason: opts.fallbackReason,
      latency_ms: {
        total,
        auth_and_context: this.authMs,
        guardrail_inbound: this.inboundGuardrailMs,
        model_and_tools: this.modelAndToolsMs,
        guardrail_outbound: this.outboundGuardrailMs,
      },
      tokens: this.tokens,
      estimated_cost_usd: estimateTokenCostUsd(opts.model, this.tokens),
    };
  }
}
