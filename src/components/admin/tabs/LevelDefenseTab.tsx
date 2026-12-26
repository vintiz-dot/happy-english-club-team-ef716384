/**
 * Admin > Level Defence: every child enrolled now, the level they defend,
 * their standardized results, the level on the growth chart and where the
 * defence stands. The admin sets the level to defend and opens (or closes)
 * the defence for each child, one at a time or for a selection; "Manage"
 * opens the child's full panel (standardized results, everything learnt,
 * evidence audit, the adaptive test, the whole case, drafts to approve).
 *
 * Writes go through cefr-defense (`set_defense`), which checks the caller.
 * Reads are the admin's own RLS. Before migration 20261128200000 the
 * standardized column stays empty and opening a defence says it needs it.
 */
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { CefrDefensePanel } from "@/components/cefr/CefrDefensePanel";
import { CefrDraftsCard } from "@/components/cefr/CefrDraftsCard";
import { useAuth } from "@/hooks/useAuth";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  Page,
  PageHeader,
  RowItem,
  RowList,
  SkeletonRows,
  StatusBadge,
  Surface,
  Table,
  Tbody,
  Td,
  Th,
  Thead,
  Tr,
} from "@/components/aurelia";
import { NAME, type Tone } from "@/components/aurelia/shared";
import { ApprovedBadge, AssistantBadge, CaseBadge, LevelKindsKey, dayLabel } from "@/components/cefr/levelDefenseLabels";
import { BulkDefencePanel, invokeBulkDefence, skippedWords } from "@/components/cefr/BulkDefencePanel";
import { QuestionBankPanel } from "@/components/cefr/QuestionBankPanel";
import { DefenseLiveMonitor } from "@/components/cefr/DefenseLiveMonitor";
import { DiagnosticTestsPanel, invokeDiagnostic } from "@/components/cefr/DiagnosticTestsPanel";

const LEVELS = ["Pre-A1", "A1", "A2", "B1", "B2", "C1"];
/** One set_defense_bulk call changes at most this many children (cefr-defense BULK_LIMIT). */
const BULK_MAX = 2000;

interface Row {
  studentId: string;
  name: string;
  classes: Array<{ id: string; name: string }>;
  claim: { claimed_level: string; status: string; defense_open?: boolean; defense_note?: string | null } | null;
  standardized: { test_name: string; test_date: string; cefr_level: string } | null;
  /** How many standardized results are recorded for the child (the list shows the latest). */
  standardizedCount: number;
  chartLevel: { level: string; assessed_at: string } | null;
  testRunning: boolean;
}

/**
 * Which of the list's side reads failed (review R2 M2). The enrolment read
 * decides who is listed, so its failure fails the whole list; each other read
 * fills one column, and its failure is said in that column ("could not be
 * loaded"), never as "No level yet" / "None yet". The standardised results
 * table may not exist before migration 20261128200000: that one case reads as
 * "not set up yet", not as a failure.
 */
interface ReadGaps {
  claims: boolean;
  standardized: boolean;
  standardizedMissingTable: boolean;
  chart: boolean;
  tests: boolean;
}

interface ListData {
  rows: Row[];
  gaps: ReadGaps;
}

const NO_GAPS: ReadGaps = { claims: false, standardized: false, standardizedMissingTable: false, chart: false, tests: false };

/** PostgREST / Postgres answer for a table that is not installed yet. */
const isMissingTable = (e: { code?: string } | null | undefined) => !!e && (e.code === "PGRST205" || e.code === "42P01");

const invokeDefense = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("cefr-defense", { body });
  if (error) {
    let detail = error.message;
    try { const b = await (error as any).context?.json?.(); if (b?.error) detail = b.error; } catch { /* keep */ }
    throw new Error(detail);
  }
  if (data?.success === false) throw new Error(data.error || "request failed");
  return data;
};

/**
 * Where the defence stands, worded by WHO decided it (review R1 finding 7):
 * - plain: a step of the process (no level, open, taking the test, level set);
 * - case: cefr_level_claims.status defended / not_defended, which cefr-defense
 *   writes from the combined case after a test. A calculation waiting for a
 *   teacher: brass or neutral, never "Approved", never green or red;
 * - assistant: supported / partially_supported / not_supported, the AI
 *   evidence audit's verdict. A dashed, quiet chip, worded "Assistant".
 * Nothing in this column is approved: the approved level is the growth chart's.
 */
const STATUS: Record<string, { label: string; kind: "plain" | "case" | "assistant"; tone: Tone; meaning: string }> = {
  none: { label: "No level yet", kind: "plain", tone: "neutral", meaning: "No level to defend has been set" },
  open: { label: "Open to defend", kind: "plain", tone: "neutral", meaning: "The child can start the test from Defend My Level" },
  test: { label: "Taking the test", kind: "plain", tone: "neutral", meaning: "A defence test is under way" },
  defended: { label: "Case: defended", kind: "case", tone: "brass", meaning: "Calculated from the whole case; a teacher has not decided yet" },
  not_defended: { label: "Case: not defended", kind: "case", tone: "neutral", meaning: "Calculated from the whole case; a teacher has not decided yet" },
  supported: { label: "Assistant: supports", kind: "assistant", tone: "neutral", meaning: "The assistant's evidence audit, a staff-only draft" },
  partially_supported: { label: "Assistant: partly", kind: "assistant", tone: "neutral", meaning: "The assistant's evidence audit (partly supports), a staff-only draft" },
  not_supported: { label: "Assistant: against", kind: "assistant", tone: "neutral", meaning: "The assistant's evidence audit (does not support), a staff-only draft" },
  unverified: { label: "Level set", kind: "plain", tone: "neutral", meaning: "A level to defend is set; nothing has been weighed yet" },
};

/**
 * "unknown" when the claim or the running-test read failed: the state cannot be
 * told then, and it is said so instead of guessing "No level yet" or "not running".
 */
function stateOf(r: Row, gaps: ReadGaps = NO_GAPS): string {
  if (gaps.claims || gaps.tests) return "unknown";
  if (!r.claim) return "none";
  if (r.testRunning) return "test";
  if (r.claim.defense_open) return "open";
  return STATUS[r.claim.status] ? r.claim.status : "unverified";
}

/**
 * `scope="teacher"` (Teaching > Level Defence, /teacher/level-defense): only
 * the classes the signed-in teacher or TA teaches (is_teacher_of_class, the
 * same test cefr-defense applies to every write).
 */
export default function LevelDefenseTab({ scope = "admin" }: { scope?: "admin" | "teacher" } = {}) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkLevel, setBulkLevel] = useState("");
  const [bulkNote, setBulkNote] = useState("");
  const [rowLevel, setRowLevel] = useState<Record<string, string>>({});
  const [manage, setManage] = useState<Row | null>(null);
  const [bulkProgress, setBulkProgress] = useState<string | null>(null);
  /** The bulk action waiting for the person's confirmation: true = open, false = close / keep closed. */
  const [confirmBulk, setConfirmBulk] = useState<boolean | null>(null);
  /** Children (the list), Diagnostics (new & prospective students), Live monitor, or Question bank. */
  const [tab, setTab] = useState<"children" | "diagnostics" | "live" | "bank">(() =>
    searchParams.get("sub") === "diagnostics" ? "diagnostics" : "children",
  );

  const { data: diagOverview } = useQuery({
    queryKey: ["cefr-diagnostics-staff"],
    queryFn: () => invokeDiagnostic({ action: "staff_list" }),
    retry: false,
  });
  const diagnosticsToPlace = (diagOverview?.diagnostics ?? []).filter(
    (d: any) => (d.status === "graded" || d.status === "submitted") && !d.approved_level,
  ).length;

  const { data, isLoading, error, refetch, isFetching } = useQuery<ListData>({
    queryKey: ["level-defense-admin", scope, user?.id ?? null],
    enabled: scope === "admin" || !!user?.id,
    queryFn: async () => {
      const [enr, claims, std, points, tests] = await Promise.all([
        supabase.from("enrollments").select("student_id, class_id, students(id, full_name), classes(id, name)").is("end_date", null),
        supabase.from("cefr_level_claims").select("*"),
        supabase.from("student_standardized_tests").select("student_id, test_name, test_date, cefr_level").order("test_date", { ascending: false }),
        supabase.from("cefr_assessments").select("student_id, level, assessed_at").order("assessed_at", { ascending: false }).limit(5000),
        supabase.from("cefr_defense_tests").select("student_id, status").neq("status", "graded"),
      ]);
      if (enr.error) throw enr.error;
      // Each side read is judged on its own: a failure is kept and said in its column.
      const gaps: ReadGaps = {
        claims: !!claims.error,
        standardized: !!std.error && !isMissingTable(std.error),
        standardizedMissingTable: isMissingTable(std.error),
        chart: !!points.error,
        tests: !!tests.error,
      };
      let enrolments = (enr.data ?? []) as any[];
      if (scope === "teacher") {
        // A teacher sees only their own classes, whatever else RLS lets them read.
        const classIds = [...new Set(enrolments.map((e) => e.class_id).filter(Boolean))] as string[];
        const mine = new Set<string>();
        await Promise.all(classIds.map(async (id) => {
          const { data } = await supabase.rpc("is_teacher_of_class", { user_id: user!.id, class_id: id });
          if (data === true) mine.add(id);
        }));
        enrolments = enrolments.filter((e) => mine.has(e.class_id));
      }
      const byStudent = new Map<string, Row>();
      for (const e of enrolments) {
        const s = Array.isArray(e.students) ? e.students[0] : e.students;
        const c = Array.isArray(e.classes) ? e.classes[0] : e.classes;
        if (!s?.id) continue;
        const row = byStudent.get(s.id) ?? {
          studentId: s.id, name: s.full_name ?? "—", classes: [], claim: null, standardized: null, standardizedCount: 0, chartLevel: null, testRunning: false,
        };
        if (c?.id && !row.classes.some((x) => x.id === c.id)) row.classes.push({ id: c.id, name: c.name ?? "—" });
        byStudent.set(s.id, row);
      }
      for (const c of (claims.data ?? []) as any[]) { const r = byStudent.get(c.student_id); if (r) r.claim = c; }
      for (const t of (std.data ?? []) as any[]) {
        const r = byStudent.get(t.student_id);
        if (r) r.standardizedCount += 1;
        if (r && !r.standardized) r.standardized = t;
      }
      for (const p of (points.data ?? []) as any[]) { const r = byStudent.get(p.student_id); if (r && !r.chartLevel) r.chartLevel = p; }
      for (const t of (tests.data ?? []) as any[]) { const r = byStudent.get(t.student_id); if (r) r.testRunning = true; }
      return { rows: [...byStudent.values()].sort((a, b) => a.name.localeCompare(b.name)), gaps };
    },
  });
  const rows = data?.rows ?? [];
  const gaps = data?.gaps ?? NO_GAPS;
  /** The parts of the list that did not arrive, in words, for the panel above it. */
  const gapWords = [
    gaps.claims ? "the level each child defends" : null,
    gaps.tests ? "which tests are under way" : null,
    gaps.chart ? "the approved levels on the growth chart" : null,
    gaps.standardized ? "the standardised test results" : null,
  ].filter((w): w is string => !!w);
  /** Without the claims or the running tests, a defence cannot be changed safely from the list. */
  const defenceUnknown = gaps.claims || gaps.tests;

  const classes = useMemo(() => {
    const m = new Map<string, string>();
    rows.forEach((r) => r.classes.forEach((c) => m.set(c.id, c.name)));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);

  const shown = rows.filter((r) =>
    (!search || r.name.toLowerCase().includes(search.toLowerCase())) &&
    (classFilter === "all" || r.classes.some((c) => c.id === classFilter)) &&
    (stateFilter === "all" || (stateFilter === "case" ? ["defended", "not_defended"].includes(stateOf(r, gaps)) : stateOf(r, gaps) === stateFilter)));

  const refresh = () => qc.invalidateQueries({ queryKey: ["level-defense-admin"] });

  const rowMutation = useMutation({
    mutationFn: (v: { row: Row; open: boolean; level?: string }) =>
      invokeDefense({ action: "set_defense", student_id: v.row.studentId, open: v.open, ...(v.level ? { level: v.level } : {}), note: v.row.claim?.defense_note ?? null }),
    onSuccess: (_d, v) => { toast.success(`${v.row.name}: ${v.open ? "defence open" : v.level ? `level ${v.level}` : "defence closed"}`); refresh(); },
    onError: (e: any) => toast.error("Couldn't change it", { description: e.message }),
  });

  const bulk = async (open: boolean) => {
    const ids = [...selected].filter((id) => shown.some((r) => r.studentId === id));
    if (!ids.length) return;
    if (ids.length > BULK_MAX) { toast.error(`Choose at most ${BULK_MAX} children at a time`); return; }
    const missing = ids.filter((id) => !rows.find((r) => r.studentId === id)?.claim);
    if (open && missing.length && !bulkLevel) { toast.error(`${missing.length} of them have no level yet: choose the level to defend`); return; }
    // One call: cefr-defense checks each child is the caller's, and changes them together.
    setBulkProgress("Saving");
    try {
      const d = await invokeBulkDefence({
        student_ids: ids, open, ...(bulkLevel ? { level: bulkLevel } : {}), ...(bulkNote.trim() ? { note: bulkNote.trim() } : {}),
      });
      if (d.changed) toast.success(`${d.changed} child${d.changed === 1 ? "" : "ren"} ${open ? "can now defend their level" : "updated"}`);
      const left = skippedWords(d.skipped);
      if (left) toast.message(left);
    } catch (e: any) {
      toast.error("Nothing was changed", { description: e.message });
    }
    setBulkProgress(null);
    setSelected(new Set());
    refresh();
  };

  const allShownSelected = shown.length > 0 && shown.every((r) => selected.has(r.studentId));
  /** The children the bulk action will act on: selected AND shown (as `bulk` computes it). */
  const bulkCount = [...selected].filter((id) => shown.some((r) => r.studentId === id)).length;
  /**
   * What is waiting on a person, first: a case a teacher has not decided on, defences open for a child to start,
   * tests under way. Counted from the rows already read; shown only when the claims and tests arrived.
   */
  const waitingOn = useMemo(() => {
    if (defenceUnknown) return [];
    const count = (keys: string[]) => rows.filter((r) => keys.includes(stateOf(r, gaps))).length;
    return [
      { key: "case", label: "Case waiting for a teacher", n: count(["defended", "not_defended"]) },
      { key: "open", label: "Open to defend", n: count(["open"]) },
      { key: "test", label: "Taking the test", n: count(["test"]) },
    ].filter((w) => w.n > 0 || w.key === stateFilter); // the chip that set the filter stays, even at 0, so it can clear it
  }, [rows, gaps, defenceUnknown, stateFilter]);

  const filtered = search !== "" || classFilter !== "all" || stateFilter !== "all";
  const resetFilters = () => {
    setSearch("");
    setClassFilter("all");
    setStateFilter("all");
  };

  const toggleRow = (id: string, v: boolean | "indeterminate") =>
    setSelected((s) => { const n = new Set(s); v ? n.add(id) : n.delete(id); return n; });

  /** A cell whose read failed: said, never shown as "none". The Retry is in the panel above the list. */
  const notLoaded = (what: string) => (
    <span className="text-hec-small text-hec-danger">
      Could not be loaded<span className="sr-only">{`: ${what}`}</span>
    </span>
  );

  const levelSelect = (r: Row) =>
    gaps.claims ? (
      // Without the claim, a level chosen here could overwrite one that exists.
      notLoaded(`the level ${r.name} defends`)
    ) : (
      <Select
        value={rowLevel[r.studentId] ?? r.claim?.claimed_level ?? ""}
        onValueChange={(v) => {
          setRowLevel((m) => ({ ...m, [r.studentId]: v }));
          rowMutation.mutate({ row: r, open: !!r.claim?.defense_open, level: v });
        }}
      >
        <SelectTrigger aria-label={`Level ${r.name} defends`} className="min-h-hec-target w-32 whitespace-nowrap"><SelectValue placeholder="Set a level" /></SelectTrigger>
        <SelectContent>{LEVELS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
      </Select>
    );

  /** Why the switch cannot be used, in words beside it (review R2 m3). */
  const switchReason = (r: Row): string | null =>
    !r.claim ? "Set a level first" : r.testRunning ? "A test is under way" : null;

  const openSwitch = (r: Row) => {
    if (defenceUnknown) {
      return notLoaded(gaps.claims ? `whether ${r.name}'s defence is open` : `whether ${r.name} is taking a test`);
    }
    const pending = rowMutation.isPending && rowMutation.variables?.row.studentId === r.studentId;
    const reason = switchReason(r);
    const reasonId = `level-defense-switch-reason-${r.studentId}`;
    return pending ? (
      <Loader2 className="h-5 w-5 animate-spin text-hec-ink-soft" aria-label="Saving" />
    ) : (
      <span className="inline-flex flex-col items-start">
        <label className="inline-flex min-h-hec-target items-center gap-2 whitespace-nowrap text-hec-small text-hec-ink">
          <Switch
            // A disabled switch keeps a visible track (the primitive fades it to half).
            className="data-[state=unchecked]:border-hec-ink-soft data-[state=unchecked]:bg-hec-line disabled:opacity-100 disabled:data-[state=unchecked]:border-dashed"
            checked={!!r.claim?.defense_open}
            disabled={!r.claim || r.testRunning}
            onCheckedChange={(v) => rowMutation.mutate({ row: r, open: v })}
            aria-label={`Let ${r.name} defend their level`}
            aria-describedby={reason ? reasonId : undefined}
          />
          <span>{r.claim?.defense_open ? "Open" : "Closed"}</span>
        </label>
        {reason ? (
          <span id={reasonId} className="text-hec-caption text-hec-ink-soft">{reason}</span>
        ) : null}
      </span>
    );
  };

  /** The phone / tablet form: the latest result in full, and how many are recorded. */
  const standardizedCell = (r: Row) =>
    gaps.standardized ? (
      notLoaded(`${r.name}'s standardised test results`)
    ) : r.standardized ? (
      <>
        <span className="font-semibold text-hec-ink">{r.standardized.cefr_level}</span>{" "}
        <span className="text-hec-caption text-hec-ink-soft">
          {r.standardized.test_name} · <span className="whitespace-nowrap">{dayLabel(r.standardized.test_date)}</span>
          {r.standardizedCount > 1 ? ` · ${r.standardizedCount} results recorded` : ""}
        </span>
      </>
    ) : gaps.standardizedMissingTable ? (
      <span className="text-hec-ink-soft">Not set up yet</span>
    ) : (
      <span className="text-hec-ink-soft">None recorded</span>
    );

  /**
   * The table form: "None", or "1 result" / "3 results" with the latest level
   * under it (the full result is in Manage). A bare "0" read as a score (review R2 m3).
   */
  const standardizedCount = (r: Row) =>
    gaps.standardized ? (
      notLoaded(`${r.name}'s standardised test results`)
    ) : gaps.standardizedMissingTable ? (
      <span className="whitespace-nowrap text-hec-small text-hec-ink-soft">Not set up yet</span>
    ) : r.standardizedCount === 0 || !r.standardized ? (
      <span className="text-hec-small text-hec-ink-soft">None</span>
    ) : (
      <span className="flex flex-col items-end" title={`${r.standardized.test_name}, ${dayLabel(r.standardized.test_date)}`}>
        <span className="whitespace-nowrap text-hec-small font-semibold tabular-nums text-hec-ink">
          {r.standardizedCount === 1 ? "1 result" : `${r.standardizedCount} results`}
        </span>
        <span className="whitespace-nowrap text-hec-caption text-hec-ink-soft">latest {r.standardized.cefr_level}</span>
      </span>
    );

  const chartCell = (r: Row) =>
    gaps.chart ? (
      notLoaded(`${r.name}'s approved level`)
    ) : r.chartLevel ? (
      <span className="flex flex-col items-start gap-1">
        <ApprovedBadge>{`${r.chartLevel.level} approved`}</ApprovedBadge>
        <span className="whitespace-nowrap text-hec-caption tabular-nums text-hec-ink-soft">{dayLabel(r.chartLevel.assessed_at)}</span>
      </span>
    ) : (
      <span className="text-hec-ink-soft">None yet</span>
    );

  /** `wrap`: in the narrow RowList column the label may wrap; in the table it stays on one line. */
  const stateBadge = (r: Row, wrap = false) => {
    const key = stateOf(r, gaps);
    if (key === "unknown") return null; // the switch cell already says it could not be loaded
    const st = STATUS[key];
    const meaning = <span className="sr-only">{`: ${st.meaning}`}</span>;
    const space = wrap ? "whitespace-normal" : "whitespace-nowrap";
    if (st.kind === "assistant") return <AssistantBadge className={space}><span title={st.meaning}>{st.label}</span>{meaning}</AssistantBadge>;
    if (st.kind === "case") return <CaseBadge className={space} defended={key === "defended"}><span title={st.meaning}>{st.label}</span>{meaning}</CaseBadge>;
    return <StatusBadge tone={st.tone} className={space}><span title={st.meaning}>{st.label}</span>{meaning}</StatusBadge>;
  };

  const checkbox = (r: Row) => (
    <label className="inline-flex min-h-hec-target min-w-hec-target items-center justify-center">
      <Checkbox
        checked={selected.has(r.studentId)}
        onCheckedChange={(v) => toggleRow(r.studentId, v)}
        aria-label={`Select ${r.name}`}
      />
    </label>
  );

  const bulkWords = confirmBulk === null ? "" : confirmBulk ? "open" : "close";

  return (
    <Page variant="wide" enter={false}>
      <PageHeader
        eyebrow={scope === "teacher" ? "Class notes & reports" : "Learning"}
        title="Level defence"
        description="Set the level each child defends and open their defence. A child defends with everything they have learnt here and their standardised test results; once it is open they take the adaptive test from Defend My Level. A level reaches the growth chart, the child and the family only when a teacher approves a draft."
      />

      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Level defence sections">
        <Button variant={tab === "children" ? "default" : "outline"} aria-pressed={tab === "children"} className="min-h-hec-target" onClick={() => setTab("children")}>Children</Button>
        <Button variant={tab === "diagnostics" ? "default" : "outline"} aria-pressed={tab === "diagnostics"} className="min-h-hec-target gap-2" onClick={() => setTab("diagnostics")} data-defense-diagnostics-tab>
          <span>New-student diagnostics</span>
          {diagnosticsToPlace > 0 && (
            <span className="rounded-full bg-hec-brass px-2 py-0.5 text-xs font-semibold tabular-nums text-white">
              {diagnosticsToPlace}
            </span>
          )}
        </Button>
        <Button variant={tab === "live" ? "default" : "outline"} aria-pressed={tab === "live"} className="min-h-hec-target gap-2" onClick={() => setTab("live")} data-defense-live-tab>
          <span>Live monitor</span>
          {rows.filter((r) => r.testRunning).length > 0 && (
            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-xs font-semibold tabular-nums text-white">
              {rows.filter((r) => r.testRunning).length}
            </span>
          )}
        </Button>
        <Button variant={tab === "bank" ? "default" : "outline"} aria-pressed={tab === "bank"} className="min-h-hec-target" onClick={() => setTab("bank")}>Question bank</Button>
      </div>

      {tab === "bank" ? (
        <QuestionBankPanel isAdmin={scope === "admin"} />
      ) : tab === "diagnostics" ? (
        <DiagnosticTestsPanel
          isAdmin={scope === "admin"}
          knownStudents={rows.map((r) => ({ studentId: r.studentId, name: r.name, classes: r.classes }))}
          onOpenBankTab={() => setTab("bank")}
        />
      ) : tab === "live" ? (
        <DefenseLiveMonitor
          classes={classes}
          onManageStudent={(sid) => {
            const hit = rows.find((r) => r.studentId === sid);
            if (hit) setManage(hit);
          }}
        />
      ) : (
      <div className="space-y-6">
        {!isLoading && !error && !defenceUnknown ? (
          <BulkDefencePanel
            classes={classes}
            isAdmin={scope === "admin"}
            childrenIn={(ids) => (ids === "everyone" ? rows.length : rows.filter((r) => r.classes.some((c) => ids.includes(c.id))).length)}
            onDone={refresh}
          />
        ) : null}
        {!isLoading && !error && waitingOn.length > 0 ? (
          <section aria-label="Waiting on someone" className="space-y-2">
            <h2 className="text-hec-small font-semibold text-hec-ink">
              Waiting on someone <span className="font-normal text-hec-ink-soft">(all classes; a case is counted while no defence is open and no test is running)</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {waitingOn.map((w) => (
                <Button
                  key={w.key}
                  type="button"
                  variant={stateFilter === w.key ? "default" : "outline"}
                  aria-pressed={stateFilter === w.key}
                  className="min-h-hec-target"
                  onClick={() => setStateFilter(stateFilter === w.key ? "all" : w.key)}
                >
                  <span className="font-semibold tabular-nums">{w.n}</span>
                  <span className="ml-2">{w.label}</span>
                </Button>
              ))}
            </div>
          </section>
        ) : null}
        <FilterBar
          query={search}
          onQueryChange={setSearch}
          searchLabel="Search a child"
          placeholder="Name"
          resultCount={isLoading || error ? undefined : shown.length}
          formatResultCount={(n) => (n === 1 ? "1 child" : `${n} children`)}
          onReset={filtered ? resetFilters : undefined}
        >
          <div className="min-w-0 space-y-2">
            <span className="block text-hec-small font-medium text-hec-ink">Class</span>
            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger aria-label="Class" className="min-h-hec-target w-full sm:w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All classes</SelectItem>
                {classes.map(([id, name]) => <SelectItem key={id} value={id}>{name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 space-y-2">
            <span className="block text-hec-small font-medium text-hec-ink">Defence state</span>
            <Select value={stateFilter} onValueChange={setStateFilter} disabled={defenceUnknown}>
              <SelectTrigger aria-label="Defence state" className="min-h-hec-target w-full sm:w-52"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Every state</SelectItem>
                <SelectItem value="case">Case waiting for a teacher</SelectItem>
                {Object.entries(STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </FilterBar>

        {selected.size > 0 && (
          <Surface tone="sunken" padding="sm" className="space-y-4 border border-hec-brass/40" aria-label="Actions for the selected children">
            <p aria-live="polite" className="text-hec-body font-semibold text-hec-ink">
              {bulkCount === 1 ? "1 child selected" : `${bulkCount} children selected`}
              {bulkCount !== selected.size ? (
                <span className="font-normal text-hec-ink-soft"> ({selected.size - bulkCount} more selected but hidden by the filters; they are not changed)</span>
              ) : null}
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="min-w-0 space-y-2">
                <span className="block text-hec-small font-medium text-hec-ink">Level to defend</span>
                <Select value={bulkLevel} onValueChange={setBulkLevel}>
                  <SelectTrigger aria-label="Level to defend" className="min-h-hec-target w-full sm:w-44"><SelectValue placeholder="Keep each child's level" /></SelectTrigger>
                  <SelectContent>{LEVELS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="min-w-0 space-y-2 sm:w-80">
                <label htmlFor="level-defense-bulk-note" className="block text-hec-small font-medium text-hec-ink">Line for the children (optional)</label>
                <Input id="level-defense-bulk-note" className="min-h-hec-target" value={bulkNote} onChange={(e) => setBulkNote(e.target.value)} maxLength={300} />
              </div>
            </div>
            {defenceUnknown ? (
              // Each child's level, line and running test are part of what a bulk change keeps;
              // without them it could overwrite what is there.
              <p className="text-hec-small text-hec-danger">
                The defences cannot be changed in bulk until the whole list has loaded. Use Try again on the list below.
              </p>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button className="min-h-hec-target" disabled={!!bulkProgress || bulkCount === 0 || defenceUnknown} onClick={() => setConfirmBulk(true)}>
                {bulkProgress ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />{bulkProgress}</> : bulkLevel ? `Set ${bulkLevel} and open defence` : "Open defence"}
              </Button>
              <Button className="min-h-hec-target" variant="outline" disabled={!!bulkProgress || bulkCount === 0 || defenceUnknown} onClick={() => setConfirmBulk(false)}>
                {bulkLevel ? `Set ${bulkLevel}, keep closed` : "Close defence"}
              </Button>
              <Button className="min-h-hec-target" variant="ghost" onClick={() => setSelected(new Set())}>Clear selection</Button>
            </div>
          </Surface>
        )}

        {isLoading ? (
          <SkeletonRows rows={8} avatar={false} label="Loading the children" />
        ) : error ? (
          <ErrorState
            title="The list of children could not be loaded"
            body={`This is not an empty list: the children did not arrive. Nothing was changed. ${(error as Error).message}`}
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        ) : rows.length === 0 ? (
          <EmptyState
            kind="none"
            title={scope === "teacher" ? "No child is enrolled in your classes" : "No child is enrolled in a class right now"}
            body="Children appear here once they are enrolled in a class."
          />
        ) : shown.length === 0 ? (
          <EmptyState
            kind="filtered"
            title="No child matches"
            body="Try a different name, class or state."
            action={<Button variant="outline" className="min-h-hec-target" onClick={resetFilters}>Clear the filters</Button>}
          />
        ) : (
          <>
            {gapWords.length > 0 ? (
              <ErrorState
                title="Part of the list could not be loaded"
                body={`The children are listed, but ${gapWords.join(", ")} did not arrive. Those columns say "Could not be loaded"; that is not the same as none.${
                  defenceUnknown ? " Until they load, the level and the defence cannot be changed from the list." : ""
                } Nothing was changed.`}
                onRetry={() => { void refetch(); }}
                retrying={isFetching}
              />
            ) : null}
            <LevelKindsKey className="max-w-3xl" />
            {/*
              The table needs about 910 px: checkbox 60, child at least 12rem + 24, level 136, test
              results 84, approved level 138, defence 181, Manage 111. With the sidebar open the
              content is 672 px at 1024, 928 px at 1280 and 1,088 px at 1440, so the table starts at
              xl and the RowList form serves everything narrower (review R1 finding 4).
            */}
            <div className="hidden xl:block">
              <Table caption="Children, the level each defends and where the defence stands">
                <Thead>
                  <tr>
                    <Th className="w-12 px-2">
                      <label className="inline-flex min-h-hec-target min-w-hec-target items-center justify-center">
                        <Checkbox
                          checked={allShownSelected}
                          onCheckedChange={(v) => setSelected(v ? new Set(shown.map((r) => r.studentId)) : new Set())}
                          aria-label="Select every child shown"
                        />
                      </label>
                    </Th>
                    <Th className="min-w-[12rem] px-3">Child</Th>
                    <Th className="px-3">Level to defend</Th>
                    <Th numeric className="px-3">Standardised results</Th>
                    <Th className="px-3">Growth chart (approved)</Th>
                    <Th className="px-3">Defence</Th>
                    <Th className="px-3"><span className="sr-only">Manage</span></Th>
                  </tr>
                </Thead>
                <Tbody>
                  {shown.map((r) => (
                    <Tr key={r.studentId} selected={selected.has(r.studentId)}>
                      <Td className="px-2">{checkbox(r)}</Td>
                      <Td className="min-w-[12rem] px-3">
                        <p className={cn(NAME, "text-hec-small font-semibold text-hec-ink")}>{r.name}</p>
                        <p className="text-hec-caption text-hec-ink-soft">{r.classes.map((c) => c.name).join(", ")}</p>
                      </Td>
                      <Td className="px-3">{levelSelect(r)}</Td>
                      <Td className="px-3 text-right">{standardizedCount(r)}</Td>
                      <Td className="px-3 text-hec-small">{chartCell(r)}</Td>
                      <Td className="px-3">
                        <div className="flex flex-col items-start gap-1">
                          {openSwitch(r)}
                          {stateBadge(r)}
                        </div>
                      </Td>
                      <Td className="px-3 text-right">
                        <Button className="min-h-hec-target whitespace-nowrap" variant="outline" onClick={() => setManage(r)} aria-label={`Manage ${r.name}`}>Manage</Button>
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </div>
            <RowList className="xl:hidden">
              {shown.map((r) => (
                <RowItem
                  key={r.studentId}
                  title={r.name}
                  description={r.classes.map((c) => c.name).join(", ")}
                  leading={checkbox(r)}
                  selected={selected.has(r.studentId)}
                  fields={[
                    {
                      label: "Defence",
                      value: (
                        <span className="flex flex-col items-start gap-1">
                          {openSwitch(r)}
                          {stateBadge(r, true)}
                        </span>
                      ),
                    },
                    { label: "Level to defend", value: levelSelect(r) },
                    { label: "Growth chart (approved)", value: chartCell(r) },
                    { label: "Standardised results", value: standardizedCell(r) },
                  ]}
                  actions={<Button className="min-h-hec-target w-full" variant="outline" onClick={() => setManage(r)} aria-label={`Manage ${r.name}`}>Manage</Button>}
                />
              ))}
            </RowList>
          </>
        )}
      </div>
      )}

      <AlertDialog open={confirmBulk !== null} onOpenChange={(o) => { if (!o && !bulkProgress) setConfirmBulk(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">
              {confirmBulk
                ? `Let ${bulkCount === 1 ? "1 child" : `${bulkCount} children`} defend their level?`
                : `Close the defence for ${bulkCount === 1 ? "1 child" : `${bulkCount} children`}?`}
            </AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {confirmBulk
                ? `${bulkLevel ? `${bulkLevel} is set as the level each of them defends. ` : "Each child keeps the level already set. "}They can then start the adaptive test from Defend My Level. A level reaches the growth chart, the child and the family only when a teacher approves a draft.`
                : `${bulkLevel ? `${bulkLevel} is set as the level each of them defends, and the defence stays closed. ` : ""}They cannot start the test from Defend My Level until the defence is opened again.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!bulkProgress}>Not yet</AlertDialogCancel>
            <Button
              className="w-full sm:w-auto"
              disabled={!!bulkProgress}
              onClick={async () => {
                const open = confirmBulk === true;
                await bulk(open);
                setConfirmBulk(null);
              }}
            >
              {bulkProgress
                ? <><Loader2 className="h-3.5 w-3.5 animate-spin" />{bulkProgress}</>
                : bulkWords === "open" ? `Open for ${bulkCount === 1 ? "1 child" : `${bulkCount} children`}` : `Close for ${bulkCount === 1 ? "1 child" : `${bulkCount} children`}`}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!manage} onOpenChange={(o) => { if (!o) { setManage(null); refresh(); } }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader><DialogTitle>{manage?.name} · Level defence</DialogTitle></DialogHeader>
          {manage && (
            <div className="space-y-4">
              <LevelKindsKey />
              <p className="text-hec-small text-hec-ink-soft">
                Estimates and level drafts below were made by the assistant and are for staff only. Nothing reaches the child or the family until a teacher approves a draft.
              </p>
              <CefrDefensePanel studentId={manage.studentId} classId={manage.classes[0]?.id ?? null} />
              <CefrDraftsCard studentId={manage.studentId} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Page>
  );
}
