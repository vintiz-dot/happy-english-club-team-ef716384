/**
 * Admin > Announcements > Message parents (Zalo Bot):
 * Lets the admin write custom messages to parents and send them through the school's free Zalo Bot,
 * with comprehensive composable audience filtering:
 *   - One-click smart presets (All parents, Unpaid tuition, Paid tuition, Partial payment, Need parent help, etc.)
 *   - Base scope: All parents, Specific classes, Specific families, or Specific students (with search & Select all)
 *   - Tuition status + billing month selector (Paid, Unpaid/Owed, Unpaid only, Partial, Credit, No bill)
 *   - Class schedule (Today, Tomorrow, This week)
 *   - Pre-class homework & parent help status
 *   - Parent report-link engagement (Opened 7d, Opened ever, Never opened)
 *   - Family type (Sibling families vs Single-child) + Include inactive toggle
 *   - Live matched parent list with per-chat exclude checkboxes + unconnected students drawer
 *
 * Safety:
 *   - Shows exact matched parent chat count + monthly free Zalo quota before sending.
 *   - Offers "Send test to my Zalo" so the admin can preview on their own phone first.
 *   - Requires explicit confirmation before messaging parents; deduplicates siblings (1 message per parent chat).
 */
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, Filter, MessageSquare, RotateCcw, Send, TestTube2, UserX, Users } from "lucide-react";
import {
  FOCUS,
  NAME,
  RowItem,
  RowList,
  StatusBadge,
  Surface,
  Table,
  Tbody,
  Td,
  TdNum,
  TextLink,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  BROADCAST_PRESETS,
  countActiveBroadcastFilters,
  createDefaultBroadcastFilter,
  currentHanoiMonth,
  recentBillingMonths,
  tuitionStatusBadge,
  type BroadcastBaseScope,
  type BroadcastFilterState,
  type EngagementFilter,
  type FamilySizeFilter,
  type HomeworkFilter,
  type ScheduleFilter,
  type TuitionFilter,
} from "@/lib/zaloBroadcastFilter";
import { buildCustomBroadcastPreview } from "@/lib/zaloParentMessages";
import { toast } from "sonner";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

async function invokeZaloBot(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("zalo-bot", { body });
  if (error) {
    let msg = error.message;
    try {
      const parsed = await (error as { context?: { json?: () => Promise<{ error?: string }> } }).context?.json?.();
      if (parsed?.error) msg = parsed.error;
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(String(data.error));
  return data;
}

interface MatchedRecipient {
  id: string;
  name: string;
  family_names: string[];
  excluded: boolean;
  students: Array<{
    id: string;
    name: string;
    classes: string[];
    tuition_status: string | null;
    homework_status: string;
    needs_parent_help: boolean;
  }>;
}

interface UnconnectedStudent {
  id: string;
  full_name: string;
  classes: string[];
  tuition_status: string | null;
}

interface BroadcastPreviewResponse {
  ok: boolean;
  active_bots: number;
  student_count: number;
  recipient_chats: number;
  total_matched_chats: number;
  excluded_chats: number;
  filter_summary: string;
  recipients: MatchedRecipient[];
  unconnected_count: number;
  unconnected_students: UnconnectedStudent[];
  used_this_month: number;
  monthly_quota: number;
}

interface BroadcastHistoryRow {
  id: string;
  title: string | null;
  message_text: string;
  target_scope: string;
  filter_summary: string | null;
  recipient_chats: number;
  sent_count: number;
  failed_count: number;
  is_test: boolean;
  status: string;
  created_at: string;
}

interface FamilyRow {
  id: string;
  name: string;
  students: Array<{ id: string; full_name: string; is_active: boolean }>;
}

export function ZaloBroadcastPanel({
  classes,
  students,
}: {
  classes: Array<{ id: string; name: string }>;
  students: Array<{ id: string; full_name: string }>;
}) {
  const qc = useQueryClient();
  const defaultMonth = useMemo(() => currentHanoiMonth(), []);
  const monthOptions = useMemo(() => recentBillingMonths(6), []);

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [filters, setFilters] = useState<BroadcastFilterState>(() => createDefaultBroadcastFilter(defaultMonth));
  const [pickerSearch, setPickerSearch] = useState("");
  const [recipientSearch, setRecipientSearch] = useState("");
  const [showUnconnected, setShowUnconnected] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const previewText = useMemo(() => buildCustomBroadcastPreview(title, message), [title, message]);
  const activeFilterCount = useMemo(() => countActiveBroadcastFilters(filters), [filters]);

  const { data: families = [] } = useQuery({
    queryKey: ["zalo-broadcast-families"],
    queryFn: async () => {
      const { data, error } = await db
        .from("families")
        .select("id, name, students(id, full_name, is_active)")
        .eq("is_active", true)
        .order("name");
      if (error) return [] as FamilyRow[];
      return (data ?? []) as FamilyRow[];
    },
    staleTime: 60_000,
    retry: false,
  });

  const preview = useQuery({
    queryKey: ["zalo-broadcast-preview", filters],
    queryFn: () =>
      invokeZaloBot({
        action: "broadcast_preview",
        filters,
      }) as Promise<BroadcastPreviewResponse>,
    staleTime: 10_000,
    retry: false,
  });

  const history = useQuery({
    queryKey: ["zalo-broadcast-history"],
    queryFn: async () => {
      const { data, error } = await db
        .from("zalo_custom_broadcasts")
        .select("id, title, message_text, target_scope, filter_summary, recipient_chats, sent_count, failed_count, is_test, status, created_at")
        .order("created_at", { ascending: false })
        .limit(15);
      if (error) return [] as BroadcastHistoryRow[];
      return (data ?? []) as BroadcastHistoryRow[];
    },
    staleTime: 20_000,
    retry: false,
  });

  const updateFilters = (patch: Partial<BroadcastFilterState>) => {
    setFilters((cur) => ({ ...cur, ...patch }));
  };

  const setScope = (nextScope: BroadcastBaseScope) => {
    setPickerSearch("");
    setFilters((cur) => ({
      ...cur,
      scope: nextScope,
      class_ids: nextScope === "classes" ? cur.class_ids : [],
      family_ids: nextScope === "families" ? cur.family_ids : [],
      student_ids: nextScope === "students" ? cur.student_ids : [],
      exclude_chat_ids: [],
    }));
  };

  const resetFilters = () => {
    setPickerSearch("");
    setRecipientSearch("");
    setFilters(createDefaultBroadcastFilter(defaultMonth));
  };

  const toggleExcludeChat = (chatId: string, include: boolean) => {
    setFilters((cur) => ({
      ...cur,
      exclude_chat_ids: include
        ? cur.exclude_chat_ids.filter((x) => x !== chatId)
        : cur.exclude_chat_ids.includes(chatId)
          ? cur.exclude_chat_ids
          : [...cur.exclude_chat_ids, chatId],
    }));
  };

  const filteredClasses = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return q ? classes.filter((c) => c.name.toLowerCase().includes(q)) : classes;
  }, [classes, pickerSearch]);

  const filteredFamilies = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return families;
    return families.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.students ?? []).some((s) => s.full_name.toLowerCase().includes(q)),
    );
  }, [families, pickerSearch]);

  const filteredStudents = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return q ? students.filter((s) => s.full_name.toLowerCase().includes(q)) : students;
  }, [students, pickerSearch]);

  const visibleRecipients = useMemo(() => {
    const list = preview.data?.recipients ?? [];
    const q = recipientSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.family_names.some((fn) => fn.toLowerCase().includes(q)) ||
        r.students.some(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.classes.some((cn) => cn.toLowerCase().includes(q)),
        ),
    );
  }, [preview.data?.recipients, recipientSearch]);

  const sendTest = async () => {
    if (!previewText) {
      toast.error("Please write a message first.");
      return;
    }
    setSendingTest(true);
    try {
      await invokeZaloBot({ action: "broadcast_send", title, message, test_only: true });
      toast.success("Test message sent to your own Zalo chat.");
      void qc.invalidateQueries({ queryKey: ["zalo-broadcast-history"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSendingTest(false);
    }
  };

  const sendToParents = async () => {
    const res = await invokeZaloBot({
      action: "broadcast_send",
      title,
      message,
      filters,
      test_only: false,
    });
    toast.success(`Sent to ${res.sent} of ${res.recipients} parent Zalo chat(s).`);
    setTitle("");
    setMessage("");
    void qc.invalidateQueries({ queryKey: ["zalo-broadcast-history"] });
    void qc.invalidateQueries({ queryKey: ["zalo-broadcast-preview"] });
  };

  const recipientCount = preview.data?.recipient_chats ?? 0;
  const matchedStudentCount = preview.data?.student_count ?? 0;
  const unconnectedCount = preview.data?.unconnected_count ?? 0;
  const activeBots = preview.data?.active_bots ?? 0;
  const quotaLeft = Math.max(0, (preview.data?.monthly_quota ?? 0) - (preview.data?.used_this_month ?? 0));

  return (
    <div className="space-y-6" data-zalo-broadcast-panel>
      {/* Comprehensive Audience Filter Card */}
      <Surface tone="plain" className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="flex items-center gap-2 font-display text-hec-h2 font-medium text-hec-ink">
              <Filter className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden />
              Choose who receives this Zalo message
            </h2>
            <p className="text-hec-small text-hec-ink-soft">
              Combine any filters below — classes, families, tuition paid/unpaid, class schedule, homework, or report activity. Siblings sharing a parent Zalo chat receive one message.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeFilterCount > 0 ? (
              <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                Clear filters ({activeFilterCount})
              </Button>
            ) : null}
            {preview.data ? (
              <StatusBadge tone={activeBots === 0 ? "warn" : recipientCount > 0 ? "success" : "neutral"}>
                {activeBots === 0
                  ? "Bot not connected"
                  : `${recipientCount} parent chat${recipientCount === 1 ? "" : "s"} · ${matchedStudentCount} student${matchedStudentCount === 1 ? "" : "s"}`}
              </StatusBadge>
            ) : null}
          </div>
        </div>

        {preview.data && activeBots === 0 ? (
          <p className="rounded-hec-md border border-hec-warn/40 bg-hec-warn-tint px-3.5 py-2.5 text-hec-small text-hec-ink">
            Connect your free Zalo Bot first in <TextLink to="/admin?tab=fix-it">Admin &gt; Fix it &gt; Zalo Bot</TextLink>.
          </p>
        ) : null}

        {/* One-click smart presets */}
        <div className="space-y-2">
          <p className="text-hec-caption font-medium text-hec-ink-soft">Quick filters</p>
          <div className="flex flex-wrap gap-2">
            {BROADCAST_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={cn(
                  "inline-flex min-h-9 items-center rounded-full border border-hec-line-strong bg-hec-raised px-3.5 py-1.5 text-hec-caption font-medium text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken",
                  FOCUS,
                )}
                onClick={() => {
                  setPickerSearch("");
                  setFilters(preset.apply(filters.tuition_month));
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Base Audience Scope + Multi-select Picker */}
        <div className="space-y-3 rounded-hec-lg border border-hec-line bg-hec-sunken p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Label className="text-hec-small font-medium text-hec-ink">People group</Label>
            <div
              className="inline-flex flex-wrap gap-1 rounded-hec-md border border-hec-line bg-hec-surface p-1"
              role="group"
              aria-label="Audience base scope"
            >
              {(
                [
                  ["all", "All parents"],
                  ["classes", "Specific classes"],
                  ["families", "Specific families"],
                  ["students", "Specific students"],
                ] as Array<[BroadcastBaseScope, string]>
              ).map(([key, label]) => {
                const selected = filters.scope === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={selected}
                    className={cn(
                      "inline-flex min-h-9 items-center justify-center rounded-hec-sm border px-3 text-hec-caption transition-colors duration-hec-1 ease-hec",
                      FOCUS,
                      selected
                        ? "border-hec-action bg-hec-action font-semibold text-hec-on-action shadow-hec-1"
                        : "border-transparent bg-transparent font-medium text-hec-ink-soft hover:bg-hec-sunken hover:text-hec-ink",
                    )}
                    onClick={() => setScope(key)}
                  >
                    {label}
                    {key === "classes" && filters.class_ids.length > 0 ? ` (${filters.class_ids.length})` : ""}
                    {key === "families" && filters.family_ids.length > 0 ? ` (${filters.family_ids.length})` : ""}
                    {key === "students" && filters.student_ids.length > 0 ? ` (${filters.student_ids.length})` : ""}
                  </button>
                );
              })}
            </div>
          </div>

          {filters.scope === "classes" ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search class name..."
                  className="max-w-xs"
                  aria-label="Search classes for Zalo broadcast"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => updateFilters({ class_ids: classes.map((c) => c.id), exclude_chat_ids: [] })}
                >
                  Select all ({classes.length})
                </Button>
                {filters.class_ids.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => updateFilters({ class_ids: [], exclude_chat_ids: [] })}
                  >
                    Clear
                  </Button>
                ) : null}
              </div>
              <div className="grid max-h-48 gap-1 overflow-y-auto rounded-hec-md border border-hec-line bg-hec-surface p-2 sm:grid-cols-2 lg:grid-cols-3">
                {filteredClasses.map((cls) => (
                  <label key={cls.id} className="flex min-h-hec-target cursor-pointer items-center gap-2.5 rounded-hec-sm px-2.5 py-1.5 text-hec-small hover:bg-hec-sunken">
                    <Checkbox
                      checked={filters.class_ids.includes(cls.id)}
                      onCheckedChange={(checked) =>
                        updateFilters({
                          class_ids: checked
                            ? [...filters.class_ids, cls.id]
                            : filters.class_ids.filter((x) => x !== cls.id),
                          exclude_chat_ids: [],
                        })
                      }
                    />
                    <span className={NAME}>{cls.name}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}

          {filters.scope === "families" ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search family or child name..."
                  className="max-w-xs"
                  aria-label="Search families for Zalo broadcast"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => updateFilters({ family_ids: families.map((f) => f.id), exclude_chat_ids: [] })}
                >
                  Select all ({families.length})
                </Button>
                {filters.family_ids.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => updateFilters({ family_ids: [], exclude_chat_ids: [] })}
                  >
                    Clear
                  </Button>
                ) : null}
              </div>
              <div className="grid max-h-52 gap-1 overflow-y-auto rounded-hec-md border border-hec-line bg-hec-surface p-2 sm:grid-cols-2">
                {filteredFamilies.length === 0 ? (
                  <p className="col-span-full py-3 text-center text-hec-caption text-hec-ink-soft">No matching families found.</p>
                ) : (
                  filteredFamilies.map((fam) => {
                    const kids = (fam.students ?? []).filter((s) => s.is_active).map((s) => s.full_name);
                    return (
                      <label key={fam.id} className="flex min-h-hec-target cursor-pointer items-start gap-2.5 rounded-hec-sm px-2.5 py-2 text-hec-small hover:bg-hec-sunken">
                        <Checkbox
                          className="mt-1"
                          checked={filters.family_ids.includes(fam.id)}
                          onCheckedChange={(checked) =>
                            updateFilters({
                              family_ids: checked
                                ? [...filters.family_ids, fam.id]
                                : filters.family_ids.filter((x) => x !== fam.id),
                              exclude_chat_ids: [],
                            })
                          }
                        />
                        <span className="min-w-0 flex-1">
                          <span className={cn(NAME, "block font-medium text-hec-ink")}>{fam.name}</span>
                          {kids.length > 0 ? (
                            <span className={cn(NAME, "block text-hec-caption text-hec-ink-soft")}>{kids.join(", ")}</span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          ) : null}

          {filters.scope === "students" ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search student name..."
                  className="max-w-xs"
                  aria-label="Filter students for Zalo broadcast"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => updateFilters({ student_ids: filteredStudents.map((s) => s.id), exclude_chat_ids: [] })}
                >
                  Select shown ({filteredStudents.length})
                </Button>
                {filters.student_ids.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => updateFilters({ student_ids: [], exclude_chat_ids: [] })}
                  >
                    Clear
                  </Button>
                ) : null}
              </div>
              <div className="grid max-h-52 gap-1 overflow-y-auto rounded-hec-md border border-hec-line bg-hec-surface p-2 sm:grid-cols-2 lg:grid-cols-3">
                {filteredStudents.map((st) => (
                  <label key={st.id} className="flex min-h-hec-target cursor-pointer items-center gap-2.5 rounded-hec-sm px-2.5 py-1.5 text-hec-small hover:bg-hec-sunken">
                    <Checkbox
                      checked={filters.student_ids.includes(st.id)}
                      onCheckedChange={(checked) =>
                        updateFilters({
                          student_ids: checked
                            ? [...filters.student_ids, st.id]
                            : filters.student_ids.filter((x) => x !== st.id),
                          exclude_chat_ids: [],
                        })
                      }
                    />
                    <span className={NAME}>{st.full_name}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Multi-criteria Filter Grid */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="zalo-f-tuition" className="text-hec-caption font-medium text-hec-ink-soft">
              Tuition status
            </Label>
            <Select
              value={filters.tuition_status}
              onValueChange={(v) => updateFilters({ tuition_status: v as TuitionFilter, exclude_chat_ids: [] })}
            >
              <SelectTrigger id="zalo-f-tuition"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any tuition status</SelectItem>
                <SelectItem value="unpaid_any">Unpaid or partial (balance owed)</SelectItem>
                <SelectItem value="unpaid_only">Unpaid only (nothing paid yet)</SelectItem>
                <SelectItem value="partial">Partially paid only</SelectItem>
                <SelectItem value="paid">Paid (including credit-covered)</SelectItem>
                <SelectItem value="credit">Has credit balance</SelectItem>
                <SelectItem value="no_invoice">No bill issued for month</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="zalo-f-month" className="text-hec-caption font-medium text-hec-ink-soft">
              Tuition billing month
            </Label>
            <Select
              value={filters.tuition_month}
              onValueChange={(v) => updateFilters({ tuition_month: v, exclude_chat_ids: [] })}
            >
              <SelectTrigger id="zalo-f-month"><SelectValue /></SelectTrigger>
              <SelectContent>
                {monthOptions.map((m) => (
                  <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="zalo-f-schedule" className="text-hec-caption font-medium text-hec-ink-soft">
              Class schedule
            </Label>
            <Select
              value={filters.schedule}
              onValueChange={(v) => updateFilters({ schedule: v as ScheduleFilter, exclude_chat_ids: [] })}
            >
              <SelectTrigger id="zalo-f-schedule"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any schedule</SelectItem>
                <SelectItem value="today">Has class today</SelectItem>
                <SelectItem value="tomorrow">Has class tomorrow</SelectItem>
                <SelectItem value="this_week">Has class in next 7 days</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="zalo-f-homework" className="text-hec-caption font-medium text-hec-ink-soft">
              Homework &amp; parent help
            </Label>
            <Select
              value={filters.homework}
              onValueChange={(v) => updateFilters({ homework: v as HomeworkFilter, exclude_chat_ids: [] })}
            >
              <SelectTrigger id="zalo-f-homework"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any homework status</SelectItem>
                <SelectItem value="needs_parent_help">Flagged: needs parent help</SelectItem>
                <SelectItem value="not_done">Homework marked not done</SelectItem>
                <SelectItem value="not_done_or_unknown">Not done or not checked yet</SelectItem>
                <SelectItem value="partial">Homework partially done</SelectItem>
                <SelectItem value="done">Homework done</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="zalo-f-engagement" className="text-hec-caption font-medium text-hec-ink-soft">
              Parent report link activity
            </Label>
            <Select
              value={filters.engagement}
              onValueChange={(v) => updateFilters({ engagement: v as EngagementFilter, exclude_chat_ids: [] })}
            >
              <SelectTrigger id="zalo-f-engagement"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any activity</SelectItem>
                <SelectItem value="opened_7d">Opened report link (last 7 days)</SelectItem>
                <SelectItem value="opened_ever">Has opened report link</SelectItem>
                <SelectItem value="never_opened">Never opened report link</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="zalo-f-famsize" className="text-hec-caption font-medium text-hec-ink-soft">
              Family size
            </Label>
            <Select
              value={filters.family_size}
              onValueChange={(v) => updateFilters({ family_size: v as FamilySizeFilter, exclude_chat_ids: [] })}
            >
              <SelectTrigger id="zalo-f-famsize"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="any">All families</SelectItem>
                <SelectItem value="multi_child">Sibling families (2+ children)</SelectItem>
                <SelectItem value="single_child">Single-child families</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hec-line pt-3">
          <label className="flex cursor-pointer items-center gap-2.5 text-hec-small">
            <Switch
              checked={filters.include_inactive}
              onCheckedChange={(v) => updateFilters({ include_inactive: v, exclude_chat_ids: [] })}
            />
            <span>Include inactive / paused students</span>
          </label>
          {preview.data?.filter_summary ? (
            <p className="text-hec-caption text-hec-ink-soft">
              Active filter: <span className="font-medium text-hec-ink">{preview.data.filter_summary}</span>
            </p>
          ) : null}
        </div>
      </Surface>

      {/* Message Composer + Live Preview & Matched Recipients */}
      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
        {/* Composer */}
        <Surface tone="plain" className="space-y-4">
          <div>
            <h2 className="font-display text-hec-h2 font-medium text-hec-ink">Write your custom Zalo message</h2>
            <p className="text-hec-small text-hec-ink-soft">
              Test it on your own Zalo phone first, then send to the filtered parents.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="zalo-bc-title">Subject / heading (optional)</Label>
            <Input
              id="zalo-bc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder="e.g. Thông báo học phí tháng 12 / December Tuition Reminder"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="zalo-bc-body">Message *</Label>
              <span className="text-hec-caption tabular-nums text-hec-ink-soft">
                {previewText.length} / 2,000 characters
              </span>
            </div>
            <Textarea
              id="zalo-bc-body"
              rows={7}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Write your custom message in Vietnamese and/or English..."
            />
          </div>

          <div className="space-y-3 rounded-hec-md border border-hec-line bg-hec-sunken p-3.5">
            <p className="text-hec-caption text-hec-ink-soft">
              {preview.isLoading
                ? "Calculating matching parents..."
                : preview.isError
                  ? "Connect Zalo Bot in Fix it to see matched parents."
                  : `Will reach ${recipientCount} parent Zalo chat(s) covering ${matchedStudentCount} matching student(s). Free quota left this month: ${quotaLeft.toLocaleString()}.`}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!previewText || sendingTest}
                onClick={() => void sendTest()}
              >
                <TestTube2 className="h-4 w-4" aria-hidden />
                {sendingTest ? "Sending test..." : "Send test to my Zalo"}
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={!previewText || recipientCount === 0 || activeBots === 0}
                onClick={() => setConfirmOpen(true)}
              >
                <Send className="h-4 w-4" aria-hidden />
                Send to {recipientCount} parent{recipientCount === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
        </Surface>

        {/* Live preview + Interactive matched recipients list */}
        <Surface tone="sunken" className="flex flex-col gap-4 border border-hec-line">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-hec-small font-semibold text-hec-ink">
              <MessageSquare className="h-4 w-4 text-hec-ink-soft" aria-hidden />
              Live Zalo message preview
            </div>
            <div className="min-h-[120px] whitespace-pre-wrap rounded-hec-md border border-hec-line bg-hec-surface p-3.5 text-hec-small leading-relaxed text-hec-ink">
              {previewText || "Start typing your message on the left to see exactly how it will appear in Zalo."}
            </div>
          </div>

          {/* Interactive matched parent chats */}
          <div className="space-y-2 border-t border-hec-line pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-hec-small font-medium text-hec-ink">
                <Users className="h-4 w-4 text-hec-ink-soft" aria-hidden />
                Matched parent chats ({recipientCount} of {preview.data?.total_matched_chats ?? 0})
              </p>
              {(preview.data?.excluded_chats ?? 0) > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => updateFilters({ exclude_chat_ids: [] })}
                >
                  Restore {preview.data?.excluded_chats} excluded
                </Button>
              ) : null}
            </div>

            {(preview.data?.total_matched_chats ?? 0) > 5 ? (
              <Input
                value={recipientSearch}
                onChange={(e) => setRecipientSearch(e.target.value)}
                placeholder="Filter matched parents, kids, or classes..."
                className="text-hec-small"
                aria-label="Filter matched parent chats"
              />
            ) : null}

            {preview.isLoading ? (
              <p className="py-3 text-hec-caption text-hec-ink-soft">Loading matched recipients...</p>
            ) : visibleRecipients.length === 0 ? (
              <p className="rounded-hec-md border border-hec-line bg-hec-surface px-3 py-3 text-hec-caption text-hec-ink-soft">
                No connected parent Zalo chats match your current filter selection.
              </p>
            ) : (
              <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {visibleRecipients.map((r) => (
                  <label
                    key={r.id}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-hec-md border border-hec-line bg-hec-surface px-3 py-2.5 text-hec-caption transition-opacity duration-hec-1 ease-hec ${
                      r.excluded ? "opacity-50" : ""
                    }`}
                  >
                    <Checkbox
                      className="mt-0.5"
                      checked={!r.excluded}
                      onCheckedChange={(checked) => toggleExcludeChat(r.id, checked === true)}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className={cn(NAME, "font-medium text-hec-ink")}>
                          {r.name}
                          {r.family_names.length > 0 ? (
                            <span className="font-normal text-hec-ink-soft"> ({r.family_names.join(", ")})</span>
                          ) : null}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {r.students.map((st) => {
                          const badge = tuitionStatusBadge(st.tuition_status);
                          return (
                            <span key={st.id} className="inline-flex flex-wrap items-center gap-1 rounded-hec-sm bg-hec-sunken px-2 py-0.5 text-hec-caption">
                              <span className="font-medium text-hec-ink">{st.name}</span>
                              {st.classes.length > 0 ? (
                                <span className="text-hec-ink-soft">· {st.classes.join(", ")}</span>
                              ) : null}
                              <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                              {st.needs_parent_help ? <StatusBadge tone="warn">Needs help</StatusBadge> : null}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            )}

            {/* Matching students who do NOT have Zalo Bot connected yet */}
            {unconnectedCount > 0 ? (
              <div className="rounded-hec-md border border-hec-line bg-hec-surface p-2.5">
                <button
                  type="button"
                  className={cn(
                    "flex min-h-9 w-full items-center justify-between gap-2 rounded-hec-sm px-1 text-left text-hec-caption font-medium text-hec-ink-soft hover:text-hec-ink",
                    FOCUS,
                  )}
                  onClick={() => setShowUnconnected((v) => !v)}
                >
                  <span className="flex items-center gap-1.5">
                    <UserX className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {unconnectedCount} matching student{unconnectedCount === 1 ? "" : "s"} not connected to Zalo Bot yet
                  </span>
                  {showUnconnected ? <ChevronUp className="h-3.5 w-3.5 shrink-0" /> : <ChevronDown className="h-3.5 w-3.5 shrink-0" />}
                </button>
                {showUnconnected ? (
                  <ul className="mt-2 max-h-36 space-y-1.5 overflow-y-auto border-t border-hec-line pt-2 text-hec-caption text-hec-ink-soft">
                    {(preview.data?.unconnected_students ?? []).map((u: UnconnectedStudent) => (
                      <li key={u.id} className="flex items-start justify-between gap-3">
                        <span className={cn(NAME, "font-medium text-hec-ink")}>{u.full_name}</span>
                        <span className="shrink-0">{u.classes.join(", ") || "No class"}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        </Surface>
      </div>

      {/* Recent broadcast history */}
      {history.data && history.data.length > 0 ? (
        <Surface tone="plain" className="space-y-4">
          <h3 className="font-display text-hec-h2 font-medium text-hec-ink">Recent Zalo broadcasts</h3>
          <div className="hidden sm:block">
            <Table caption="Recent Zalo broadcasts">
              <Thead sticky={false}>
                <tr>
                  <Th>When</Th>
                  <Th>Audience filter</Th>
                  <Th>Message</Th>
                  <Th numeric>Delivered</Th>
                  <Th className="text-right">Status</Th>
                </tr>
              </Thead>
              <Tbody>
                {history.data.map((row) => (
                  <Tr key={row.id}>
                    <Td className="whitespace-nowrap text-hec-ink-soft">
                      {new Date(row.created_at).toLocaleString("en-GB", {
                        timeZone: "Asia/Ho_Chi_Minh",
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Td>
                    <Td className="max-w-xs text-hec-caption text-hec-ink-soft">
                      {row.filter_summary || row.target_scope}
                    </Td>
                    <Td className="max-w-md">
                      {row.title ? <p className="font-medium text-hec-ink">{row.title}</p> : null}
                      <p className="whitespace-pre-wrap break-words text-hec-caption text-hec-ink-soft">
                        {row.message_text}
                      </p>
                    </Td>
                    <TdNum>
                      {row.is_test ? "Test (admin)" : `${row.sent_count}/${row.recipient_chats}`}
                    </TdNum>
                    <Td className="text-right whitespace-nowrap">
                      <StatusBadge tone={row.status === "sent" ? "success" : row.status === "partial" ? "warn" : "danger"}>
                        {row.is_test ? "Test sent" : row.status}
                      </StatusBadge>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </div>
          <RowList className="sm:hidden">
            {history.data.map((row) => (
              <RowItem
                key={row.id}
                title={row.title || "Custom Zalo message"}
                description={row.message_text}
                trailing={
                  <StatusBadge tone={row.status === "sent" ? "success" : row.status === "partial" ? "warn" : "danger"}>
                    {row.is_test ? "Test sent" : row.status}
                  </StatusBadge>
                }
                fields={[
                  {
                    label: "When",
                    value: new Date(row.created_at).toLocaleString("en-GB", {
                      timeZone: "Asia/Ho_Chi_Minh",
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                    numeric: true,
                  },
                  {
                    label: "Delivered",
                    value: row.is_test ? "Test (admin)" : `${row.sent_count}/${row.recipient_chats}`,
                    numeric: true,
                  },
                  {
                    label: "Audience",
                    value: row.filter_summary || row.target_scope,
                  },
                ]}
              />
            ))}
          </RowList>
        </Surface>
      ) : null}

      <ConfirmDestructiveDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Send Zalo message to ${recipientCount} parent chat${recipientCount === 1 ? "" : "s"}?`}
        description={`Audience: ${preview.data?.filter_summary || "Selected parents"}. This immediately sends your message via the school's Zalo Bot and cannot be unsent.`}
        keepLabel="Go back"
        actionLabel="Send now"
        busyLabel="Sending…"
        tone="confirm"
        onConfirm={sendToParents}
      />
    </div>
  );
}
