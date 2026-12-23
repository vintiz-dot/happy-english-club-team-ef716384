/**
 * Admin > LLM models (`/admin?tab=llm-models`) — LLM API Control Center.
 *
 * Built strictly against Project Aurelia (`docs/DESIGN_SYSTEM.md` & `docs/project-aurelia/DESIGN_CONTRACT.md`):
 *   - Semantic `--hec-*` tokens exclusively across light and nocturnal themes.
 *   - Editorial hierarchy (`Page`, `PageHeader`, `StatRow`, `UnderlineTabs`, `Section`, `FilterBar`,
 *     `Surface`, `StatusBadge`, `ChartFrame` with `animate: false` on money, `Table` + `RowList` below `sm`).
 *   - Four explicit states (loading skeleton, empty, error with retry, ready).
 *   - 44 px minimum touch targets (`min-h-hec-target`), visible labels, Hanoi 24-hour dates (`schoolDateTime.ts`).
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import {
  Activity,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  TriangleAlert,
  Zap,
} from "lucide-react";
import { scannedLlmFunctions } from "virtual:hec-llm-functions";
import {
  ChartFrame,
  chartTheme,
  EmptyState,
  ErrorState,
  FilterBar,
  FOCUS,
  NAME,
  Page,
  PageHeader,
  RowActions,
  RowItem,
  RowList,
  Section,
  SkeletonRows,
  Stat,
  StatRow,
  StatusBadge,
  Surface,
  Table,
  Tbody,
  Td,
  TdNum,
  Th,
  Thead,
  Tr,
  UnderlineTabs,
  UnderlineTabsContent,
} from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { dateText, dateTimeText } from "@/lib/schoolDateTime";
import { cn } from "@/lib/utils";
import {
  estimateTaskCost,
  findCatalogModel,
  formatModelPriceShort,
  formatUsd,
  isModelCompatibleWithTask,
  LLM_MODES,
  LLM_PROVIDERS,
  mergeAllLlmTasks,
  mergeModelCatalog,
  MODE_BY_ID,
  PROVIDER_BY_ID,
  type DbTaskConfig,
  type LlmCapability,
  type LlmCatalogModel,
  type LlmModality,
  type LlmMode,
  type LlmProvider,
  type LlmTaskCategory,
  type LlmTaskDefinition,
} from "@/lib/llm/catalog";
import {
  LLM_CATALOG_KEY,
  LLM_CONFIGS_KEY,
  LLM_COST_KEY,
  LLM_LIFECYCLE_KEY,
  LLM_STATUS_KEY,
  readLlmCostSummary,
  readLlmModelCatalog,
  readLlmModelLifecycleStatus,
  readLlmProviderStatus,
  readLlmTaskConfigs,
  resetLlmTaskConfig,
  runLlmModelMaintenance,
  saveLlmTaskConfig,
  syncLiveProviderModels,
  testLlmModelConnection,
  upsertCustomLlmModel,
} from "@/components/admin/llm/data";

type ActiveTab = "routing" | "costs" | "catalog";

interface DraftSelection {
  provider: LlmProvider;
  modelId: string;
  mode: LlmMode;
  fallbackKey: string; // "none" or "<provider>/<modelId>"
}

const CATEGORIES: ("all" | LlmTaskCategory)[] = [
  "all",
  "Vocabulary & Dictionary",
  "Lessons & Classroom Reports",
  "Student Work & Assessments",
  "Interactive Learning & Assistant",
  "Voice, Speech & Media",
];

const CAPABILITY_LABELS: Record<LlmCapability, string> = {
  text: "Text",
  json: "JSON schema",
  tools: "Tool use",
  vision: "Vision",
  audio_in: "Audio in",
  video_in: "Video in",
  streaming: "Streaming",
  thinking: "Thinking",
  stt: "Speech-to-text",
  image_gen: "Image gen",
};

function encodeFallback(provider: LlmProvider | null, modelId: string | null): string {
  return provider && modelId ? `${provider}::${modelId}` : "none";
}

function decodeFallback(val: string): { provider: LlmProvider | null; modelId: string | null } {
  if (!val || val === "none" || !val.includes("::")) return { provider: null, modelId: null };
  const idx = val.indexOf("::");
  return {
    provider: val.slice(0, idx) as LlmProvider,
    modelId: val.slice(idx + 2),
  };
}

export default function LlmControlTab() {
  const qc = useQueryClient();
  const [view, setView] = useState<ActiveTab>("routing");
  const [days, setDays] = useState<number>(30);

  // Filters for Functions & Routing
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [providerFilter, setProviderFilter] = useState<string>("all");
  const [stateFilter, setStateFilter] = useState<"all" | "overridden" | "default" | "savable">("all");

  // Filters for Model Catalog
  const [catalogQuery, setCatalogQuery] = useState("");
  const [catalogProvider, setCatalogProvider] = useState<string>("all");

  // Pending edits & busy actions
  const [drafts, setDrafts] = useState<Record<string, DraftSelection>>({});
  const [savingTask, setSavingTask] = useState<string | null>(null);
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; text: string }>>({});
  const [syncingModels, setSyncingModels] = useState(false);
  const [askResetAll, setAskResetAll] = useState(false);

  // Custom model registration dialog
  const [addModelOpen, setAddModelOpen] = useState(false);
  const [newProvider, setNewProvider] = useState<LlmProvider>("openai");
  const [newModelId, setNewModelId] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newModality, setNewModality] = useState<LlmModality>("chat");
  const [newInputPrice, setNewInputPrice] = useState("1.25");
  const [newOutputPrice, setNewOutputPrice] = useState("10.00");
  const [newContextWindow, setNewContextWindow] = useState("200000");
  const [newHasVision, setNewHasVision] = useState(true);
  const [newHasThinking, setNewHasThinking] = useState(true);
  const [newNotes, setNewNotes] = useState("");
  const [savingModel, setSavingModel] = useState(false);

  // Queries
  const catalogQueryRes = useQuery({
    queryKey: LLM_CATALOG_KEY,
    queryFn: readLlmModelCatalog,
    retry: false,
  });
  const configsQueryRes = useQuery({
    queryKey: LLM_CONFIGS_KEY,
    queryFn: readLlmTaskConfigs,
    retry: false,
  });
  const costQueryRes = useQuery({
    queryKey: [...LLM_COST_KEY, days],
    queryFn: () => readLlmCostSummary(days),
    retry: false,
  });
  const statusQueryRes = useQuery({
    queryKey: LLM_STATUS_KEY,
    queryFn: readLlmProviderStatus,
    retry: false,
    staleTime: 60_000,
  });
  const lifecycleQueryRes = useQuery({
    queryKey: LLM_LIFECYCLE_KEY,
    queryFn: readLlmModelLifecycleStatus,
    retry: false,
  });

  // Auto-sync live models once per browser session if keys are configured and no live_api rows exist yet
  const [autoSyncTried, setAutoSyncTried] = useState(false);
  useEffect(() => {
    if (autoSyncTried || catalogQueryRes.isLoading || statusQueryRes.isLoading) return;
    if (catalogQueryRes.data?.migrationMissing) return;
    const hasAnyKey = Object.values(statusQueryRes.data?.providers ?? {}).some((p) => p.configured);
    const hasSyncedRows = (catalogQueryRes.data?.rows ?? []).some((r) => r.source === "live_api");
    if (hasAnyKey && !hasSyncedRows) {
      setAutoSyncTried(true);
      syncLiveProviderModels()
        .then(() => qc.invalidateQueries({ queryKey: LLM_CATALOG_KEY }))
        .catch(() => undefined);
    }
  }, [autoSyncTried, catalogQueryRes.isLoading, catalogQueryRes.data, statusQueryRes.isLoading, statusQueryRes.data, qc]);

  const hasLiveSyncedRows = useMemo(
    () => (catalogQueryRes.data?.rows ?? []).some((r) => r.source === "live_api"),
    [catalogQueryRes.data?.rows],
  );
  const models = useMemo(
    () => mergeModelCatalog(catalogQueryRes.data?.rows ?? [], { liveOnly: hasLiveSyncedRows }),
    [catalogQueryRes.data?.rows, hasLiveSyncedRows],
  );

  const dbConfigMap = useMemo(() => {
    const m = new Map<string, DbTaskConfig>();
    for (const r of configsQueryRes.data?.rows ?? []) {
      if (r?.task_key) m.set(r.task_key, r);
    }
    return m;
  }, [configsQueryRes.data?.rows]);

  const usageByTaskMap = useMemo(() => {
    const m = new Map<string, (typeof costQueryRes.data)["by_task"][number]>();
    for (const r of costQueryRes.data?.by_task ?? []) {
      if (r?.task_key) m.set(r.task_key, r);
    }
    return m;
  }, [costQueryRes.data?.by_task]);

  const allTasks = useMemo(
    () =>
      mergeAllLlmTasks({
        scannedFunctions: scannedLlmFunctions,
        dbConfigs: configsQueryRes.data?.rows ?? [],
        usageByTask: costQueryRes.data?.by_task ?? [],
      }),
    [configsQueryRes.data?.rows, costQueryRes.data?.by_task],
  );

  const migrationMissing =
    Boolean(catalogQueryRes.data?.migrationMissing) ||
    Boolean(configsQueryRes.data?.migrationMissing) ||
    Boolean(costQueryRes.data?.migrationMissing);

  const effectiveForTask = (t: LlmTaskDefinition): DraftSelection & { hasDbOverride: boolean } => {
    const dbRow = dbConfigMap.get(t.taskKey);
    const saved: DraftSelection = dbRow
      ? {
          provider: dbRow.provider,
          modelId: dbRow.model_id,
          mode: dbRow.mode,
          fallbackKey: encodeFallback(dbRow.fallback_provider, dbRow.fallback_model_id),
        }
      : {
          provider: t.defaultProvider,
          modelId: t.defaultModelId,
          mode: t.defaultMode,
          fallbackKey: encodeFallback(t.defaultFallbackProvider, t.defaultFallbackModelId),
        };
    const draft = drafts[t.taskKey];
    return {
      ...(draft ?? saved),
      hasDbOverride: Boolean(dbRow && !dbRow.auto_discovered),
    };
  };

  const isTaskDirty = (t: LlmTaskDefinition): boolean => {
    const draft = drafts[t.taskKey];
    if (!draft) return false;
    const dbRow = dbConfigMap.get(t.taskKey);
    const baseProv = dbRow ? dbRow.provider : t.defaultProvider;
    const baseMod = dbRow ? dbRow.model_id : t.defaultModelId;
    const baseMode = dbRow ? dbRow.mode : t.defaultMode;
    const baseFb = encodeFallback(
      dbRow ? dbRow.fallback_provider : t.defaultFallbackProvider,
      dbRow ? dbRow.fallback_model_id : t.defaultFallbackModelId,
    );
    const staleTaskCount = useMemo(() => {
    if (!hasLiveSyncedRows) return 0;
    return (configsQueryRes.data?.rows ?? []).filter(
      (r) => !models.some((m) => m.provider === r.provider && m.model_id === r.model_id),
    ).length;
  }, [hasLiveSyncedRows, configsQueryRes.data?.rows, models]);
  const recentErrors = useMemo(
    () => (costData?.recent_events ?? []).filter((ev) => ev.status === "error"),
    [costData?.recent_events],
  );

  return (
      draft.provider !== baseProv ||
      draft.modelId !== baseMod ||
      draft.mode !== baseMode ||
      draft.fallbackKey !== baseFb
    );
  };

  // Portfolio-wide monthly run-rate & recommended optimization calculations
  const portfolioStats = useMemo(() => {
    const distinctFunctions = new Set(allTasks.map((t) => t.functionName)).size;
    let currentMonthlyUsd = 0;
    let recommendedMonthlyUsd = 0;
    let overriddenCount = 0;
    let savableTasks = 0;

    for (const t of allTasks) {
      const eff = effectiveForTask(t);
      if (eff.hasDbOverride) overriddenCount++;
      const curModel = findCatalogModel(models, eff.provider, eff.modelId);
      const curEst = estimateTaskCost(t, curModel, eff.mode);
      currentMonthlyUsd += curEst.monthlyUsd;

      const rec = t.recommendations[0];
      if (rec) {
        const recModel = findCatalogModel(models, rec.provider, rec.modelId);
        const recEst = estimateTaskCost(t, recModel, rec.mode);
        recommendedMonthlyUsd += recEst.monthlyUsd;
        if (curEst.monthlyUsd - recEst.monthlyUsd > 0.5) savableTasks++;
      } else {
        recommendedMonthlyUsd += curEst.monthlyUsd;
      }
    }

    return {
      distinctFunctions,
      totalTasks: allTasks.length,
      overriddenCount,
      currentMonthlyUsd,
      recommendedMonthlyUsd,
      potentialMonthlySavings: Math.max(0, currentMonthlyUsd - recommendedMonthlyUsd),
      savableTasks,
    };
  }, [allTasks, models, dbConfigMap, drafts]); // eslint-disable-line react-hooks/exhaustive-deps

  const lastSyncedIso = useMemo(() => {
    let latest = "";
    for (const m of models) {
      if (m.last_synced_at && m.last_synced_at > latest) latest = m.last_synced_at;
    }
    return latest || null;
  }, [models]);

  const handleSyncModels = async () => {
    setSyncingModels(true);
    try {
      const res = await runLlmModelMaintenance();
      await Promise.all([
        qc.invalidateQueries({ queryKey: LLM_CATALOG_KEY }),
        qc.invalidateQueries({ queryKey: LLM_CONFIGS_KEY }),
        qc.invalidateQueries({ queryKey: LLM_STATUS_KEY }),
        qc.invalidateQueries({ queryKey: LLM_LIFECYCLE_KEY }),
      ]);
      const parts = [`${res.upserted} live models synced`];
      if (res.removedCount > 0) parts.push(`${res.removedCount} deprecated removed`);
      if (res.replacedCount > 0) parts.push(`${res.replacedCount} task route${res.replacedCount === 1 ? "" : "s"} auto-replaced`);
      toast.success(parts.join(" · ") + ".");
    } catch (e) {
      // Fallback to basic sync if the worker action is not yet deployed
      try {
        const res = await syncLiveProviderModels();
        await Promise.all([
          qc.invalidateQueries({ queryKey: LLM_CATALOG_KEY }),
          qc.invalidateQueries({ queryKey: LLM_STATUS_KEY }),
        ]);
        toast.success(`Synced ${res.upserted} live models across provider APIs.`);
      } catch {
        toast.error(e instanceof Error ? e.message : "Could not sync live models.");
      }
    } finally {
      setSyncingModels(false);
    }
  };

  const updateDraft = (task: LlmTaskDefinition, patch: Partial<DraftSelection>) => {
    const current = effectiveForTask(task);
    const next: DraftSelection = {
      provider: patch.provider ?? current.provider,
      modelId: patch.modelId ?? current.modelId,
      mode: patch.mode ?? current.mode,
      fallbackKey: patch.fallbackKey ?? current.fallbackKey,
    };
    // When changing provider without specifying a modelId, pick the first compatible model from that provider
    if (patch.provider && !patch.modelId) {
      const compatible = models.filter((m) => m.provider === patch.provider && isModelCompatibleWithTask(m, task));
      const anyForProv = models.filter((m) => m.provider === patch.provider && m.modality === task.modality);
      const pick = compatible[0] ?? anyForProv[0];
      if (pick) {
        next.modelId = pick.model_id;
        if (!pick.supported_modes.includes(next.mode) && next.mode !== "off") {
          next.mode = pick.supported_modes[0] ?? "balanced";
        }
      }
    }
    setDrafts((prev) => ({ ...prev, [task.taskKey]: next }));
  };

  const handleSaveTask = async (task: LlmTaskDefinition, overrideSelection?: DraftSelection) => {
    const sel = overrideSelection ?? effectiveForTask(task);
    const fb = decodeFallback(sel.fallbackKey);
    setSavingTask(task.taskKey);
    try {
      await saveLlmTaskConfig({
        taskKey: task.taskKey,
        functionName: task.functionName,
        provider: sel.provider,
        modelId: sel.modelId,
        mode: sel.mode,
        fallbackProvider: fb.provider,
        fallbackModelId: fb.modelId,
      });
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[task.taskKey];
        return copy;
      });
      await qc.invalidateQueries({ queryKey: LLM_CONFIGS_KEY });
      toast.success(`Updated ${task.title} to ${sel.modelId} (${MODE_BY_ID[sel.mode]?.shortLabel ?? sel.mode}).`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save routing change.");
    } finally {
      setSavingTask(null);
    }
  };

  const handleResetTask = async (task: LlmTaskDefinition) => {
    setSavingTask(task.taskKey);
    try {
      await resetLlmTaskConfig(task.taskKey);
      setDrafts((prev) => {
        const copy = { ...prev };
        delete copy[task.taskKey];
        return copy;
      });
      await qc.invalidateQueries({ queryKey: LLM_CONFIGS_KEY });
      toast.success(`Restored ${task.title} to codebase defaults.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not reset task.");
    } finally {
      setSavingTask(null);
    }
  };

  const handleResetAll = async () => {
    await resetLlmTaskConfig("all");
    setDrafts({});
    await qc.invalidateQueries({ queryKey: LLM_CONFIGS_KEY });
    toast.success("All custom LLM routing overrides were reset to codebase defaults.");
  };

  const handleTestModel = async (key: string, provider: LlmProvider, modelId: string, mode: LlmMode) => {
    setTestingKey(key);
    try {
      const res = await testLlmModelConnection({ provider, modelId, mode });
      if (res.ok) {
        const line = `Connected in ${res.latencyMs ?? 0} ms`;
        setTestResults((prev) => ({ ...prev, [key]: { ok: true, text: line } }));
        toast.success(`${modelId}: ${line}`);
        void qc.invalidateQueries({ queryKey: LLM_COST_KEY });
      } else {
        const errLine = res.error || "Model did not answer.";
        setTestResults((prev) => ({ ...prev, [key]: { ok: false, text: errLine } }));
        toast.error(`${modelId}: ${errLine}`);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Test failed.";
      setTestResults((prev) => ({ ...prev, [key]: { ok: false, text: msg } }));
      toast.error(msg);
    } finally {
      setTestingKey(null);
    }
  };

  const handleSaveCustomModel = async () => {
    const cleanId = newModelId.trim();
    if (!cleanId) {
      toast.error("Enter the provider's exact model ID (for example: astra or claude-sonnet-5-5).");
      return;
    }
    setSavingModel(true);
    try {
      const caps: LlmCapability[] =
        newModality === "stt"
          ? ["stt"]
          : newModality === "image"
            ? ["image_gen"]
            : [
                "text",
                "json",
                "tools",
                "streaming",
                ...(newHasVision ? (["vision"] as LlmCapability[]) : []),
                ...(newHasThinking ? (["thinking"] as LlmCapability[]) : []),
              ];
      const modes: LlmMode[] =
        newModality === "chat" ? ["instant", "fast", "balanced", "deep"] : ["balanced"];
      await upsertCustomLlmModel({
        provider: newProvider,
        modelId: cleanId,
        displayName: newDisplayName.trim() || cleanId,
        modality: newModality,
        capabilities: caps,
        supportedModes: modes,
        inputUsdPer1M: Math.max(0, Number(newInputPrice) || 0),
        outputUsdPer1M: Math.max(0, Number(newOutputPrice) || 0),
        unitUsd: newModality === "stt" ? 0.006 : newModality === "image" ? 0.04 : null,
        unitKind: newModality === "stt" ? "minute" : newModality === "image" ? "image" : "tokens",
        contextWindow: newModality === "chat" ? Math.max(1024, Number(newContextWindow) || 128000) : null,
        notes: newNotes.trim() || null,
      });
      await qc.invalidateQueries({ queryKey: LLM_CATALOG_KEY });
      toast.success(`Saved ${cleanId} under ${PROVIDER_BY_ID[newProvider].shortName}.`);
      setAddModelOpen(false);
      setNewModelId("");
      setNewDisplayName("");
      setNewNotes("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save model.");
    } finally {
      setSavingModel(false);
    }
  };

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allTasks.filter((t) => {
      const eff = effectiveForTask(t);
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (providerFilter !== "all" && eff.provider !== providerFilter) return false;
      if (stateFilter === "overridden" && !eff.hasDbOverride) return false;
      if (stateFilter === "default" && eff.hasDbOverride) return false;
      if (stateFilter === "savable") {
        const curM = findCatalogModel(models, eff.provider, eff.modelId);
        const rec = t.recommendations[0];
        const recM = rec ? findCatalogModel(models, rec.provider, rec.modelId) : undefined;
        const delta = estimateTaskCost(t, curM, eff.mode).monthlyUsd - (rec ? estimateTaskCost(t, recM, rec.mode).monthlyUsd : 0);
        if (delta <= 0.5) return false;
      }
      if (!q) return true;
      const staleTaskCount = useMemo(() => {
    if (!hasLiveSyncedRows) return 0;
    return (configsQueryRes.data?.rows ?? []).filter(
      (r) => !models.some((m) => m.provider === r.provider && m.model_id === r.model_id),
    ).length;
  }, [hasLiveSyncedRows, configsQueryRes.data?.rows, models]);
  const recentErrors = useMemo(
    () => (costData?.recent_events ?? []).filter((ev) => ev.status === "error"),
    [costData?.recent_events],
  );

  return (
        t.title.toLowerCase().includes(q) ||
        t.functionName.toLowerCase().includes(q) ||
        t.taskKey.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        eff.modelId.toLowerCase().includes(q) ||
        eff.provider.toLowerCase().includes(q)
      );
    });
  }, [allTasks, query, categoryFilter, providerFilter, stateFilter, models, dbConfigMap, drafts]); // eslint-disable-line react-hooks/exhaustive-deps

  const isRoutingFiltered =
    query.trim() !== "" || categoryFilter !== "all" || providerFilter !== "all" || stateFilter !== "all";
  const resetRoutingFilters = () => {
    setQuery("");
    setCategoryFilter("all");
    setProviderFilter("all");
    setStateFilter("all");
  };

  // Filtered catalog models
  const filteredCatalog = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    return models.filter((m) => {
      if (catalogProvider !== "all" && m.provider !== catalogProvider) return false;
      if (!q) return true;
      const staleTaskCount = useMemo(() => {
    if (!hasLiveSyncedRows) return 0;
    return (configsQueryRes.data?.rows ?? []).filter(
      (r) => !models.some((m) => m.provider === r.provider && m.model_id === r.model_id),
    ).length;
  }, [hasLiveSyncedRows, configsQueryRes.data?.rows, models]);
  const recentErrors = useMemo(
    () => (costData?.recent_events ?? []).filter((ev) => ev.status === "error"),
    [costData?.recent_events],
  );

  return (
        m.display_name.toLowerCase().includes(q) ||
        m.model_id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        (m.notes ?? "").toLowerCase().includes(q)
      );
    });
  }, [models, catalogQuery, catalogProvider]);

  const activeUsageCountByModel = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of allTasks) {
      const eff = effectiveForTask(t);
      const id = `${eff.provider}/${eff.modelId}`.toLowerCase();
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [allTasks, dbConfigMap, drafts]); // eslint-disable-line react-hooks/exhaustive-deps

  const providerStatus = statusQueryRes.data?.providers ?? {};
  const costData = costQueryRes.data;
  const cTheme = chartTheme({ animate: false });
  const dailySeries = costData?.daily ?? [];
  const totalRecordedUsd = Number(costData?.total_cost_usd ?? 0);
  const byTaskRows = useMemo(() => {
    return allTasks
      .map((t) => {
        const rec = usageByTaskMap.get(t.taskKey);
        const eff = effectiveForTask(t);
        const activeM = findCatalogModel(models, eff.provider, eff.modelId);
        const est = estimateTaskCost(t, activeM, eff.mode);
        return {
          task: t,
          eff,
          activeModelName: activeM?.display_name ?? eff.modelId,
          calls: rec?.calls ?? 0,
          inputTokens: Number(rec?.input_tokens ?? 0),
          outputTokens: Number(rec?.output_tokens ?? 0),
          fallbacks: rec?.fallbacks ?? 0,
          errors: rec?.errors ?? 0,
          avgLatencyMs: rec?.avg_latency_ms ?? 0,
          recordedUsd: Number(rec?.cost_usd ?? 0),
          projectedMonthlyUsd: est.monthlyUsd,
          lastCalledAt: rec?.last_called_at ?? null,
        };
      })
      .sort((a, b) => b.recordedUsd - a.recordedUsd || b.projectedMonthlyUsd - a.projectedMonthlyUsd);
  }, [allTasks, usageByTaskMap, models, dbConfigMap, drafts]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Render Functions & Routing list ─────────────────────────────────────
  let routingBody: ReactNode;
  if (configsQueryRes.isLoading || catalogQueryRes.isLoading) {
    routingBody = <SkeletonRows rows={6} label="Loading LLM functions and model routing" />;
  } else if (configsQueryRes.isError) {
    routingBody = (
      <ErrorState
        title="The LLM routing settings could not be loaded"
        body={String((configsQueryRes.error as Error)?.message ?? "Check your connection and try again.")}
        onRetry={() => {
          void configsQueryRes.refetch();
          void catalogQueryRes.refetch();
        }}
        retrying={configsQueryRes.isFetching}
      />
    );
  } else if (filteredTasks.length === 0) {
    routingBody = (
      <EmptyState
        kind="filtered"
        title="No LLM function matches these filters"
        action={
          <Button variant="outline" onClick={resetRoutingFilters}>
            Reset filters
          </Button>
        }
      />
    );
  } else {
    routingBody = (
      <div className="space-y-4">
        {filteredTasks.map((task) => {
          const eff = effectiveForTask(task);
          const dirty = isTaskDirty(task);
          const activeModel = findCatalogModel(models, eff.provider, eff.modelId);
          const curEst = estimateTaskCost(task, activeModel, eff.mode);
          const recorded = usageByTaskMap.get(task.taskKey);
          const providerChoices = task.lockedProviders
            ? LLM_PROVIDERS.filter((p) => task.lockedProviders!.includes(p.id))
            : LLM_PROVIDERS;
          const providerModels = models.filter(
            (m) =>
              m.provider === eff.provider &&
              (isModelCompatibleWithTask(m, task) || m.model_id === eff.modelId),
          );
          const fallbackModels = models.filter(
            (m) =>
              m.modality === task.modality &&
              !(m.provider === eff.provider && m.model_id === eff.modelId) &&
              isModelCompatibleWithTask(m, task),
          );
          const keyInfo = providerStatus[eff.provider];
          const keyMissing = keyInfo && keyInfo.configured === false;
          const missingCaps = activeModel
            ? task.requiredCapabilities.filter(
                (c) => c !== "streaming" && !activeModel.capabilities.includes(c),
              )
            : [];
          const pingState = testResults[task.taskKey];
          const isSaving = savingTask === task.taskKey;
          const isTesting = testingKey === task.taskKey;

          const staleTaskCount = useMemo(() => {
    if (!hasLiveSyncedRows) return 0;
    return (configsQueryRes.data?.rows ?? []).filter(
      (r) => !models.some((m) => m.provider === r.provider && m.model_id === r.model_id),
    ).length;
  }, [hasLiveSyncedRows, configsQueryRes.data?.rows, models]);
  const recentErrors = useMemo(
    () => (costData?.recent_events ?? []).filter((ev) => ev.status === "error"),
    [costData?.recent_events],
  );

  return (
            <Surface key={task.taskKey} tone="plain" padding="md" className="space-y-4">
              {/* Header row: Title, edge function name, status badges, and recorded/projected cost */}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className={cn(NAME, "font-display text-hec-h2 font-medium text-hec-ink")}>
                      {task.title}
                    </h3>
                    {eff.hasDbOverride ? (
                      <StatusBadge tone="brass">Custom override</StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral">Default</StatusBadge>
                    )}
                    {task.autoDiscovered ? (
                      <StatusBadge tone="success">Auto-discovered</StatusBadge>
                    ) : null}
                    {dirty ? <StatusBadge tone="warn">Unsaved change</StatusBadge> : null}
                  </div>
                  <p className="text-hec-small text-hec-ink-soft">{task.description}</p>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-hec-caption text-hec-ink-faint">
                    <span className="rounded-hec-sm bg-hec-sunken px-2 py-0.5 font-mono text-hec-ink">
                      supabase/functions/{task.functionName}
                    </span>
                    <span>·</span>
                    <span>Task: {task.taskKey}</span>
                    <span>·</span>
                    <span>{task.category}</span>
                    {task.gateLimit && task.gateWindowSec ? (
                      <>
                        <span>·</span>
                        <span className="tabular-nums">
                          Limit: {task.gateLimit} calls / {Math.round(task.gateWindowSec / 60)}m
                        </span>
                      </>
                    ) : null}
                    {task.requiredCapabilities.map((cap) => (
                      <span
                        key={cap}
                        className="rounded-full border border-hec-line bg-hec-surface px-2 py-0.5 text-hec-caption text-hec-ink-soft"
                      >
                        {CAPABILITY_LABELS[cap] ?? cap}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Right-aligned cost summary */}
                <div className="flex shrink-0 flex-row flex-wrap items-baseline gap-4 border-t border-hec-line pt-3 lg:flex-col lg:items-end lg:gap-1 lg:border-t-0 lg:pt-0">
                  <div className="text-left lg:text-right">
                    <p className="text-hec-caption text-hec-ink-soft">Est. monthly ({task.workload.estMonthlyCalls.toLocaleString("en-US")} calls)</p>
                    <p className="whitespace-nowrap text-hec-h3 font-semibold tabular-nums text-hec-ink">
                      {formatUsd(curEst.monthlyUsd)}
                      <span className="ml-1 text-hec-caption font-normal text-hec-ink-soft">
                        ({formatUsd(curEst.perCallUsd)}/call)
                      </span>
                    </p>
                  </div>
                  <p className="whitespace-nowrap text-hec-caption tabular-nums text-hec-ink-soft">
                    Recorded ({days}d):{" "}
                    <span className="font-medium text-hec-ink">
                      {formatUsd(recorded?.cost_usd ?? 0)}
                    </span>{" "}
                    across {(recorded?.calls ?? 0).toLocaleString("en-US")} calls
                  </p>
                </div>
              </div>

              {/* Controls grid: Company / API, Model, Mode, Fallback */}
              <div className="grid gap-3 rounded-hec-md bg-hec-sunken p-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="min-w-0 space-y-2">
                  <Label htmlFor={`prov-${task.taskKey}`} className="block text-hec-small font-medium text-hec-ink">
                    LLM API provider
                  </Label>
                  <Select
                    value={eff.provider}
                    onValueChange={(v) => updateDraft(task, { provider: v as LlmProvider })}
                    disabled={providerChoices.length === 1}
                  >
                    <SelectTrigger id={`prov-${task.taskKey}`} className="min-h-hec-target bg-hec-raised">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {providerChoices.map((p) => {
                        const st = providerStatus[p.id];
                        const tag = st ? (st.configured ? "Key active" : "No key") : "";
                        const staleTaskCount = useMemo(() => {
    if (!hasLiveSyncedRows) return 0;
    return (configsQueryRes.data?.rows ?? []).filter(
      (r) => !models.some((m) => m.provider === r.provider && m.model_id === r.model_id),
    ).length;
  }, [hasLiveSyncedRows, configsQueryRes.data?.rows, models]);
  const recentErrors = useMemo(
    () => (costData?.recent_events ?? []).filter((ev) => ev.status === "error"),
    [costData?.recent_events],
  );

  return (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}{tag ? ` · ${tag}` : ""}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                <div className="min-w-0 space-y-2">
                  <Label htmlFor={`mod-${task.taskKey}`} className="block text-hec-small font-medium text-hec-ink">
                    Model
                  </Label>
                  <Select
                    value={eff.modelId}
                    onValueChange={(v) => updateDraft(task, { modelId: v })}
                  >
                    <SelectTrigger id={`mod-${task.taskKey}`} className="min-h-hec-target bg-hec-raised">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {providerModels.map((m) => (
                        <SelectItem key={m.id} value={m.model_id}>
                          {m.display_name} ({formatModelPriceShort(m)})
                        </SelectItem>
                      ))}
                      {!providerModels.some((m) => m.model_id === eff.modelId) ? (
                        <SelectItem value={eff.modelId}>{eff.modelId} (Custom)</SelectItem>
                      ) : null}
                    </SelectContent>
                  </Select>
                </div>

                <div className="min-w-0 space-y-2">
                  <Label htmlFor={`mode-${task.taskKey}`} className="block text-hec-small font-medium text-hec-ink">
                    Execution mode
                  </Label>
                  <Select
                    value={eff.mode}
                    onValueChange={(v) => updateDraft(task, { mode: v as LlmMode })}
                  >
                    <SelectTrigger id={`mode-${task.taskKey}`} className="min-h-hec-target bg-hec-raised">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LLM_MODES.filter((m) => task.allowedModes.includes(m.id)).map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="min-w-0 space-y-2">
                  <Label htmlFor={`fb-${task.taskKey}`} className="block text-hec-small font-medium text-hec-ink">
                    Automatic fallback
                  </Label>
                  <Select
                    value={eff.fallbackKey}
                    onValueChange={(v) => updateDraft(task, { fallbackKey: v })}
                    disabled={task.modality !== "chat" || Boolean(task.lockedProviders)}
                  >
                    <SelectTrigger id={`fb-${task.taskKey}`} className="min-h-hec-target bg-hec-raised">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No fallback model</SelectItem>
                      {fallbackModels.map((m) => (
                        <SelectItem key={m.id} value={`${m.provider}::${m.model_id}`}>
                          {PROVIDER_BY_ID[m.provider].shortName}: {m.display_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Warnings when API key is missing or capabilities mismatch */}
              {keyMissing ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-3 py-2 text-hec-small text-hec-ink"
                >
                  <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" />
                  <p className="min-w-0">
                    <span className="font-medium text-hec-warn">Missing API secret:</span>{" "}
                    Add <code className="font-mono">{keyInfo.secretName}</code> in Supabase Edge Function secrets before switching live traffic to {PROVIDER_BY_ID[eff.provider].shortName}.
                  </p>
                </div>
              ) : null}

              {missingCaps.length > 0 ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-hec-md border border-hec-warn/30 bg-hec-warn-tint px-3 py-2 text-hec-small text-hec-ink"
                >
                  <TriangleAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-hec-warn" />
                  <p className="min-w-0">
                    <span className="font-medium text-hec-warn">Capability check:</span>{" "}
                    This task uses {missingCaps.map((c) => CAPABILITY_LABELS[c]).join(", ")}, which {activeModel?.display_name ?? eff.modelId} does not list.
                  </p>
                </div>
              ) : null}

              {/* Recommended models strip + action buttons */}
              <div className="flex flex-col gap-3 pt-1 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                    Recommended models for this task
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {task.recommendations.map((rec) => {
                      const recModel = findCatalogModel(models, rec.provider, rec.modelId);
                      const recCost = estimateTaskCost(task, recModel, rec.mode);
                      const isCurrent =
                        eff.provider === rec.provider &&
                        eff.modelId === rec.modelId &&
                        eff.mode === rec.mode;
                      const staleTaskCount = useMemo(() => {
    if (!hasLiveSyncedRows) return 0;
    return (configsQueryRes.data?.rows ?? []).filter(
      (r) => !models.some((m) => m.provider === r.provider && m.model_id === r.model_id),
    ).length;
  }, [hasLiveSyncedRows, configsQueryRes.data?.rows, models]);
  const recentErrors = useMemo(
    () => (costData?.recent_events ?? []).filter((ev) => ev.status === "error"),
    [costData?.recent_events],
  );

  return (
                        <button
                          key={`${rec.badge}-${rec.provider}-${rec.modelId}-${rec.mode}`}
                          type="button"
                          title={rec.why}
                          onClick={() =>
                            updateDraft(task, {
                              provider: rec.provider,
                              modelId: rec.modelId,
                              mode: rec.mode,
                            })
                          }
                          className={cn(
                            "inline-flex min-h-hec-target items-center gap-2 rounded-hec-md border px-3 py-2 text-left text-hec-caption transition-colors duration-hec-1 ease-hec",
                            FOCUS,
                            isCurrent
                              ? "border-hec-brass bg-hec-raised font-medium text-hec-ink"
                              : "border-hec-line-strong bg-hec-surface text-hec-ink hover:bg-hec-sunken",
                          )}
                        >
                          <Sparkles aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-hec-brass" />
                          <span className="whitespace-normal break-words">
                            <span className="font-semibold">{rec.badge}:</span>{" "}
                            {recModel?.display_name ?? rec.modelId} · {MODE_BY_ID[rec.mode]?.shortLabel ?? rec.mode}{" "}
                            <span className="tabular-nums text-hec-ink-soft">
                              ({formatUsd(recCost.monthlyUsd)}/mo)
                            </span>
                          </span>
                          {isCurrent ? <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-hec-leaf" /> : null}
                        </button>
                      );
                    })}
                  </div>
                  {task.recommendations[0] ? (
                    <p className="text-hec-caption text-hec-ink-soft">
                      Why recommended: {
                        (task.recommendations.find(
                          (r) => r.provider === eff.provider && r.modelId === eff.modelId,
                        ) ?? task.recommendations[0]).why
                      }
                    </p>
                  ) : null}
                </div>

                {/* Row actions: Test, Reset, Save */}
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {pingState ? (
                    <StatusBadge tone={pingState.ok ? "success" : "danger"}>
                      {pingState.text}
                    </StatusBadge>
                  ) : null}
                  {task.modality === "chat" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-hec-target"
                      disabled={isTesting || isSaving}
                      onClick={() => handleTestModel(task.taskKey, eff.provider, eff.modelId, eff.mode)}
                    >
                      {isTesting ? (
                        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                      ) : (
                        <Zap aria-hidden="true" className="h-4 w-4" />
                      )}
                      {isTesting ? "Testing…" : "Test model"}
                    </Button>
                  ) : null}
                  {eff.hasDbOverride || dirty ? (
                    <Button
                      variant="quiet"
                      size="sm"
                      className="min-h-hec-target"
                      disabled={isSaving}
                      onClick={() => {
                        if (eff.hasDbOverride && !migrationMissing) {
                          void handleResetTask(task);
                        } else {
                          setDrafts((prev) => {
                            const copy = { ...prev };
                            delete copy[task.taskKey];
                            return copy;
                          });
                        }
                      }}
                    >
                      <RotateCcw aria-hidden="true" className="h-4 w-4" />
                      {eff.hasDbOverride ? "Use default" : "Discard"}
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    className="min-h-hec-target"
                    disabled={(!dirty && eff.hasDbOverride) || isSaving || migrationMissing}
                    onClick={() => handleSaveTask(task)}
                  >
                    {isSaving ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
                    {isSaving ? "Saving…" : dirty ? "Apply change" : "Pin setting"}
                  </Button>
                </div>
              </div>
            </Surface>
          );
        })}
      </div>
    );
  }

  const staleTaskCount = useMemo(() => {
    if (!hasLiveSyncedRows) return 0;
    return (configsQueryRes.data?.rows ?? []).filter(
      (r) => !models.some((m) => m.provider === r.provider && m.model_id === r.model_id),
    ).length;
  }, [hasLiveSyncedRows, configsQueryRes.data?.rows, models]);
  const recentErrors = useMemo(
    () => (costData?.recent_events ?? []).filter((ev) => ev.status === "error"),
    [costData?.recent_events],
  );

  return (
    <Page variant="wide" enter={false}>
      <PageHeader
        eyebrow="System"
        title="LLM models"
        description="Inspect every edge function that calls an LLM API, switch providers, models, and thinking modes in real time, sync newly released models from each company, and track cost breakdowns."
        actionsPlacement="title"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => setAddModelOpen(true)}
              disabled={migrationMissing}
              className="min-h-hec-target"
            >
              <Plus aria-hidden="true" className="h-4 w-4" />
              Register model
            </Button>
            <Button
              onClick={handleSyncModels}
              disabled={syncingModels || migrationMissing}
              className="min-h-hec-target"
            >
              <RefreshCw aria-hidden="true" className={cn("h-4 w-4", syncingModels && "animate-spin")} />
              {syncingModels ? "Checking & replacing…" : "Sync & replace deprecated"}
            </Button>
          </div>
        }
      />

      {migrationMissing ? (
        <Surface
          tone="raised"
          role="alert"
          className="border-hec-warn/30 bg-hec-warn-tint"
        >
          <div className="flex items-start gap-3">
            <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-hec-warn" />
            <div className="min-w-0 space-y-1">
              <p className="font-medium text-hec-warn">Database update waiting to be applied</p>
              <p className="text-hec-small text-hec-ink">
                Every discovered LLM function, built-in model catalog entry, and cost estimate is visible below. Applying migration{" "}
                <code className="font-mono">20261221163000_llm_api_control_center.sql</code> (automatic on merge to main) unlocks persistent live model switching and token telemetry.
              </p>
            </div>
          </div>
        </Surface>
      ) : null}

      {!migrationMissing && (staleTaskCount > 0 || recentErrors.length > 0) ? (
        <Surface tone="raised" role="alert" className="border-hec-danger/30 bg-hec-danger-tint">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <TriangleAlert aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-hec-danger" />
              <div className="min-w-0 space-y-1">
                <p className="font-medium text-hec-danger">
                  {staleTaskCount > 0
                    ? `${staleTaskCount} task route${staleTaskCount === 1 ? "" : "s"} point to unavailable or deprecated models`
                    : `${recentErrors.length} recent LLM call error${recentErrors.length === 1 ? "" : "s"} recorded`}
                </p>
                {recentErrors[0]?.error_code ? (
                  <p className="break-words text-hec-small text-hec-ink">
                    Latest error ({recentErrors[0].task_key} · {recentErrors[0].model_id}): {recentErrors[0].error_code}
                  </p>
                ) : (
                  <p className="text-hec-small text-hec-ink">
                    Run Sync &amp; replace deprecated to verify every provider and automatically move affected tasks to the lowest-cost live alternative.
                  </p>
                )}
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button variant="outline" size="sm" className="min-h-hec-target" onClick={() => setView("costs")}>
                View call errors
              </Button>
              <Button size="sm" className="min-h-hec-target" disabled={syncingModels} onClick={handleSyncModels}>
                {syncingModels ? "Replacing…" : "Replace now"}
              </Button>
            </div>
          </div>
        </Surface>
      ) : null}

      {/* Top Editorial KPIs (Aurelia StatRow) */}
      <StatRow columns={4} phoneColumns={1}>
        <Stat
          label="Tracked LLM tasks"
          value={portfolioStats.totalTasks.toLocaleString("en-US")}
          unit={`across ${portfolioStats.distinctFunctions} functions`}
          hint={
            portfolioStats.overriddenCount > 0
              ? `${portfolioStats.overriddenCount} custom routing override${portfolioStats.overriddenCount === 1 ? "" : "s"} active`
              : "Auto-discovers any new edge function calling an LLM"
          }
        />
        <Stat
          label={`Recorded spend (${days} days)`}
          value={formatUsd(totalRecordedUsd)}
          period={`${(costData?.total_calls ?? 0).toLocaleString("en-US")} calls`}
          hint={`${((Number(costData?.total_input_tokens ?? 0) + Number(costData?.total_output_tokens ?? 0)) / 1000).toFixed(1)}k tokens logged`}
        />
        <Stat
          label="Projected monthly run-rate"
          value={formatUsd(portfolioStats.currentMonthlyUsd)}
          period="At active models & modes"
          hint={`Recommended baseline: ${formatUsd(portfolioStats.recommendedMonthlyUsd)}/mo`}
        />
        <Stat
          label="Available catalog models"
          value={models.length.toLocaleString("en-US")}
          unit={`from ${LLM_PROVIDERS.length} providers`}
          hint={
            lastSyncedIso
              ? `Last live sync: ${dateTimeText(lastSyncedIso)}`
              : "Press Sync live models to pull newest releases"
          }
        />
      </StatRow>

      {/* Provider API Key Readiness Strip */}
      <Surface tone="sunken" padding="sm" aria-label="LLM company API readiness">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            {LLM_PROVIDERS.map((p) => {
              const st = providerStatus[p.id];
              const count = models.filter((m) => m.provider === p.id).length;
              const staleTaskCount = useMemo(() => {
    if (!hasLiveSyncedRows) return 0;
    return (configsQueryRes.data?.rows ?? []).filter(
      (r) => !models.some((m) => m.provider === r.provider && m.model_id === r.model_id),
    ).length;
  }, [hasLiveSyncedRows, configsQueryRes.data?.rows, models]);
  const recentErrors = useMemo(
    () => (costData?.recent_events ?? []).filter((ev) => ev.status === "error"),
    [costData?.recent_events],
  );

  return (
                <div
                  key={p.id}
                  className="inline-flex items-center gap-2 rounded-hec-md border border-hec-line bg-hec-surface px-3 py-2 text-hec-caption"
                >
                  <span className="font-semibold text-hec-ink">{p.shortName}</span>
                  <span className="tabular-nums text-hec-ink-soft">{count} models</span>
                  {st ? (
                    st.configured ? (
                      <StatusBadge tone="success">Key active</StatusBadge>
                    ) : (
                      <StatusBadge tone="neutral">No key</StatusBadge>
                    )
                  ) : null}
                </div>
              );
            })}
          </div>
          {portfolioStats.overriddenCount > 0 && !migrationMissing ? (
            <Button
              variant="outline"
              size="sm"
              className="min-h-hec-target border-hec-danger text-hec-danger hover:bg-hec-danger-tint"
              onClick={() => setAskResetAll(true)}
            >
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              Reset all overrides…
            </Button>
          ) : null}
        </div>
      </Surface>

      {/* Main Navigation Tabs */}
      <UnderlineTabs
        label="LLM API control views"
        value={view}
        onValueChange={(v) => setView(v as ActiveTab)}
        items={[
          { value: "routing", label: "Functions & routing", count: allTasks.length },
          { value: "costs", label: "Cost breakdown", count: costData?.total_calls ?? 0, countSuffix: "calls" },
          { value: "catalog", label: "Available models", count: models.length },
        ]}
      >
        {/* ── TAB 1: FUNCTIONS & ROUTING ────────────────────────────────── */}
        <UnderlineTabsContent value="routing" className="space-y-6">
          <FilterBar
            query={query}
            onQueryChange={setQuery}
            searchLabel="Search functions or tasks"
            placeholder="Vocabulary, lesson-report-draft, Opus, Astra…"
            resultCount={configsQueryRes.isLoading ? undefined : filteredTasks.length}
            formatResultCount={(n) => (n === 1 ? "1 LLM task" : `${n.toLocaleString("en-US")} LLM tasks`)}
            onReset={isRoutingFiltered ? resetRoutingFilters : undefined}
          >
            <div className="min-w-0 space-y-2 sm:w-56">
              <Label htmlFor="llm-cat-filter" className="block text-hec-small font-medium text-hec-ink">
                Area
              </Label>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger id="llm-cat-filter" className="min-h-hec-target">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c === "all" ? "All areas" : c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-2 sm:w-48">
              <Label htmlFor="llm-prov-filter" className="block text-hec-small font-medium text-hec-ink">
                Active provider
              </Label>
              <Select value={providerFilter} onValueChange={setProviderFilter}>
                <SelectTrigger id="llm-prov-filter" className="min-h-hec-target">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Any provider</SelectItem>
                  {LLM_PROVIDERS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.shortName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-2 sm:w-52">
              <Label htmlFor="llm-state-filter" className="block text-hec-small font-medium text-hec-ink">
                Routing state
              </Label>
              <Select value={stateFilter} onValueChange={(v) => setStateFilter(v as typeof stateFilter)}>
                <SelectTrigger id="llm-state-filter" className="min-h-hec-target">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All tasks</SelectItem>
                  <SelectItem value="overridden">Custom overrides ({portfolioStats.overriddenCount})</SelectItem>
                  <SelectItem value="default">Using codebase default</SelectItem>
                  <SelectItem value="savable">Can reduce monthly spend ({portfolioStats.savableTasks})</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </FilterBar>

          {routingBody}
        </UnderlineTabsContent>

        {/* ── TAB 2: COST BREAKDOWN & TELEMETRY ─────────────────────────── */}
        <UnderlineTabsContent value="costs" className="space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-hec-h1 font-medium text-hec-ink">Spend & usage breakdown</h2>
              <p className="text-hec-small text-hec-ink-soft">
                Recorded token, speech, and image costs from <code className="font-mono">llm_usage_events</code> alongside projected monthly run-rate per task.
              </p>
            </div>
            <div className="w-48 space-y-2">
              <Label htmlFor="llm-cost-window" className="block text-hec-small font-medium text-hec-ink">
                Time window
              </Label>
              <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
                <SelectTrigger id="llm-cost-window" className="min-h-hec-target">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="7">Last 7 days</SelectItem>
                  <SelectItem value="30">Last 30 days</SelectItem>
                  <SelectItem value="90">Last 90 days</SelectItem>
                  <SelectItem value="365">Last 12 months</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {costQueryRes.isLoading ? (
            <SkeletonRows rows={5} label="Loading LLM cost breakdown" />
          ) : costQueryRes.isError ? (
            <ErrorState
              title="The LLM cost breakdown could not be loaded"
              body={String((costQueryRes.error as Error)?.message ?? "Please try again.")}
              onRetry={() => void costQueryRes.refetch()}
              retrying={costQueryRes.isFetching}
            />
          ) : (
            <>
              {/* Daily USD Spend Chart (Money never animates: animate=false) */}
              <Surface tone="plain" padding="md">
                <ChartFrame
                  title="Daily recorded API spend"
                  unit="USD"
                  period={`Last ${days} days (Hanoi dates)`}
                  empty={dailySeries.length === 0}
                  emptyTitle="No recorded LLM calls in this window yet"
                  summary={
                    dailySeries.length === 0
                      ? "Calls will appear here automatically as students, teachers, and background jobs invoke edge functions."
                      : `Total recorded spend over the last ${days} days is ${formatUsd(totalRecordedUsd)} across ${(costData?.total_calls ?? 0).toLocaleString("en-US")} calls.`
                  }
                >
                  <BarChart data={dailySeries}>
                    <CartesianGrid {...cTheme.gridProps} />
                    <XAxis dataKey="day" {...cTheme.axisProps} />
                    <YAxis {...cTheme.axisProps} tickFormatter={(v) => `$${Number(v).toFixed(2)}`} />
                    <Tooltip
                      {...cTheme.tooltipProps}
                      formatter={(val: number) => [formatUsd(Number(val)), "Recorded spend"]}
                    />
                    <Bar dataKey="cost_usd" fill={cTheme.series[0]} radius={[4, 4, 0, 0]} {...cTheme.animationProps} />
                  </BarChart>
                </ChartFrame>
              </Surface>

              {/* Spend by Provider & Model */}
              <Section
                title="Spend by provider & model"
                description="Actual recorded token volume, average latency, and USD spend grouped by model."
              >
                {(costData?.by_model ?? []).length === 0 ? (
                  <EmptyState
                    kind="none"
                    compact
                    title="No model calls recorded in this period"
                    body="Projected monthly figures per function are shown in the task table below."
                  />
                ) : (
                  <>
                    <div className="hidden sm:block">
                      <Table caption="Recorded spend by provider and model">
                        <Thead>
                          <tr>
                            <Th>Provider</Th>
                            <Th>Model</Th>
                            <Th numeric>Calls</Th>
                            <Th numeric>Input tokens</Th>
                            <Th numeric>Output tokens</Th>
                            <Th numeric>Avg latency</Th>
                            <Th numeric>Recorded USD</Th>
                          </tr>
                        </Thead>
                        <Tbody>
                          {(costData?.by_model ?? []).map((m) => (
                            <Tr key={`${m.provider}-${m.model_id}`}>
                              <Td className="font-medium">
                                {PROVIDER_BY_ID[m.provider as LlmProvider]?.shortName ?? m.provider}
                              </Td>
                              <Td className="font-mono">{m.model_id}</Td>
                              <TdNum>{m.calls.toLocaleString("en-US")}</TdNum>
                              <TdNum>{Number(m.input_tokens).toLocaleString("en-US")}</TdNum>
                              <TdNum>{Number(m.output_tokens).toLocaleString("en-US")}</TdNum>
                              <TdNum>{m.avg_latency_ms ? `${m.avg_latency_ms.toLocaleString("en-US")} ms` : "—"}</TdNum>
                              <TdNum className="font-semibold">{formatUsd(m.cost_usd)}</TdNum>
                            </Tr>
                          ))}
                        </Tbody>
                      </Table>
                    </div>
                    <RowList className="sm:hidden" aria-label="Recorded spend by provider and model">
                      {(costData?.by_model ?? []).map((m) => (
                        <RowItem
                          key={`${m.provider}-${m.model_id}`}
                          title={m.model_id}
                          description={PROVIDER_BY_ID[m.provider as LlmProvider]?.name ?? m.provider}
                          trailing={<span className="font-semibold">{formatUsd(m.cost_usd)}</span>}
                          fields={[
                            { label: "Calls", value: m.calls.toLocaleString("en-US"), numeric: true },
                            {
                              label: "Tokens (in / out)",
                              value: `${Number(m.input_tokens).toLocaleString("en-US")} / ${Number(m.output_tokens).toLocaleString("en-US")}`,
                              numeric: true,
                            },
                          ]}
                        />
                      ))}
                    </RowList>
                  </>
                )}
              </Section>

              {/* Spend by Task & Projected Monthly Run-Rate */}
              <Section
                title="Cost breakdown by function & task"
                description="Compares recorded spend over the selected window with projected monthly run-rate under the currently active model and mode."
              >
                <div className="hidden sm:block">
                  <Table caption="LLM cost breakdown by function and task">
                    <Thead>
                      <tr>
                        <Th>Task & function</Th>
                        <Th>Active model & mode</Th>
                        <Th numeric>Calls ({days}d)</Th>
                        <Th numeric>Tokens (in / out)</Th>
                        <Th numeric>Recorded ({days}d)</Th>
                        <Th numeric>Est. monthly</Th>
                      </tr>
                    </Thead>
                    <Tbody>
                      {byTaskRows.map((r) => (
                        <Tr key={r.task.taskKey}>
                          <Td>
                            <p className={cn(NAME, "font-medium text-hec-ink")}>{r.task.title}</p>
                            <p className="font-mono text-hec-caption text-hec-ink-soft">
                              {r.task.functionName} ({r.task.taskKey})
                            </p>
                          </Td>
                          <Td>
                            <p className="font-medium text-hec-ink">
                              {PROVIDER_BY_ID[r.eff.provider]?.shortName}: {r.activeModelName}
                            </p>
                            <p className="text-hec-caption text-hec-ink-soft">
                              Mode: {MODE_BY_ID[r.eff.mode]?.label ?? r.eff.mode}
                            </p>
                          </Td>
                          <TdNum>
                            {r.calls.toLocaleString("en-US")}
                            {r.fallbacks > 0 ? (
                              <span className="block text-hec-caption text-hec-warn">
                                {r.fallbacks} fallback
                              </span>
                            ) : null}
                          </TdNum>
                          <TdNum>
                            {r.inputTokens.toLocaleString("en-US")} / {r.outputTokens.toLocaleString("en-US")}
                          </TdNum>
                          <TdNum className="font-medium">{formatUsd(r.recordedUsd)}</TdNum>
                          <TdNum className="font-semibold">{formatUsd(r.projectedMonthlyUsd)}</TdNum>
                        </Tr>
                      ))}
                    </Tbody>
                  </Table>
                </div>
                <RowList className="sm:hidden" aria-label="LLM cost breakdown by function and task">
                  {byTaskRows.map((r) => (
                    <RowItem
                      key={r.task.taskKey}
                      title={r.task.title}
                      description={`${r.task.functionName} · ${PROVIDER_BY_ID[r.eff.provider]?.shortName} ${r.activeModelName}`}
                      trailing={<span className="font-semibold">{formatUsd(r.projectedMonthlyUsd)}/mo</span>}
                      fields={[
                        { label: `Recorded (${days}d)`, value: formatUsd(r.recordedUsd), numeric: true },
                        { label: "Calls", value: r.calls.toLocaleString("en-US"), numeric: true },
                      ]}
                    />
                  ))}
                </RowList>
              </Section>

              {/* Recent Live Call Log */}
              {(costData?.recent_events ?? []).length > 0 ? (
                <Section
                  title="Recent LLM calls"
                  description="The 40 most recent LLM invocations across the school, newest first."
                >
                  <div className="hidden sm:block">
                    <Table caption="Most recent LLM calls">
                      <Thead>
                        <tr>
                          <Th>When (Hanoi)</Th>
                          <Th>Task</Th>
                          <Th>Model & mode</Th>
                          <Th numeric>Tokens</Th>
                          <Th numeric>Latency</Th>
                          <Th numeric>Cost</Th>
                          <Th>State</Th>
                        </tr>
                      </Thead>
                      <Tbody>
                        {(costData?.recent_events ?? []).map((ev) => (
                          <Tr key={ev.id}>
                            <Td className="whitespace-nowrap tabular-nums text-hec-ink-soft">
                              {dateTimeText(ev.created_at, { seconds: true })}
                            </Td>
                            <Td className="font-mono text-hec-caption">{ev.task_key}</Td>
                            <Td>
                              <span className="font-medium">{ev.model_id}</span>
                              {ev.mode ? (
                                <span className="ml-2 text-hec-caption text-hec-ink-soft">({ev.mode})</span>
                              ) : null}
                            </Td>
                            <TdNum>
                              {ev.input_tokens.toLocaleString("en-US")} in / {ev.output_tokens.toLocaleString("en-US")} out
                            </TdNum>
                            <TdNum>{ev.latency_ms != null ? `${ev.latency_ms} ms` : "—"}</TdNum>
                            <TdNum>{formatUsd(ev.cost_usd)}</TdNum>
                            <Td>
                              {ev.status === "error" ? (
                                <div className="space-y-1">
                                  <StatusBadge tone="danger">Failed</StatusBadge>
                                  {ev.error_code ? (
                                    <p className="max-w-xs break-words text-hec-caption text-hec-danger">
                                      {ev.error_code}
                                    </p>
                                  ) : null}
                                </div>
                              ) : ev.is_fallback ? (
                                <StatusBadge tone="warn">Fallback</StatusBadge>
                              ) : (
                                <StatusBadge tone="success">OK</StatusBadge>
                              )}
                            </Td>
                          </Tr>
                        ))}
                      </Tbody>
                    </Table>
                  </div>
                  <RowList className="sm:hidden" aria-label="Most recent LLM calls">
                    {(costData?.recent_events ?? []).slice(0, 15).map((ev) => (
                      <RowItem
                        key={ev.id}
                        title={ev.task_key}
                        description={`${ev.model_id} · ${dateTimeText(ev.created_at)}`}
                        trailing={formatUsd(ev.cost_usd)}
                        fields={[
                          {
                            label: "Tokens",
                            value: `${ev.input_tokens} in / ${ev.output_tokens} out`,
                            numeric: true,
                          },
                          {
                            label: "State",
                            value:
                              ev.status === "error" ? (
                                <StatusBadge tone="danger">Failed</StatusBadge>
                              ) : ev.is_fallback ? (
                                <StatusBadge tone="warn">Fallback</StatusBadge>
                              ) : (
                                <StatusBadge tone="success">OK</StatusBadge>
                              ),
                          },
                          ...(ev.status === "error" && ev.error_code
                            ? [{ label: "Error", value: <span className="break-words text-hec-danger">{ev.error_code}</span> }]
                            : []),
                        ]}
                      />
                    ))}
                  </RowList>
                </Section>
              ) : null}
            </>
          )}
        </UnderlineTabsContent>

        {/* ── TAB 3: AVAILABLE MODELS CATALOG ───────────────────────────── */}
        <UnderlineTabsContent value="catalog" className="space-y-6">
          <FilterBar
            query={catalogQuery}
            onQueryChange={setCatalogQuery}
            searchLabel="Search available models"
            placeholder="Opus, Sonnet, Astra, GPT-5, Gemini 3.8…"
            resultCount={filteredCatalog.length}
            formatResultCount={(n) => (n === 1 ? "1 model" : `${n.toLocaleString("en-US")} models`)}
            onReset={
              catalogQuery !== "" || catalogProvider !== "all"
                ? () => {
                    setCatalogQuery("");
                    setCatalogProvider("all");
                  }
                : undefined
            }
          >
            <div className="min-w-0 space-y-2 sm:w-56">
              <Label htmlFor="cat-prov-select" className="block text-hec-small font-medium text-hec-ink">
                Company
              </Label>
              <Select value={catalogProvider} onValueChange={setCatalogProvider}>
                <SelectTrigger id="cat-prov-select" className="min-h-hec-target">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All companies</SelectItem>
                  {LLM_PROVIDERS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </FilterBar>

          {filteredCatalog.length === 0 ? (
            <EmptyState
              kind="filtered"
              title="No model matches"
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setCatalogQuery("");
                    setCatalogProvider("all");
                  }}
                >
                  Reset filters
                </Button>
              }
            />
          ) : (
            <>
              <div className="hidden sm:block">
                <Table caption="Available LLM models by company">
                  <Thead>
                    <tr>
                      <Th>Company</Th>
                      <Th>Model & ID</Th>
                      <Th>Capabilities & source</Th>
                      <Th numeric>Context</Th>
                      <Th numeric>Pricing</Th>
                      <Th numeric>Used by</Th>
                      <Th>
                        <span className="sr-only">Test</span>
                      </Th>
                    </tr>
                  </Thead>
                  <Tbody>
                    {filteredCatalog.map((m) => {
                      const usedCount = activeUsageCountByModel.get(m.id.toLowerCase()) ?? 0;
                      const tKey = `cat:${m.id}`;
                      const ping = testResults[tKey];
                      const staleTaskCount = useMemo(() => {
    if (!hasLiveSyncedRows) return 0;
    return (configsQueryRes.data?.rows ?? []).filter(
      (r) => !models.some((m) => m.provider === r.provider && m.model_id === r.model_id),
    ).length;
  }, [hasLiveSyncedRows, configsQueryRes.data?.rows, models]);
  const recentErrors = useMemo(
    () => (costData?.recent_events ?? []).filter((ev) => ev.status === "error"),
    [costData?.recent_events],
  );

  return (
                        <Tr key={m.id}>
                          <Td className="font-medium">
                            {PROVIDER_BY_ID[m.provider]?.shortName ?? m.provider}
                          </Td>
                          <Td>
                            <p className={cn(NAME, "font-medium text-hec-ink")}>{m.display_name}</p>
                            <p className="font-mono text-hec-caption text-hec-ink-soft">{m.model_id}</p>
                            {m.notes ? (
                              <p className="mt-1 text-hec-caption text-hec-ink-soft">{m.notes}</p>
                            ) : null}
                          </Td>
                          <Td>
                            <div className="flex flex-wrap gap-1">
                              <StatusBadge
                                tone={
                                  m.source === "live_api"
                                    ? "success"
                                    : m.source === "custom"
                                      ? "brass"
                                      : "neutral"
                                }
                              >
                                {m.source === "live_api"
                                  ? "Live synced"
                                  : m.source === "custom"
                                    ? "Custom"
                                    : "Built-in"}
                              </StatusBadge>
                              {m.capabilities.map((c) => (
                                <span
                                  key={c}
                                  className="rounded-full border border-hec-line bg-hec-sunken px-2 py-0.5 text-hec-caption text-hec-ink-soft"
                                >
                                  {CAPABILITY_LABELS[c] ?? c}
                                </span>
                              ))}
                            </div>
                            {m.last_synced_at ? (
                              <p className="mt-1 text-hec-caption text-hec-ink-faint">
                                Synced {dateText(m.last_synced_at)}
                              </p>
                            ) : null}
                          </Td>
                          <TdNum>
                            {m.context_window ? `${Math.round(m.context_window / 1000).toLocaleString("en-US")}k` : "—"}
                          </TdNum>
                          <TdNum>{formatModelPriceShort(m)}</TdNum>
                          <TdNum>
                            {usedCount > 0 ? (
                              <span className="font-semibold text-hec-ink">
                                {usedCount} {usedCount === 1 ? "task" : "tasks"}
                              </span>
                            ) : (
                              <span className="text-hec-ink-faint">0</span>
                            )}
                          </TdNum>
                          <Td>
                            <RowActions>
                              {ping ? (
                                <StatusBadge tone={ping.ok ? "success" : "danger"}>{ping.text}</StatusBadge>
                              ) : null}
                              {m.modality === "chat" ? (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="min-h-hec-target"
                                  disabled={testingKey === tKey}
                                  onClick={() => handleTestModel(tKey, m.provider, m.model_id, "fast")}
                                >
                                  {testingKey === tKey ? (
                                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Activity aria-hidden="true" className="h-4 w-4" />
                                  )}
                                  {testingKey === tKey ? "Testing…" : "Test"}
                                </Button>
                              ) : null}
                            </RowActions>
                          </Td>
                        </Tr>
                      );
                    })}
                  </Tbody>
                </Table>
              </div>

              <RowList className="sm:hidden" aria-label="Available LLM models by company">
                {filteredCatalog.map((m) => {
                  const usedCount = activeUsageCountByModel.get(m.id.toLowerCase()) ?? 0;
                  const tKey = `cat:${m.id}`;
                  const staleTaskCount = useMemo(() => {
    if (!hasLiveSyncedRows) return 0;
    return (configsQueryRes.data?.rows ?? []).filter(
      (r) => !models.some((m) => m.provider === r.provider && m.model_id === r.model_id),
    ).length;
  }, [hasLiveSyncedRows, configsQueryRes.data?.rows, models]);
  const recentErrors = useMemo(
    () => (costData?.recent_events ?? []).filter((ev) => ev.status === "error"),
    [costData?.recent_events],
  );

  return (
                    <RowItem
                      key={m.id}
                      title={m.display_name}
                      description={`${PROVIDER_BY_ID[m.provider]?.shortName} · ${m.model_id}`}
                      trailing={formatModelPriceShort(m)}
                      fields={[
                        {
                          label: "Source",
                          value: m.source === "live_api" ? "Live synced" : m.source === "custom" ? "Custom" : "Built-in",
                        },
                        { label: "Active tasks", value: String(usedCount), numeric: true },
                      ]}
                      actions={
                        m.modality === "chat" ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="min-h-hec-target"
                            disabled={testingKey === tKey}
                            onClick={() => handleTestModel(tKey, m.provider, m.model_id, "fast")}
                          >
                            {testingKey === tKey ? "Testing…" : "Test model"}
                          </Button>
                        ) : undefined
                      }
                    />
                  );
                })}
              </RowList>
            </>
          )}

          {(lifecycleQueryRes.data?.recent ?? []).length > 0 ? (
            <Section
              title="Automatic model replacements"
              description="Recent deprecations removed and routes auto-updated by the 6-hour model guardian worker (lowest cost meeting required capability)."
            >
              <div className="hidden sm:block">
                <Table caption="Automatic LLM model replacements">
                  <Thead>
                    <tr>
                      <Th>When (Hanoi)</Th>
                      <Th>Action</Th>
                      <Th>Task</Th>
                      <Th>Change</Th>
                      <Th>Reason</Th>
                    </tr>
                  </Thead>
                  <Tbody>
                    {(lifecycleQueryRes.data?.recent ?? []).map((r) => (
                      <Tr key={r.id}>
                        <Td className="whitespace-nowrap tabular-nums text-hec-ink-soft">
                          {dateTimeText(r.ran_at)}
                        </Td>
                        <Td>
                          <StatusBadge tone={r.action === "removed_model" ? "neutral" : r.action === "probe_failed" ? "warn" : "success"}>
                            {r.action.replace(/_/g, " ")}
                          </StatusBadge>
                        </Td>
                        <Td className="font-mono text-hec-caption">{r.task_key ?? "catalog"}</Td>
                        <Td className="font-mono text-hec-caption">
                          {r.new_model_id ? `${r.old_model_id} → ${r.new_model_id}` : r.old_model_id}
                        </Td>
                        <Td className="max-w-xs break-words text-hec-caption text-hec-ink-soft">
                          {r.reason}
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </div>
              <RowList className="sm:hidden" aria-label="Automatic LLM model replacements">
                {(lifecycleQueryRes.data?.recent ?? []).slice(0, 15).map((r) => (
                  <RowItem
                    key={r.id}
                    title={r.new_model_id ? `${r.old_model_id} → ${r.new_model_id}` : r.old_model_id}
                    description={`${r.task_key ?? "catalog"} · ${dateTimeText(r.ran_at)}`}
                    fields={[
                      { label: "Action", value: r.action.replace(/_/g, " ") },
                      { label: "Reason", value: r.reason },
                    ]}
                  />
                ))}
              </RowList>
            </Section>
          ) : null}
        </UnderlineTabsContent>
      </UnderlineTabs>

      {/* Register / Update Model Dialog (Project Aurelia Dialog conventions) */}
      <Dialog open={addModelOpen} onOpenChange={setAddModelOpen}>
        <DialogContent className="max-h-[85dvh] max-w-lg overflow-y-auto rounded-hec-lg border border-hec-line bg-hec-raised p-6 text-hec-ink shadow-hec-3">
          <DialogHeader>
            <DialogTitle className="font-display text-hec-h2 font-medium text-hec-ink">
              Register or update a model
            </DialogTitle>
            <DialogDescription className="text-hec-small text-hec-ink-soft">
              Add a brand-new or preview model ID from any provider (or update per-million token pricing) so any function can switch to it immediately.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="new-llm-prov" className="block text-hec-small font-medium text-hec-ink">
                  Company / API
                </Label>
                <Select value={newProvider} onValueChange={(v) => setNewProvider(v as LlmProvider)}>
                  <SelectTrigger id="new-llm-prov" className="min-h-hec-target bg-hec-raised">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LLM_PROVIDERS.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="new-llm-modality" className="block text-hec-small font-medium text-hec-ink">
                  Modality
                </Label>
                <Select value={newModality} onValueChange={(v) => setNewModality(v as LlmModality)}>
                  <SelectTrigger id="new-llm-modality" className="min-h-hec-target bg-hec-raised">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="chat">Chat / JSON / Multimodal</SelectItem>
                    <SelectItem value="stt">Speech-to-text</SelectItem>
                    <SelectItem value="image">Image generation</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-llm-id" className="block text-hec-small font-medium text-hec-ink">
                Exact API model ID
              </Label>
              <input
                id="new-llm-id"
                type="text"
                value={newModelId}
                onChange={(e) => setNewModelId(e.target.value)}
                placeholder="astra, claude-opus-5-5, gemini-4-argon…"
                className={cn(
                  "min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 font-mono text-hec-body text-hec-ink placeholder:text-hec-ink-faint",
                  FOCUS,
                )}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-llm-name" className="block text-hec-small font-medium text-hec-ink">
                Display name
              </Label>
              <input
                id="new-llm-name"
                type="text"
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="OpenAI Astra"
                className={cn(
                  "min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-body text-hec-ink placeholder:text-hec-ink-faint",
                  FOCUS,
                )}
              />
            </div>

            {newModality === "chat" ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="new-llm-in" className="block text-hec-small font-medium text-hec-ink">
                    Input ($ / 1M)
                  </Label>
                  <input
                    id="new-llm-in"
                    type="number"
                    step="0.01"
                    min="0"
                    value={newInputPrice}
                    onChange={(e) => setNewInputPrice(e.target.value)}
                    className={cn(
                      "min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 tabular-nums text-hec-body text-hec-ink",
                      FOCUS,
                    )}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-llm-out" className="block text-hec-small font-medium text-hec-ink">
                    Output ($ / 1M)
                  </Label>
                  <input
                    id="new-llm-out"
                    type="number"
                    step="0.01"
                    min="0"
                    value={newOutputPrice}
                    onChange={(e) => setNewOutputPrice(e.target.value)}
                    className={cn(
                      "min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 tabular-nums text-hec-body text-hec-ink",
                      FOCUS,
                    )}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-llm-ctx" className="block text-hec-small font-medium text-hec-ink">
                    Context tokens
                  </Label>
                  <input
                    id="new-llm-ctx"
                    type="number"
                    step="1000"
                    min="1024"
                    value={newContextWindow}
                    onChange={(e) => setNewContextWindow(e.target.value)}
                    className={cn(
                      "min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 tabular-nums text-hec-body text-hec-ink",
                      FOCUS,
                    )}
                  />
                </div>
              </div>
            ) : null}

            {newModality === "chat" ? (
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex min-h-hec-target items-center gap-2 text-hec-small text-hec-ink">
                  <input
                    type="checkbox"
                    checked={newHasVision}
                    onChange={(e) => setNewHasVision(e.target.checked)}
                    className={cn("h-5 w-5 rounded-hec-sm border-hec-line-strong", FOCUS)}
                  />
                  <span>Supports vision (images / scans)</span>
                </label>
                <label className="inline-flex min-h-hec-target items-center gap-2 text-hec-small text-hec-ink">
                  <input
                    type="checkbox"
                    checked={newHasThinking}
                    onChange={(e) => setNewHasThinking(e.target.checked)}
                    className={cn("h-5 w-5 rounded-hec-sm border-hec-line-strong", FOCUS)}
                  />
                  <span>Supports reasoning / thinking effort</span>
                </label>
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="new-llm-notes" className="block text-hec-small font-medium text-hec-ink">
                Notes (optional)
              </Label>
              <input
                id="new-llm-notes"
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Strengths or intended tasks"
                className={cn(
                  "min-h-hec-target w-full rounded-hec-md border border-hec-line-strong bg-hec-raised px-3 text-hec-body text-hec-ink placeholder:text-hec-ink-faint",
                  FOCUS,
                )}
              />
            </div>
          </div>

          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              className="min-h-hec-target"
              onClick={() => setAddModelOpen(false)}
              disabled={savingModel}
            >
              Close without saving
            </Button>
            <Button
              className="min-h-hec-target"
              onClick={handleSaveCustomModel}
              disabled={savingModel}
            >
              {savingModel ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : null}
              {savingModel ? "Saving model…" : "Save model to catalog"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Destructive Confirm Dialog (Aurelia s.14: verb + object labels) */}
      <ConfirmDestructiveDialog
        open={askResetAll}
        onOpenChange={setAskResetAll}
        title="Reset all custom LLM routing overrides?"
        description={`This removes ${portfolioStats.overriddenCount} custom routing override${portfolioStats.overriddenCount === 1 ? "" : "s"} so every edge function returns to its codebase default model and mode. Recorded cost history is kept.`}
        keepLabel="Keep current routing"
        actionLabel="Reset all overrides"
        busyLabel="Resetting overrides…"
        tone="danger"
        onConfirm={handleResetAll}
      />
    </Page>
  );
}
