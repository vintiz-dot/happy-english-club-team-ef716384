/**
 * Data access layer for Admin > LLM models (`/admin?tab=llm-models`).
 *
 * Reads `llm_model_catalog`, `llm_task_configs`, and `llm_admin_cost_summary` through the caller's
 * authenticated admin session (RLS enforced), and invokes `llm-control` for live provider `/models`
 * discovery, secret readiness, and connection health pings.
 */
import { supabase } from "@/integrations/supabase/client";
import type {
  DbTaskConfig,
  LlmCapability,
  LlmCatalogModel,
  LlmModality,
  LlmMode,
  LlmProvider,
  TaskUsageStats,
} from "@/lib/llm/catalog";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

export const LLM_CATALOG_KEY = ["admin", "llm", "catalog"] as const;
export const LLM_CONFIGS_KEY = ["admin", "llm", "configs"] as const;
export const LLM_COST_KEY = ["admin", "llm", "cost"] as const;
export const LLM_STATUS_KEY = ["admin", "llm", "status"] as const;
export const LLM_LIFECYCLE_KEY = ["admin", "llm", "lifecycle"] as const;

export interface LlmModelReplacementRow {
  id: string;
  ran_at: string;
  trigger: "cron" | "admin" | "manual";
  action: "removed_model" | "replaced_primary" | "replaced_fallback" | "added_fallback" | "probe_failed";
  provider: string;
  old_model_id: string;
  new_provider: string | null;
  new_model_id: string | null;
  task_key: string | null;
  reason: string;
  old_cost_in: number | null;
  old_cost_out: number | null;
  new_cost_in: number | null;
  new_cost_out: number | null;
}

export interface LlmLifecycleStatusResponse {
  migrationMissing?: boolean;
  last_replacement_at: string | null;
  last_synced_at: string | null;
  unavailable_catalog_count: number;
  unavailable_task_count: number;
  recent: LlmModelReplacementRow[];
}

export interface LlmProviderStatusMap {
  [provider: string]: {
    configured: boolean;
    secretName: string;
    baseUrlSecret?: string;
    activeHost?: string;
    isCustomEndpoint?: boolean;
  };
}

export interface LlmControlStatusResponse {
  ok: boolean;
  edgeRegion?: string;
  providers: LlmProviderStatusMap;
  envOverrides: Record<string, string | null>;
}

export interface LlmCostSummaryResponse {
  migrationMissing?: boolean;
  window_days: number;
  total_calls: number;
  ok_calls: number;
  error_calls: number;
  fallback_calls: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_reasoning_tokens: number;
  total_audio_seconds: number;
  total_images: number;
  total_cost_usd: number;
  avg_latency_ms: number;
  by_task: TaskUsageStats[];
  by_provider: {
    provider: string;
    calls: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
  }[];
  by_model: {
    provider: string;
    model_id: string;
    calls: number;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number;
    avg_latency_ms: number;
  }[];
  daily: {
    day: string;
    calls: number;
    cost_usd: number;
  }[];
  recent_events: {
    id: string;
    task_key: string;
    function_name: string;
    provider: string;
    model_id: string;
    mode: string | null;
    input_tokens: number;
    output_tokens: number;
    reasoning_tokens: number;
    audio_seconds: number;
    images_count: number;
    cost_usd: number;
    latency_ms: number | null;
    is_fallback: boolean;
    status: "ok" | "error";
    error_code: string | null;
    created_at: string;
  }[];
}

function isSchemaMissing(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return (
    err.code === "PGRST205" ||
    err.code === "PGRST202" ||
    err.code === "42P01" ||
    err.code === "42883" ||
    /schema cache|does not exist|Could not find/i.test(err.message ?? "")
  );
}

export async function readLlmModelCatalog(): Promise<{ rows: Partial<LlmCatalogModel>[]; migrationMissing: boolean }> {
  const { data, error } = await db
    .from("llm_model_catalog")
    .select("*")
    .order("provider", { ascending: true })
    .order("display_name", { ascending: true });
  if (error) {
    if (isSchemaMissing(error)) return { rows: [], migrationMissing: true };
    throw new Error(error.message || "Could not load the model catalog.");
  }
  return { rows: Array.isArray(data) ? data : [], migrationMissing: false };
}

export async function readLlmTaskConfigs(): Promise<{ rows: DbTaskConfig[]; migrationMissing: boolean }> {
  const { data, error } = await db
    .from("llm_task_configs")
    .select("*")
    .order("task_key", { ascending: true });
  if (error) {
    if (isSchemaMissing(error)) return { rows: [], migrationMissing: true };
    throw new Error(error.message || "Could not load task routing settings.");
  }
  return { rows: Array.isArray(data) ? data : [], migrationMissing: false };
}

export async function readLlmCostSummary(days: number): Promise<LlmCostSummaryResponse> {
  const { data, error } = await db.rpc("llm_admin_cost_summary", { p_days: days });
  if (error) {
    if (isSchemaMissing(error)) {
      return {
        migrationMissing: true,
        window_days: days,
        total_calls: 0,
        ok_calls: 0,
        error_calls: 0,
        fallback_calls: 0,
        total_input_tokens: 0,
        total_output_tokens: 0,
        total_reasoning_tokens: 0,
        total_audio_seconds: 0,
        total_images: 0,
        total_cost_usd: 0,
        avg_latency_ms: 0,
        by_task: [],
        by_provider: [],
        by_model: [],
        daily: [],
        recent_events: [],
      };
    }
    throw new Error(error.message || "Could not load LLM cost summary.");
  }
  return data as LlmCostSummaryResponse;
}

export async function readLlmProviderStatus(): Promise<LlmControlStatusResponse | null> {
  const { data, error } = await supabase.functions.invoke("llm-control", {
    body: { action: "status" },
  });
  if (error || !data?.ok) return null;
  return data as LlmControlStatusResponse;
}

export async function syncLiveProviderModels(): Promise<{
  ok: boolean;
  syncedAt: string;
  upserted: number;
  providerResults: Record<string, { configured: boolean; ok: boolean; count: number; note?: string }>;
}> {
  const { data, error } = await supabase.functions.invoke("llm-control", {
    body: { action: "sync_models" },
  });
  if (error) throw new Error(error.message || "Live model sync could not reach llm-control.");
  if (!data?.ok) throw new Error(data?.error || "Live model sync failed.");
  return data;
}

export async function runLlmModelMaintenance(): Promise<{
  ok: boolean;
  trigger: string;
  ranAt: string;
  upserted: number;
  removedCount: number;
  removed: { id: string; reason: string }[];
  replacedCount: number;
  replaced: { task_key: string; role: string; from: string; to: string; reason: string }[];
  authoritativeProviders: string[];
  providerResults: Record<string, { configured: boolean; ok: boolean; count: number; note?: string }>;
}> {
  const { data, error } = await supabase.functions.invoke("llm-control", {
    body: { action: "maintain_models" },
  });
  if (error) throw new Error(error.message || "Model maintenance worker could not reach llm-control.");
  if (!data?.ok) throw new Error(data?.error || "Model maintenance failed.");
  return data;
}

export async function readLlmModelLifecycleStatus(): Promise<LlmLifecycleStatusResponse> {
  const { data, error } = await db.rpc("llm_admin_model_lifecycle_status");
  if (error) {
    if (isSchemaMissing(error)) {
      return {
        migrationMissing: true,
        last_replacement_at: null,
        last_synced_at: null,
        unavailable_catalog_count: 0,
        unavailable_task_count: 0,
        recent: [],
      };
    }
    throw new Error(error.message || "Could not load model lifecycle status.");
  }
  return data as LlmLifecycleStatusResponse;
}

export async function testLlmModelConnection(input: {
  provider: LlmProvider;
  modelId: string;
  mode: LlmMode;
}): Promise<{
  ok: boolean;
  latencyMs?: number;
  edgeRegion?: string;
  upstreamHost?: string;
  costUsd?: number;
  model?: string;
  error?: string;
  missingSecret?: string;
}> {
  const { data, error } = await supabase.functions.invoke("llm-control", {
    body: {
      action: "test_model",
      provider: input.provider,
      model_id: input.modelId,
      mode: input.mode,
    },
  });
  if (error) throw new Error(error.message || "Could not run model test.");
  return data;
}

export async function saveLlmTaskConfig(input: {
  taskKey: string;
  functionName: string;
  provider: LlmProvider;
  modelId: string;
  mode: LlmMode;
  fallbackProvider?: LlmProvider | null;
  fallbackModelId?: string | null;
  notes?: string | null;
}): Promise<DbTaskConfig> {
  const { data, error } = await db.rpc("llm_admin_set_task_config", {
    p_task_key: input.taskKey,
    p_function_name: input.functionName,
    p_provider: input.provider,
    p_model_id: input.modelId,
    p_mode: input.mode,
    p_fallback_provider: input.fallbackProvider ?? null,
    p_fallback_model_id: input.fallbackModelId ?? null,
    p_temperature: null,
    p_max_tokens: null,
    p_enabled: true,
    p_notes: input.notes ?? null,
  });
  if (error) throw new Error(error.message || "Could not save routing change.");
  return data as DbTaskConfig;
}

export async function resetLlmTaskConfig(taskKey: string): Promise<{ ok: boolean; removed: number }> {
  const { data, error } = await db.rpc("llm_admin_reset_task_config", { p_task_key: taskKey });
  if (error) throw new Error(error.message || "Could not reset routing setting.");
  return data as { ok: boolean; removed: number };
}

export async function upsertCustomLlmModel(input: {
  provider: LlmProvider;
  modelId: string;
  displayName: string;
  modality: LlmModality;
  capabilities: LlmCapability[];
  supportedModes: LlmMode[];
  inputUsdPer1M: number;
  outputUsdPer1M: number;
  unitUsd?: number | null;
  unitKind?: "tokens" | "minute" | "image";
  contextWindow?: number | null;
  speedTier?: "instant" | "fast" | "balanced" | "thorough";
  qualityTier?: "frontier" | "high" | "standard" | "economy";
  notes?: string | null;
}): Promise<LlmCatalogModel> {
  const { data, error } = await db.rpc("llm_admin_upsert_model", {
    p_provider: input.provider,
    p_model_id: input.modelId,
    p_display_name: input.displayName,
    p_modality: input.modality,
    p_capabilities: input.capabilities,
    p_supported_modes: input.supportedModes,
    p_input_usd_per_1m: input.inputUsdPer1M,
    p_output_usd_per_1m: input.outputUsdPer1M,
    p_unit_usd: input.unitUsd ?? null,
    p_unit_kind: input.unitKind ?? "tokens",
    p_context_window: input.contextWindow ?? null,
    p_max_output_tokens: null,
    p_speed_tier: input.speedTier ?? "balanced",
    p_quality_tier: input.qualityTier ?? "high",
    p_notes: input.notes ?? null,
  });
  if (error) throw new Error(error.message || "Could not save model to catalog.");
  return data as LlmCatalogModel;
}
