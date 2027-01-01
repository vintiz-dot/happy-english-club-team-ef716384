/**
 * _lib/chat-router-cache.ts — Layer 6: Auth-Scoped Semantic Cache & Tiered Model Router.
 *
 * Semantic Cache:
 *   - Exact normalized hash + high-threshold (>= 0.90 cosine similarity) dense
 *     semantic vector lookup for recurring read-only general/handbook queries.
 *   - Strictly partitioned by `(tenant_id, user_role, prompt_version, prompt_hash, kb_version)`
 *     so cached answers NEVER cross permission or config-version boundaries.
 *   - Hard bypass for any user-private, page-contextual, multi-turn, or live
 *     operational DB query.
 *
 * Tiered Model Router:
 *   - Classifies incoming requests by complexity score and risk level.
 *   - Routes simple single-turn FAQs, greetings, status lookups, and formatting
 *     to the fast low-cost tier (`claude-haiku-5-5`, `effort: "low"`).
 *   - Escalates multi-step reasoning, ambiguous policy synthesis, financial or
 *     setup actions, and staff multi-turn investigations to the primary frontier
 *     model (`claude-opus-5-5`, `effort: "medium"`), plus mid-flight escalation
 *     when tool chaining or low-confidence retrieval occurs.
 */
import { computeConfigHash, foldName, type AssistantRole } from "./chat-context.ts";
import { computeDenseSemanticEmbedding, cosineSimilarity } from "./chat-rag.ts";
import { getGeminiStandinModels, isGeminiStandinEnabled } from "./llm-router.ts";

export const DEFAULT_FAST_CLAUDE_MODEL = "claude-haiku-5-5";
export const DEFAULT_FRONTIER_CLAUDE_MODEL = "claude-opus-5-5";
export const DEFAULT_SEMANTIC_CACHE_THRESHOLD = 0.90;
export const DEFAULT_CACHE_TTL_MS = 15 * 60_000; // 15 minutes
export const MAX_PARTITION_ENTRIES = 64;

export interface CacheScope {
  tenantId: string;
  role: AssistantRole;
  promptVersion: string;
  promptHash?: string;
  kbVersion: string;
}

export interface CacheEntry {
  normalizedHash: string;
  query: string;
  embedding: number[];
  reply: string;
  toolsUsed: string[];
  model: string;
  createdAt: number;
}

export interface CacheHit {
  matchType: "exact" | "semantic";
  similarity: number;
  reply: string;
  toolsUsed: string[];
  model: string;
  partitionKey: string;
}

const PRIVATE_OR_LIVE_DATA_RE =
  /\b(?:my|me|mine|i|i'm|our|myself|this\s+(?:student|child|class|family|teacher|month|week|page)|here|today|tomorrow|yesterday|absent|attendance|register|invoice|bill|owes?|owed|balance|payroll|salary|pay|points?|score|leaderboard|homework|assignment|vocabulary|word\s+bank|mistakes?|errors?|enrol|create|set\s+up|record|payment|excuse|readjust|take\s+[\s\S]{1,20}\s+off|con\s+tôi|con\s+mình|bé\s+nhà|hóa\s+đơn\s+của|điểm\s+của|lịch\s+học\s+của)\b/i;

export class AuthScopedSemanticCache {
  private readonly partitions = new Map<string, CacheEntry[]>();
  private readonly similarityThreshold: number;
  private readonly ttlMs: number;

  constructor(opts: { similarityThreshold?: number; ttlMs?: number } = {}) {
    this.similarityThreshold = opts.similarityThreshold ?? DEFAULT_SEMANTIC_CACHE_THRESHOLD;
    this.ttlMs = opts.ttlMs ?? DEFAULT_CACHE_TTL_MS;
  }

  buildPartitionKey(scope: CacheScope): string {
    const tenant = String(scope.tenantId || "hec").trim().toLowerCase();
    return `tenant:${tenant}|role:${scope.role}|pver:${scope.promptVersion}|phash:${scope.promptHash ?? ""}|kbver:${scope.kbVersion}`;
  }

  /**
   * Returns true ONLY for standalone, non-contextual, general/policy questions
   * that contain zero user-private, student-specific, or live operational signals.
   */
  isCacheEligibleQuery(
    query: string,
    opts: { historyLength: number; hasPageRecord: boolean },
  ): boolean {
    if (opts.historyLength !== 1 || opts.hasPageRecord) return false;
    const trimmed = String(query ?? "").trim();
    if (trimmed.length < 16 || trimmed.length > 400) return false;
    if (PRIVATE_OR_LIVE_DATA_RE.test(trimmed)) return false;
    return true;
  }

  /**
   * Post-turn guard: only cache answers grounded exclusively in public/role-scoped
   * handbook retrieval (never cache turns that touched live student/class DB rows).
   */
  isCacheableTurnOutcome(
    toolsUsed: readonly string[],
    opts: { hasProposal: boolean; hasErrors: boolean; fallbackUsed: boolean; declined?: boolean },
  ): boolean {
    if (opts.hasProposal || opts.hasErrors || opts.fallbackUsed || opts.declined) return false;
    return toolsUsed.length > 0 && toolsUsed.every((t) => t === "search_school_handbook");
  }

  lookup(query: string, scope: CacheScope, now = Date.now()): CacheHit | null {
    const partitionKey = this.buildPartitionKey(scope);
    const entries = this.partitions.get(partitionKey);
    if (!entries || !entries.length) return null;

    const fresh = entries.filter((e) => now - e.createdAt <= this.ttlMs);
    if (fresh.length !== entries.length) {
      this.partitions.set(partitionKey, fresh);
    }
    if (!fresh.length) return null;

    const normHash = computeConfigHash(foldName(query));
    for (const entry of fresh) {
      if (entry.normalizedHash === normHash) {
        return {
          matchType: "exact",
          similarity: 1,
          reply: entry.reply,
          toolsUsed: [...entry.toolsUsed],
          model: entry.model,
          partitionKey,
        };
      }
    }

    const qEmbedding = computeDenseSemanticEmbedding(query);
    let best: { entry: CacheEntry; sim: number } | null = null;
    for (const entry of fresh) {
      const sim = cosineSimilarity(qEmbedding, entry.embedding);
      if (sim >= this.similarityThreshold && (!best || sim > best.sim)) {
        best = { entry, sim };
      }
    }

    if (!best) return null;
    return {
      matchType: "semantic",
      similarity: Number(best.sim.toFixed(4)),
      reply: best.entry.reply,
      toolsUsed: [...best.entry.toolsUsed],
      model: best.entry.model,
      partitionKey,
    };
  }

  store(
    query: string,
    reply: string,
    toolsUsed: readonly string[],
    model: string,
    scope: CacheScope,
    now = Date.now(),
  ): void {
    const trimmedReply = String(reply ?? "").trim();
    if (!trimmedReply) return;
    const partitionKey = this.buildPartitionKey(scope);
    const entries = (this.partitions.get(partitionKey) ?? []).filter((e) => now - e.createdAt <= this.ttlMs);
    const normHash = computeConfigHash(foldName(query));

    const existingIdx = entries.findIndex((e) => e.normalizedHash === normHash);
    if (existingIdx >= 0) entries.splice(existingIdx, 1);

    entries.push({
      normalizedHash: normHash,
      query,
      embedding: computeDenseSemanticEmbedding(query),
      reply: trimmedReply,
      toolsUsed: [...toolsUsed],
      model,
      createdAt: now,
    });

    while (entries.length > MAX_PARTITION_ENTRIES) {
      entries.shift();
    }
    this.partitions.set(partitionKey, entries);
  }

  clear(): void {
    this.partitions.clear();
  }
}

export const defaultSemanticCache = new AuthScopedSemanticCache();

// ── Tiered Model Router ────────────────────────────────────────────────────

export interface RouterDecision {
  tier: "fast" | "frontier";
  model: string;
  effort: "low" | "medium";
  maxTokens: number;
  complexityScore: number;
  riskLevel: "low" | "medium" | "high";
  reason: string;
  cacheStatus?: "hit" | "miss" | "bypassed";
  escalated?: boolean;
  escalationReason?: string;
}

const HIGH_RISK_OR_FINANCIAL_RE =
  /\b(?:enrol|create|set\s+up|record|payment|payroll|salary|tuition|invoice|bill|owes?|owed|balance|discount|excuse|readjust|override|frozen|closed|refund|delete|competitor|apollo|ila|vus|british\s+council|language\s+link)\b/i;

const MULTI_STEP_SYNTHESIS_RE =
  /\b(?:why|explain|analyse|analyze|summarise|summarize|draft|feedback|progress|quiet|struggl|mistakes?|errors?|breakdown|compare|difference\s+between|and\s+also)\b/i;

export function classifyAndRouteQuery(opts: {
  query: string;
  role: AssistantRole;
  historyLength: number;
  hasPageContext: boolean;
  fastModel?: string;
  frontierModel?: string;
}): RouterDecision {
  const env = (globalThis as any).Deno?.env;
  const standinModels = isGeminiStandinEnabled() ? getGeminiStandinModels() : null;
  const fastModel =
    opts.fastModel ||
    (standinModels ? standinModels.cheap : env?.get("CHAT_FAST_CLAUDE_MODEL") || DEFAULT_FAST_CLAUDE_MODEL);
  const frontierModel =
    opts.frontierModel ||
    (standinModels ? standinModels.strong : env?.get("CHAT_CLAUDE_MODEL") || DEFAULT_FRONTIER_CLAUDE_MODEL);
  const q = String(opts.query ?? "").trim();

  let score = 0;
  const reasons: string[] = [];
  let riskLevel: RouterDecision["riskLevel"] = "low";

  if (HIGH_RISK_OR_FINANCIAL_RE.test(q)) {
    score += 0.55;
    riskLevel = "high";
    reasons.push("financial_mutation_or_brand_sensitive");
  }
  if (MULTI_STEP_SYNTHESIS_RE.test(q) || q.length > 140) {
    score += 0.35;
    if (riskLevel === "low") riskLevel = "medium";
    reasons.push("multi_step_or_synthesis");
  }
  if (opts.historyLength > 1) {
    score += 0.30;
    if (riskLevel === "low") riskLevel = "medium";
    reasons.push("multi_turn_context");
  }
  if (opts.hasPageContext && (opts.role === "admin" || opts.role === "teacher")) {
    score += 0.25;
    reasons.push("staff_page_context");
  }
  if (opts.role === "admin") {
    score += 0.40;
    if (riskLevel === "low") riskLevel = "medium";
    reasons.push("admin_schoolwide_scope");
  }

  const complexityScore = Number(Math.min(1, score).toFixed(2));
  const staffEffort: "low" | "medium" = opts.role === "admin" || opts.role === "teacher" ? "medium" : "low";

  if (complexityScore >= 0.35 || riskLevel === "high") {
    return {
      tier: "frontier",
      model: frontierModel,
      effort: staffEffort,
      maxTokens: 16_000,
      complexityScore,
      riskLevel,
      reason: reasons.join(",") || "complex_query",
    };
  }

  return {
    tier: "fast",
    model: fastModel,
    effort: "low",
    maxTokens: 4_096,
    complexityScore,
    riskLevel: "low",
    reason: reasons.join(",") || "simple_faq_or_lookup",
  };
}

const FRONTIER_ESCALATION_TOOLS = new Set([
  "propose_changes",
  "propose_money_change",
  "get_tuition_breakdown",
  "get_payroll",
  "get_invoices",
  "get_outstanding_balances",
  "get_progress_reports",
]);

/**
 * Mid-flight escalation check: upgrades a `fast` tier request to the primary
 * frontier model if multi-step tool chaining, financial tools, or low-confidence
 * RAG abstention/synthesis is encountered.
 */
export function shouldEscalateMidFlight(opts: {
  currentTier: "fast" | "frontier";
  round: number;
  toolsCalledInRound: readonly string[];
  ragLowConfidence?: boolean;
}): { escalate: boolean; reason?: string } {
  if (opts.currentTier === "frontier") return { escalate: false };
  if (opts.ragLowConfidence) {
    return { escalate: true, reason: "low_confidence_rag_abstention_or_synthesis" };
  }
  if (opts.toolsCalledInRound.some((t) => FRONTIER_ESCALATION_TOOLS.has(t))) {
    return { escalate: true, reason: "financial_or_report_tool_invoked" };
  }
  if (opts.round >= 1 || opts.toolsCalledInRound.length > 2) {
    return { escalate: true, reason: "multi_step_tool_reasoning" };
  }
  return { escalate: false };
}
