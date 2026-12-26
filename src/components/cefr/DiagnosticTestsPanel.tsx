/**
 * DiagnosticTestsPanel
 * ====================
 * Staff hub for creating, sharing, monitoring, and placing new & prospective
 * students via the Rasch computer-adaptive diagnostic test (`cefr-diagnostic`).
 *
 * Supports:
 *   - Prospective / walk-in children (1-time shareable link `/diagnostic/:token`,
 *     with bilingual Zalo/WhatsApp copy-message & "Open on this device" kiosk launch)
 *   - Newly added students in HEC (accessible both in `/student/diagnostic` inside
 *     their portal AND via shareable link)
 *   - Staff toggle to include or skip the 2 short writing tasks
 *   - Real-time live progress pulses via Firebase RTDB
 *   - Full `DiagnosticPlacementCard` modal with suggested active HEC classes &
 *     teacher approval onto `cefr_assessments`
 */
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  NAME,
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
import { ApprovedBadge, AssistantBadge, dayLabel } from "@/components/cefr/levelDefenseLabels";
import { DiagnosticPlacementCard } from "@/components/cefr/DiagnosticPlacementCard";
import { isFirebaseLiveEnabled, subscribeFirebaseLive } from "@/lib/firebaseLive";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  AlertTriangle,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  XCircle,
} from "lucide-react";

const START_LEVELS = ["auto", "Pre-A1", "A1", "A2", "B1", "B2", "C1"] as const;

export const invokeDiagnostic = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("cefr-diagnostic", { body });
  if (error) {
    let detail = error.message;
    try {
      const b = await (error as any).context?.json?.();
      if (b?.error) detail = b.error;
    } catch { /* keep */ }
    throw new Error(detail);
  }
  if (data?.success === false) throw new Error(data.error || "request failed");
  return data;
};

function previewAutoStartLevel(ageStr: string, gradeStr: string): string {
  const grade = Number(gradeStr);
  if (Number.isFinite(grade) && grade >= 1 && grade <= 12) {
    if (grade <= 2) return "Pre-A1";
    if (grade <= 4) return "A1";
    if (grade <= 7) return "A2";
    return "B1";
  }
  const age = Number(ageStr);
  if (Number.isFinite(age) && age >= 3 && age <= 25) {
    if (age <= 7) return "Pre-A1";
    if (age <= 9) return "A1";
    if (age <= 12) return "A2";
    return "B1";
  }
  return "A2";
}

function diagnosticLinkOf(token: string | null | undefined): string | null {
  if (!token) return null;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/diagnostic/${token}`;
}

function bilingualInviteText(name: string, url: string, includeWriting: boolean): string {
  const mins = includeWriting ? "20–25" : "15";
  return (
    `Happy English Club — Bài kiểm tra đầu vào cho ${name}\n` +
    `Phụ huynh mở liên kết dưới đây cho con làm bài kiểm tra tiếng Anh thích ứng (khoảng ${mins} phút, nhớ bật loa cho phần nghe):\n` +
    `${url}\n\n` +
    `Happy English Club — Adaptive diagnostic check for ${name} (~${mins} mins, please turn on sound for listening):\n` +
    `${url}`
  );
}

export interface DiagnosticTestsPanelProps {
  isAdmin: boolean;
  /** Enrolments/students already loaded in LevelDefenseTab so teachers/admins can pick an existing student easily. */
  knownStudents?: Array<{ studentId: string; name: string; classes: Array<{ id: string; name: string }> }>;
  onOpenBankTab?: () => void;
}

export function DiagnosticTestsPanel({
  isAdmin,
  knownStudents = [],
  onOpenBankTab,
}: DiagnosticTestsPanelProps) {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "review" | "in_progress" | "invited" | "approved">("all");

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [targetKind, setTargetKind] = useState<"prospective" | "existing">(isAdmin ? "prospective" : "existing");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [studentQuery, setStudentQuery] = useState("");
  const [candidateName, setCandidateName] = useState("");
  const [candidateAge, setCandidateAge] = useState("");
  const [schoolGrade, setSchoolGrade] = useState("");
  const [parentContact, setParentContact] = useState("");
  const [welcomeNote, setWelcomeNote] = useState("");
  const [staffNote, setStaffNote] = useState("");
  const [websiteSignupId, setWebsiteSignupId] = useState<string | null>(null);
  const [includeWriting, setIncludeWriting] = useState(true);
  const [startLevelChoice, setStartLevelChoice] = useState<string>("auto");
  const [accessMode, setAccessMode] = useState<"link" | "portal" | "both">("both");

  // Share link modal & review modal
  const [shareItem, setShareItem] = useState<any | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);

  // Pre-fill from Website Sign-ups query params (`?tab=level-defense&sub=diagnostics&candidate=...`)
  useEffect(() => {
    const preCandidate = searchParams.get("candidate");
    if (preCandidate && isAdmin) {
      setTargetKind("prospective");
      setCandidateName(preCandidate);
      setCandidateAge(searchParams.get("age") ?? "");
      setSchoolGrade(searchParams.get("grade") ?? "");
      setParentContact(searchParams.get("contact") ?? "");
      setWebsiteSignupId(searchParams.get("signup"));
      setAccessMode("link");
      setCreateOpen(true);
      const cleaned = new URLSearchParams(searchParams);
      cleaned.delete("candidate");
      cleaned.delete("age");
      cleaned.delete("grade");
      cleaned.delete("contact");
      cleaned.delete("signup");
      setSearchParams(cleaned, { replace: true });
    }
  }, [isAdmin, searchParams, setSearchParams]);

  const queryKey = ["cefr-diagnostics-staff"];
  const firebaseLive = isFirebaseLiveEnabled();
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey,
    queryFn: () => invokeDiagnostic({ action: "staff_list" }),
    refetchInterval: firebaseLive ? 60_000 : 12_000,
    refetchIntervalInBackground: false,
  });

  useEffect(() => {
    if (!firebaseLive) return;
    let lastTs = "";
    return subscribeFirebaseLive<{ updated_at?: string; kind?: string }>(
      "hec_live/defense_monitor/pulse",
      (pulse) => {
        if (pulse?.kind && pulse.kind !== "diagnostic") return;
        const ts = pulse?.updated_at ?? "";
        if (ts && ts !== lastTs) {
          lastTs = ts;
          void qc.invalidateQueries({ queryKey });
        }
      },
    );
  }, [firebaseLive, qc]);

  // Also allow admins to search ALL active HEC students (including brand-new students not enrolled in any class yet!)
  const { data: directoryStudents = [] } = useQuery({
    queryKey: ["diagnostic-all-students", studentQuery],
    enabled: isAdmin && createOpen && targetKind === "existing",
    queryFn: async () => {
      let q = supabase
        .from("students")
        .select("id, full_name, date_of_birth")
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(40);
      if (studentQuery.trim()) {
        q = q.ilike("full_name", `%${studentQuery.trim()}%`);
      }
      const { data: rows } = await q;
      return (rows || []).map((s: any) => ({
        studentId: s.id,
        name: s.full_name ?? "Student",
        classes: knownStudents.find((k) => k.studentId === s.id)?.classes ?? [],
      }));
    },
  });

  const studentChoices = isAdmin && directoryStudents.length > 0 ? directoryStudents : knownStudents;

  const diagnostics: any[] = data?.diagnostics ?? [];
  const bank = data?.bank ?? { ready: true, total_live: 0, draft_count: 0 };
  const activeClasses = data?.active_classes ?? [];
  const reviewItem = useMemo(
    () => (reviewId ? diagnostics.find((d) => d.id === reviewId) ?? null : null),
    [diagnostics, reviewId],
  );

  const refresh = () => {
    void qc.invalidateQueries({ queryKey });
    void qc.invalidateQueries({ queryKey: ["level-defense-admin"] });
    void qc.invalidateQueries({ queryKey: ["cefr-drafts"] });
  };

  const resetForm = () => {
    setCandidateName("");
    setCandidateAge("");
    setSchoolGrade("");
    setParentContact("");
    setWelcomeNote("");
    setStaffNote("");
    setWebsiteSignupId(null);
    setSelectedStudentId("");
    setIncludeWriting(true);
    setStartLevelChoice("auto");
    setAccessMode(targetKind === "prospective" ? "link" : "both");
  };

  const createMutation = useMutation({
    mutationFn: () => {
      const isProspect = targetKind === "prospective";
      return invokeDiagnostic({
        action: "staff_create",
        student_id: isProspect ? null : selectedStudentId,
        website_signup_id: isProspect ? websiteSignupId : null,
        candidate_name: isProspect ? candidateName : undefined,
        candidate_age: candidateAge ? Number(candidateAge) : null,
        school_grade: schoolGrade ? Number(schoolGrade) : null,
        parent_contact: isProspect ? parentContact : null,
        welcome_note: welcomeNote || null,
        staff_note: staffNote || null,
        include_writing: includeWriting,
        start_level: startLevelChoice === "auto" ? null : startLevelChoice,
        access_mode: isProspect ? "link" : accessMode,
      });
    },
    onSuccess: (res) => {
      setCreateOpen(false);
      resetForm();
      refresh();
      if (res?.diagnostic?.invite_token) {
        setShareItem(res.diagnostic);
        toast.success("Diagnostic link ready to share");
      } else {
        toast.success("Diagnostic opened in the student's portal");
      }
    },
    onError: (e: any) => toast.error("Could not create diagnostic", { description: e.message }),
  });

  const regenLink = useMutation({
    mutationFn: (testId: string) => invokeDiagnostic({ action: "staff_regenerate_link", test_id: testId }),
    onSuccess: (res) => {
      refresh();
      if (res?.diagnostic) setShareItem(res.diagnostic);
      toast.success("Issued a fresh 14-day diagnostic link");
    },
    onError: (e: any) => toast.error("Could not issue new link", { description: e.message }),
  });

  const cancelDiag = useMutation({
    mutationFn: (testId: string) => invokeDiagnostic({ action: "staff_cancel", test_id: testId }),
    onSuccess: () => {
      refresh();
      toast.success("Diagnostic cancelled");
    },
    onError: (e: any) => toast.error("Could not cancel diagnostic", { description: e.message }),
  });

  const copyText = async (txt: string, label: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      toast.success(label);
    } catch {
      toast.error("Could not copy automatically — select the text and copy");
    }
  };

  const shown = useMemo(() => {
    return diagnostics.filter((d) => {
      if (d.status === "cancelled" && statusFilter !== "all") return false;
      if (search && !String(d.candidate_name || "").toLowerCase().includes(search.toLowerCase())) return false;
      if (statusFilter === "review") return (d.status === "graded" || d.status === "submitted") && !d.approved_level;
      if (statusFilter === "in_progress") return d.status === "in_progress";
      if (statusFilter === "invited") return d.status === "invited";
      if (statusFilter === "approved") return !!d.approved_level;
      return true;
    });
  }, [diagnostics, search, statusFilter]);

  const waitingReviewCount = diagnostics.filter(
    (d) => (d.status === "graded" || d.status === "submitted") && !d.approved_level,
  ).length;
  const activeCount = diagnostics.filter((d) => d.status === "in_progress").length;

  const statusCell = (d: any) => {
    if (d.approved_level) {
      return (
        <span className="flex flex-col items-start gap-1">
          <ApprovedBadge>{`${d.approved_level} approved`}</ApprovedBadge>
          {d.approved_at ? <span className="text-hec-caption text-hec-ink-soft">{dayLabel(d.approved_at)}</span> : null}
        </span>
      );
    }
    if (d.status === "graded") {
      return (
        <span className="flex flex-col items-start gap-1">
          <AssistantBadge>{`Draft: ${d.result?.level_estimate ?? "?"}`}</AssistantBadge>
          <span className="text-hec-caption text-hec-ink-soft">Ready for teacher placement</span>
        </span>
      );
    }
    if (d.status === "submitted") {
      return (
        <span className="flex flex-col items-start gap-1">
          <StatusBadge tone="brass">Writing ready to band</StatusBadge>
          <span className="text-hec-caption text-hec-ink-soft">
            Receptive measured {d.result?.receptive_level ?? "—"}
          </span>
        </span>
      );
    }
    if (d.status === "in_progress") {
      return (
        <span className="flex flex-col items-start gap-1">
          <StatusBadge tone="brass">
            {d.live_stage_label || (d.phase === "writing" ? "Writing section" : `Question ${(d.answered ?? 0) + 1}`)}
          </StatusBadge>
          <span className="text-hec-caption text-hec-ink-soft">
            {d.answered ?? 0} answered{d.live_focused === false ? " · window away" : ""}
          </span>
        </span>
      );
    }
    if (d.status === "cancelled") {
      return <StatusBadge tone="neutral">Cancelled</StatusBadge>;
    }
    return (
      <span className="flex flex-col items-start gap-1">
        <StatusBadge tone="neutral">Invited · waiting</StatusBadge>
        <span className="text-hec-caption text-hec-ink-soft">
          {d.access_mode === "portal" ? "Student portal" : d.token_active ? "Shareable link active" : "Link expired"}
        </span>
      </span>
    );
  };

  const rowActions = (d: any) => {
    const link = diagnosticLinkOf(d.invite_token);
    const done = d.status === "graded" || d.status === "submitted";
    return (
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {link && d.token_active && !done && (
          <Button
            size="sm"
            variant="outline"
            className="min-h-hec-target gap-1"
            onClick={() => setShareItem(d)}
          >
            <Link2 className="h-3.5 w-3.5" aria-hidden />
            Share link
          </Button>
        )}
        {!done && d.status !== "cancelled" && d.access_mode !== "portal" && !d.token_active && (
          <Button
            size="sm"
            variant="outline"
            className="min-h-hec-target gap-1"
            disabled={regenLink.isPending}
            onClick={() => regenLink.mutate(d.id)}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            New link
          </Button>
        )}
        {(done || d.status === "in_progress") && (
          <Button
            size="sm"
            variant={done && !d.approved_level ? "default" : "outline"}
            className="min-h-hec-target"
            onClick={() => setReviewId(d.id)}
          >
            {done ? (d.approved_level ? "Placement card" : "Review & place") : "Inspect"}
          </Button>
        )}
        {d.status === "invited" && (
          <Button
            size="sm"
            variant="ghost"
            className="min-h-hec-target text-hec-ink-soft"
            disabled={cancelDiag.isPending}
            onClick={() => cancelDiag.mutate(d.id)}
            aria-label={`Cancel diagnostic for ${d.candidate_name}`}
          >
            <XCircle className="h-4 w-4" aria-hidden />
          </Button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Bank readiness guard banner */}
      {!isLoading && !error && !bank.ready && (
        <Surface tone="sunken" padding="md" className="flex flex-col justify-between gap-3 border border-hec-brass/60 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5 text-hec-small">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-hec-brass" aria-hidden />
            <div>
              <p className="font-semibold text-hec-ink">
                Approve starter questions before sending diagnostic links ({bank.total_live}/36 live questions ready)
              </p>
              <p className="text-hec-ink-soft">
                The adaptive diagnostic uses the school&apos;s teacher-reviewed question bank{bank.draft_count ? ` (${bank.draft_count} starter drafts are waiting in Question bank)` : ""}.
              </p>
            </div>
          </div>
          {onOpenBankTab && (
            <Button variant="outline" className="min-h-hec-target shrink-0" onClick={onOpenBankTab}>
              Open Question bank
            </Button>
          )}
        </Surface>
      )}

      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "all", label: "All diagnostics", count: diagnostics.length },
              { key: "review", label: "Ready to place", count: waitingReviewCount },
              { key: "in_progress", label: "Taking test now", count: activeCount },
              { key: "invited", label: "Invited", count: diagnostics.filter((d) => d.status === "invited").length },
              { key: "approved", label: "Placed & approved", count: diagnostics.filter((d) => !!d.approved_level).length },
            ] as const
          ).map((f) => (
            <Button
              key={f.key}
              type="button"
              size="sm"
              variant={statusFilter === f.key ? "default" : "outline"}
              aria-pressed={statusFilter === f.key}
              className="min-h-hec-target gap-1.5"
              onClick={() => setStatusFilter(f.key)}
            >
              <span>{f.label}</span>
              <span className="tabular-nums opacity-75">({f.count})</span>
            </Button>
          ))}
        </div>

        <Button
          className="min-h-hec-target gap-1.5"
          disabled={!bank.ready}
          onClick={() => {
            setTargetKind(isAdmin ? "prospective" : "existing");
            setAccessMode(isAdmin ? "link" : "both");
            setCreateOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden />
          New diagnostic test
        </Button>
      </div>

      <FilterBar
        query={search}
        onQueryChange={setSearch}
        searchLabel="Search candidate or student"
        placeholder="Student name"
        resultCount={isLoading || error ? undefined : shown.length}
        formatResultCount={(n) => (n === 1 ? "1 diagnostic" : `${n} diagnostics`)}
        onReset={search || statusFilter !== "all" ? () => { setSearch(""); setStatusFilter("all"); } : undefined}
      />

      {isLoading ? (
        <SkeletonRows rows={5} avatar={false} label="Loading diagnostic tests" />
      ) : error ? (
        <ErrorState
          title="Diagnostic tests could not be loaded"
          body={(error as Error).message}
          onRetry={() => { void refetch(); }}
          retrying={isFetching}
        />
      ) : diagnostics.length === 0 ? (
        <EmptyState
          kind="none"
          title="No new-student diagnostic tests yet"
          body="Create a 1-time link for a prospective or walk-in student, or open an adaptive diagnostic in a new student's portal to measure their starting CEFR level and match them to active HEC classes."
          action={
            <Button className="min-h-hec-target gap-1.5" disabled={!bank.ready} onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              New diagnostic test
            </Button>
          }
        />
      ) : shown.length === 0 ? (
        <EmptyState
          kind="filtered"
          title="No diagnostic matches"
          body="Try clearing the search or status filter."
          action={
            <Button variant="outline" className="min-h-hec-target" onClick={() => { setSearch(""); setStatusFilter("all"); }}>
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="hidden xl:block">
            <Table caption="New-student adaptive diagnostic tests and class placements">
              <Thead>
                <tr>
                  <Th className="min-w-[13rem] px-3">Student / candidate</Th>
                  <Th className="px-3">Format & warm start</Th>
                  <Th className="px-3">Status & estimate</Th>
                  <Th className="px-3">Suggested / chosen class</Th>
                  <Th className="px-3 text-right">Actions</Th>
                </tr>
              </Thead>
              <Tbody>
                {shown.map((d) => {
                  const chosenCls = d.recommended_class_id
                    ? activeClasses.find((c: any) => c.id === d.recommended_class_id)?.name
                    : null;
                  const topSuggested = d.recommended_classes?.[0]?.name ?? null;
                  return (
                    <Tr key={d.id}>
                      <Td className="px-3">
                        <p className={cn(NAME, "text-hec-small font-semibold text-hec-ink")}>{d.candidate_name}</p>
                        <p className="text-hec-caption text-hec-ink-soft">
                          {d.student
                            ? d.student.classes?.length
                              ? `HEC student · ${d.student.classes.map((c: any) => c.name).join(", ")}`
                              : "HEC student (not in a class yet)"
                            : "Prospective / walk-in"}
                          {d.candidate_age ? ` · Age ${d.candidate_age}` : ""}
                          {d.school_grade ? ` · Grade ${d.school_grade}` : ""}
                        </p>
                      </Td>
                      <Td className="px-3 text-hec-small">
                        <p className="text-hec-ink">{d.include_writing ? "4-skill CAT + Writing" : "4-skill CAT (quick)"}</p>
                        <p className="text-hec-caption text-hec-ink-soft">Starts near {d.start_level}</p>
                      </Td>
                      <Td className="px-3">{statusCell(d)}</Td>
                      <Td className="px-3 text-hec-small">
                        {chosenCls ? (
                          <span className="font-medium text-hec-ink">{chosenCls}</span>
                        ) : topSuggested ? (
                          <span className="text-hec-ink-soft">Top fit: {topSuggested}</span>
                        ) : (
                          <span className="text-hec-ink-soft">—</span>
                        )}
                      </Td>
                      <Td className="px-3 text-right">{rowActions(d)}</Td>
                    </Tr>
                  );
                })}
              </Tbody>
            </Table>
          </div>

          <RowList className="xl:hidden">
            {shown.map((d) => (
              <RowItem
                key={d.id}
                title={d.candidate_name}
                description={d.student ? "HEC student" : "Prospective / walk-in"}
                fields={[
                  { label: "Status", value: statusCell(d) },
                  { label: "Format", value: `${d.include_writing ? "4-skill CAT + Writing" : "4-skill CAT (quick)"} · starts near ${d.start_level}` },
                  ...(d.recommended_classes?.[0]
                    ? [{ label: "Suggested class", value: d.recommended_classes[0].name }]
                    : []),
                ]}
                actions={rowActions(d)}
              />
            ))}
          </RowList>
        </>
      )}

      {/* Create Diagnostic Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New adaptive diagnostic test</DialogTitle>
            <DialogDescription>
              Measures a new student&apos;s starting CEFR level across grammar, vocabulary, reading, listening, and optional short writing using the reviewed Rasch item bank.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 text-hec-small">
            {isAdmin && (
              <div className="flex gap-2" role="group" aria-label="Student type">
                <Button
                  type="button"
                  size="sm"
                  variant={targetKind === "prospective" ? "default" : "outline"}
                  aria-pressed={targetKind === "prospective"}
                  onClick={() => { setTargetKind("prospective"); setAccessMode("link"); }}
                >
                  Prospective / walk-in (shareable link)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={targetKind === "existing" ? "default" : "outline"}
                  aria-pressed={targetKind === "existing"}
                  onClick={() => { setTargetKind("existing"); setAccessMode("both"); }}
                >
                  Student already in HEC
                </Button>
              </div>
            )}

            {targetKind === "prospective" ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <label htmlFor="diag-cand-name" className="block font-medium text-hec-ink">
                    Child&apos;s full name
                  </label>
                  <Input
                    id="diag-cand-name"
                    value={candidateName}
                    onChange={(e) => setCandidateName(e.target.value)}
                    placeholder="e.g. Nguyễn Minh Anh"
                    maxLength={200}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="diag-contact" className="block font-medium text-hec-ink">
                    Parent phone / Zalo / email (optional, staff only)
                  </label>
                  <Input
                    id="diag-contact"
                    value={parentContact}
                    onChange={(e) => setParentContact(e.target.value)}
                    placeholder="e.g. 0912 345 678 (Zalo)"
                    maxLength={300}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {isAdmin && (
                  <div className="space-y-1">
                    <label htmlFor="diag-stu-filter" className="block font-medium text-hec-ink">
                      Filter student directory
                    </label>
                    <Input
                      id="diag-stu-filter"
                      value={studentQuery}
                      onChange={(e) => setStudentQuery(e.target.value)}
                      placeholder="Type a student's name…"
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <span className="block font-medium text-hec-ink">Choose student</span>
                  <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
                    <SelectTrigger aria-label="Choose student">
                      <SelectValue placeholder="Select student…" />
                    </SelectTrigger>
                    <SelectContent>
                      {studentChoices.map((s) => (
                        <SelectItem key={s.studentId} value={s.studentId}>
                          {s.name}{s.classes.length ? ` (${s.classes.map((c) => c.name).join(", ")})` : " (new — no class yet)"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <span className="block font-medium text-hec-ink">How will they open it?</span>
                  <Select value={accessMode} onValueChange={(v: any) => setAccessMode(v)}>
                    <SelectTrigger aria-label="How will they open it?">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="both">Both student portal + shareable 1-time link</SelectItem>
                      <SelectItem value="portal">Student portal only (/student/diagnostic)</SelectItem>
                      <SelectItem value="link">Shareable 1-time link only</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label htmlFor="diag-age" className="block font-medium text-hec-ink">Age (optional)</label>
                <Input
                  id="diag-age"
                  type="number"
                  min={4}
                  max={22}
                  value={candidateAge}
                  onChange={(e) => setCandidateAge(e.target.value)}
                  placeholder="e.g. 10"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="diag-grade" className="block font-medium text-hec-ink">School grade (1–12)</label>
                <Input
                  id="diag-grade"
                  type="number"
                  min={1}
                  max={12}
                  value={schoolGrade}
                  onChange={(e) => setSchoolGrade(e.target.value)}
                  placeholder="e.g. 5"
                />
              </div>
              <div className="col-span-2 space-y-1 sm:col-span-1">
                <span className="block font-medium text-hec-ink">First question level</span>
                <Select value={startLevelChoice} onValueChange={setStartLevelChoice}>
                  <SelectTrigger aria-label="First question level">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {START_LEVELS.map((l) => (
                      <SelectItem key={l} value={l}>
                        {l === "auto" ? `Auto (${previewAutoStartLevel(candidateAge, schoolGrade)})` : l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <p className="text-hec-caption text-hec-ink-soft">
              Only chooses where the first question starts so young learners meet friendly first items — the Rasch score prior is identical for every child.
            </p>

            <div className="flex items-center justify-between gap-3 rounded-hec-md border border-hec-line p-3">
              <div>
                <p className="font-medium text-hec-ink">Include 2 short writing tasks</p>
                <p className="text-hec-caption text-hec-ink-soft">
                  Recommended for full placement. Switch off for a fast 15-minute receptive check or very young beginners.
                </p>
              </div>
              <Switch
                checked={includeWriting}
                onCheckedChange={setIncludeWriting}
                aria-label="Include 2 short writing tasks"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="diag-welcome" className="block font-medium text-hec-ink">
                Greeting shown to the child (optional)
              </label>
              <Input
                id="diag-welcome"
                value={welcomeNote}
                onChange={(e) => setWelcomeNote(e.target.value)}
                placeholder="e.g. Welcome to Happy English Club! Take your time and have fun."
                maxLength={300}
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="diag-staff-note" className="block font-medium text-hec-ink">
                Staff note (optional, never shown to family)
              </label>
              <Textarea
                id="diag-staff-note"
                rows={2}
                value={staffNote}
                onChange={(e) => setStaffNote(e.target.value)}
                placeholder="e.g. Wants Tue/Fri evening slot; studied 1 year at public school"
                maxLength={500}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={
                  createMutation.isPending ||
                  (targetKind === "prospective" ? !candidateName.trim() : !selectedStudentId)
                }
                onClick={() => createMutation.mutate()}
              >
                {createMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                Create diagnostic
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Share 1-Time Link Dialog */}
      <Dialog open={!!shareItem} onOpenChange={(o) => { if (!o) setShareItem(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Diagnostic link for {shareItem?.candidate_name}</DialogTitle>
            <DialogDescription>
              Send this 1-time link via Zalo, WhatsApp, or email — or open it directly on a reception iPad or laptop. Valid for 14 days and locks automatically once submitted.
            </DialogDescription>
          </DialogHeader>
          {shareItem && (() => {
            const url = diagnosticLinkOf(shareItem.invite_token) ?? "";
            const msg = bilingualInviteText(shareItem.candidate_name, url, shareItem.include_writing !== false);
            return (
              <div className="space-y-4 text-hec-small">
                <div className="flex items-center gap-2">
                  <Input readOnly value={url} aria-label="Diagnostic link" className="font-mono text-xs" />
                  <Button
                    variant="outline"
                    className="shrink-0 gap-1.5"
                    onClick={() => { void copyText(url, "Link copied"); }}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden />
                    Copy
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    className="gap-1.5"
                    onClick={() => { void copyText(msg, "Bilingual Zalo / message copied"); }}
                  >
                    <MessageSquare className="h-4 w-4" aria-hidden />
                    Copy bilingual parent message
                  </Button>
                  <Button asChild variant="outline" className="gap-1.5">
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="h-4 w-4" aria-hidden />
                      Open on this device
                    </a>
                  </Button>
                  <Button
                    variant="ghost"
                    className="gap-1.5 text-hec-ink-soft"
                    disabled={regenLink.isPending}
                    onClick={() => regenLink.mutate(shareItem.id)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                    Replace link
                  </Button>
                </div>
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Full Placement Review Dialog */}
      <Dialog open={!!reviewItem} onOpenChange={(o) => { if (!o) setReviewId(null); }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{reviewItem?.candidate_name} · Diagnostic placement</DialogTitle>
            <DialogDescription>
              Staff-only placement report. Nothing reaches the student&apos;s growth chart or family view until approved below.
            </DialogDescription>
          </DialogHeader>
          {reviewItem && (
            <DiagnosticPlacementCard
              diagnostic={reviewItem}
              activeClasses={activeClasses}
              isAdmin={isAdmin}
              invokeDiagnostic={invokeDiagnostic}
              onUpdated={refresh}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
