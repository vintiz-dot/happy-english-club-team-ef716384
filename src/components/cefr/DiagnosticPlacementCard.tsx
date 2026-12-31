/**
 * DiagnosticPlacementCard
 * =======================
 * Staff-only review & placement card for a completed (or in-progress) adaptive
 * new-student diagnostic test:
 *   1. Rasch CAT receptive measurement + skill breakdown + assistant writing band (`CatResultCard`)
 *   2. 1-click writing rubric grading when writing was submitted via an unauthenticated link
 *   3. Suggested active HEC classes ranked by CEFR match, age fit, and open seats
 *   4. Student record linking / 1-click student creation for prospective walk-ins (admins)
 *   5. Teacher/admin approval onto the student's growth chart (`approve_cefr_draft`) + initial working level
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { StatusBadge, Surface } from "@/components/aurelia";
import { ApprovedBadge, AssistantBadge, dayLabel } from "@/components/cefr/levelDefenseLabels";
import { CatResultCard } from "@/components/cefr/CatResultCard";
import {
  PROCTOR_EVENT_META,
  formatEventDetails,
  integrityLevelOf,
  type ProctorEventRecord,
} from "@/lib/levelDefense/proctoring";
import type { RecommendedClass } from "@/lib/levelDefense/classPlacement";
import { toast } from "sonner";
import {
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";

const APPROVABLE_LEVELS = ["Pre-A1", "A1", "A1+", "A2", "A2+", "B1", "B1+", "B2", "B2+", "C1", "C2"];

const TIER_BADGE: Record<RecommendedClass["match_tier"], { label: string; tone: "success" | "brass" | "neutral" }> = {
  best_fit: { label: "Best fit", tone: "success" },
  good_fit: { label: "Good fit", tone: "brass" },
  stretch_or_support: { label: "Adjacent level", tone: "neutral" },
};

export interface DiagnosticPlacementCardProps {
  diagnostic: any;
  activeClasses: Array<{
    id: string;
    name: string;
    curriculum: string | null;
    age_range: string | null;
    teacher_name: string | null;
    enrolled_count: number;
    max_students: number | null;
  }>;
  isAdmin: boolean;
  invokeDiagnostic: (body: Record<string, unknown>) => Promise<any>;
  onUpdated: () => void;
}

export function DiagnosticPlacementCard({
  diagnostic,
  activeClasses,
  isAdmin,
  invokeDiagnostic,
  onUpdated,
}: DiagnosticPlacementCardProps) {
  const result = diagnostic.result;
  const defaultLevel =
    diagnostic.approved_level ||
    result?.level_estimate ||
    result?.receptive_level ||
    "A2";
  const suggestedClasses: RecommendedClass[] = Array.isArray(diagnostic.recommended_classes)
    ? diagnostic.recommended_classes
    : [];
  const defaultClassId =
    diagnostic.recommended_class_id ||
    suggestedClasses[0]?.id ||
    "none";

  const [chosenLevel, setChosenLevel] = useState<string>(defaultLevel);
  const [chosenClassId, setChosenClassId] = useState<string>(defaultClassId);
  const [setWorkingLevel, setSetWorkingLevel] = useState<boolean>(true);
  const [studentSearch, setStudentSearch] = useState<string>(diagnostic.candidate_name || "");
  const [pickStudentId, setPickStudentId] = useState<string>("");
  const [newDob, setNewDob] = useState<string>("");
  const [relinking, setRelinking] = useState<boolean>(false);

  const isTrulyApproved = Boolean(diagnostic.approved_level && diagnostic.draft_status === "approved");
  const showLinkPanel = isAdmin && (!diagnostic.student_id || (relinking && !isTrulyApproved));

  const needsWritingGrade =
    diagnostic.status === "submitted" &&
    Array.isArray(diagnostic.writing_responses) &&
    diagnostic.writing_responses.length > 0;

  // Admin student search for linking or relinking prospective walk-in diagnostics
  const { data: matchingStudents = [] } = useQuery({
    queryKey: ["diagnostic-student-match", studentSearch],
    enabled: showLinkPanel && studentSearch.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id, full_name, date_of_birth, is_active")
        .ilike("full_name", `%${studentSearch.trim()}%`)
        .order("full_name")
        .limit(12);
      if (error) return [];
      return data || [];
    },
  });

  const gradeWriting = useMutation({
    mutationFn: () => invokeDiagnostic({ action: "staff_grade_writing", test_id: diagnostic.id }),
    onSuccess: (d) => {
      const est = d?.diagnostic?.result?.level_estimate;
      if (est) setChosenLevel(est);
      toast.success("Writing banded — placement estimate updated");
      onUpdated();
    },
    onError: (e: any) => toast.error("Could not band writing", { description: e.message }),
  });

  const linkExisting = useMutation({
    mutationFn: (studentId: string) =>
      invokeDiagnostic({ action: "staff_link_student", test_id: diagnostic.id, student_id: studentId }),
    onSuccess: () => {
      setRelinking(false);
      toast.success("Linked diagnostic to student record");
      onUpdated();
    },
    onError: (e: any) => toast.error("Could not link student", { description: e.message }),
  });

  const createAndLink = useMutation({
    mutationFn: () =>
      invokeDiagnostic({
        action: "staff_link_student",
        test_id: diagnostic.id,
        create_student: {
          full_name: diagnostic.candidate_name,
          date_of_birth: newDob || null,
          notes: [
            diagnostic.parent_contact ? `Parent contact: ${diagnostic.parent_contact}` : null,
            diagnostic.staff_note ? `Diagnostic note: ${diagnostic.staff_note}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || null,
        },
      }),
    onSuccess: (res) => {
      setRelinking(false);
      toast.success(
        res?.reused_existing_student
          ? `Linked existing student record for ${diagnostic.candidate_name}`
          : `Created student record for ${diagnostic.candidate_name}`,
      );
      onUpdated();
    },
    onError: (e: any) => toast.error("Could not create student", { description: e.message }),
  });

  const discardDraft = useMutation({
    mutationFn: () => invokeDiagnostic({ action: "staff_discard_draft", test_id: diagnostic.id }),
    onSuccess: () => {
      toast.success("Discarded unapproved CEFR draft");
      onUpdated();
    },
    onError: (e: any) => toast.error("Could not discard draft", { description: e.message }),
  });

  const approvePlacement = useMutation({
    mutationFn: () =>
      invokeDiagnostic({
        action: "staff_approve_placement",
        test_id: diagnostic.id,
        level: chosenLevel,
        recommended_class_id: chosenClassId && chosenClassId !== "none" ? chosenClassId : null,
        set_working_level: setWorkingLevel,
      }),
    onSuccess: () => {
      toast.success(`Approved ${chosenLevel} — published to the student's growth chart`);
      onUpdated();
    },
    onError: (e: any) => toast.error("Could not approve placement", { description: e.message }),
  });

  const events: ProctorEventRecord[] = Array.isArray(diagnostic.proctor_events) ? diagnostic.proctor_events : [];
  const flags = events.filter((e) => PROCTOR_EVENT_META[e.event_type]?.countsAsFlag);
  const away = Number(diagnostic.proctor_away_count ?? 0);
  const pastes = Number(diagnostic.proctor_paste_count ?? 0);
  const totalFlags = Number(diagnostic.proctor_flag_count ?? flags.length);

  return (
    <div className="space-y-4">
      {/* Header metadata summary */}
      <Surface tone="sunken" padding="sm" className="flex flex-wrap items-center justify-between gap-2 text-hec-small">
        <div className="space-y-0.5">
          <p className="font-semibold text-hec-ink">
            {diagnostic.candidate_name}
            {diagnostic.candidate_age ? ` · Age ${diagnostic.candidate_age}` : ""}
            {diagnostic.school_grade ? ` · Grade ${diagnostic.school_grade}` : ""}
          </p>
          <p className="text-hec-caption text-hec-ink-soft">
            Started near {diagnostic.start_level} · {diagnostic.include_writing ? "4-skill CAT + 2 writing tasks" : "4-skill receptive CAT (no writing)"}
            {diagnostic.parent_contact ? ` · Contact: ${diagnostic.parent_contact}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isTrulyApproved ? (
            <ApprovedBadge>{`${diagnostic.approved_level} approved`}</ApprovedBadge>
          ) : diagnostic.draft_status === "discarded" ? (
            <StatusBadge tone="neutral">Draft discarded</StatusBadge>
          ) : result?.level_estimate ? (
            <AssistantBadge>{`Draft estimate: ${result.level_estimate}`}</AssistantBadge>
          ) : null}
        </div>
      </Surface>

      {/* Unbanded writing from public shareable link */}
      {needsWritingGrade && (
        <div className="space-y-3 rounded-hec-md border border-hec-brass/50 bg-hec-sunken p-3.5 text-hec-small">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-hec-ink">Writing submitted via link — ready to band</p>
              <p className="text-hec-caption text-hec-ink-soft">
                Public links never call AI automatically. Band the 2 writing samples below to finalize the overall estimate.
              </p>
            </div>
            <Button
              size="sm"
              className="min-h-hec-target gap-1.5"
              disabled={gradeWriting.isPending}
              onClick={() => gradeWriting.mutate()}
            >
              {gradeWriting.isPending ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
                  Banding writing…
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" aria-hidden />
                  Band writing now
                </>
              )}
            </Button>
          </div>
          <div className="space-y-2">
            {diagnostic.writing_responses.map((w: any, idx: number) => (
              <div key={w.task_id || idx} className="rounded-hec-sm border border-hec-line bg-hec-surface p-2.5 space-y-1">
                <p className="text-hec-caption font-medium text-hec-ink-soft">{w.prompt}</p>
                <p className="whitespace-pre-wrap text-hec-small text-hec-ink">{w.text}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Measured Rasch CAT & Writing Result */}
      {result?.engine === "cat" && <CatResultCard result={result} target={null} />}

      {/* Student's raw writing samples even after banding (so teachers can read the child's exact words!) */}
      {!needsWritingGrade && Array.isArray(diagnostic.writing_responses) && diagnostic.writing_responses.length > 0 && (
        <details className="rounded-hec-md border border-hec-line p-3 text-hec-small">
          <summary className="cursor-pointer font-medium text-hec-ink">
            Read {diagnostic.candidate_name}&apos;s raw writing responses ({diagnostic.writing_responses.length})
          </summary>
          <div className="mt-2.5 space-y-2">
            {diagnostic.writing_responses.map((w: any, idx: number) => (
              <div key={w.task_id || idx} className="rounded-hec-sm border border-hec-line bg-hec-sunken p-2.5 space-y-1">
                <p className="text-hec-caption font-medium text-hec-ink-soft">{w.prompt}</p>
                <p className="whitespace-pre-wrap text-hec-small text-hec-ink">{w.text}</p>
              </div>
            ))}
          </div>
        </details>
      )}

      {/* Suggested Active HEC Classes */}
      {(diagnostic.status === "graded" || diagnostic.status === "submitted") && (
        <div className="space-y-3 rounded-hec-md border border-hec-line p-3.5 text-hec-small">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-hec-ink-soft" aria-hidden />
              <p className="font-semibold text-hec-ink">Suggested active HEC classes</p>
            </div>
            <span className="text-hec-caption text-hec-ink-soft">
              Matched by peer CEFR median, curriculum, age band & open seats
            </span>
          </div>

          {suggestedClasses.length === 0 ? (
            <p className="text-hec-caption text-hec-ink-soft">
              No close active class match found automatically — you can still pick any active class below.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {suggestedClasses.map((c) => {
                const badge = TIER_BADGE[c.match_tier];
                const selected = chosenClassId === c.id;
                const classHref = isAdmin ? `/admin/classes/${c.id}` : `/teacher/classes/${c.id}`;
                return (
                  <div
                    key={c.id}
                    onClick={() => setChosenClassId(c.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setChosenClassId(c.id);
                      }
                    }}
                    className={`cursor-pointer rounded-hec-md border p-3 text-left transition-colors ${
                      selected
                        ? "border-hec-brass bg-hec-sunken"
                        : "border-hec-line bg-hec-surface hover:bg-hec-sunken/60"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-hec-ink">{c.name}</p>
                        <p className="text-hec-caption text-hec-ink-soft">
                          {[c.teacher_name, c.schedule_label].filter(Boolean).join(" · ") || "Active class"}
                        </p>
                      </div>
                      <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>
                    </div>
                    <ul className="mt-2 space-y-0.5 text-hec-caption text-hec-ink-soft">
                      {c.reasons.map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                    <div className="mt-2 flex items-center justify-between pt-1 text-hec-caption">
                      <span className={selected ? "font-semibold text-hec-ink" : "text-hec-ink-soft"}>
                        {selected ? "Selected for placement" : "Click to select"}
                      </span>
                      <Link
                        to={classHref}
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-hec-ink underline underline-offset-2"
                      >
                        Open class <ExternalLink className="h-3 w-3" aria-hidden />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Link, Relink, or Create Student Record */}
      {showLinkPanel && (
        <div className="space-y-3 rounded-hec-md border border-dashed border-hec-ink-faint p-3.5 text-hec-small">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-hec-ink-soft" aria-hidden />
              <div>
                <p className="font-semibold text-hec-ink">
                  {diagnostic.student_id ? "Relink to a different student record" : "Connect to a student record before approving"}
                </p>
                <p className="text-hec-caption text-hec-ink-soft">
                  {diagnostic.student_id
                    ? "Relinking automatically discards any unapproved draft on the previous student and prepares a fresh draft on the selected student."
                    : `${diagnostic.candidate_name} took this diagnostic via a prospective link. Create their student profile in one click or link an existing student so the approved CEFR level lands on their growth chart.`}
                </p>
              </div>
            </div>
            {diagnostic.student_id && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setRelinking(false)}>
                Keep current link
              </Button>
            )}
          </div>

          {!diagnostic.student_id && (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="space-y-1">
                <label className="block text-hec-caption text-hec-ink-soft" htmlFor={`dob-${diagnostic.id}`}>
                  Date of birth (optional, for new record)
                </label>
                <Input
                  id={`dob-${diagnostic.id}`}
                  type="date"
                  value={newDob}
                  onChange={(e) => setNewDob(e.target.value)}
                  className="h-9 w-44"
                />
              </div>
              <Button
                size="sm"
                className="min-h-hec-target gap-1.5"
                disabled={createAndLink.isPending}
                onClick={() => createAndLink.mutate()}
              >
                {createAndLink.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <UserPlus className="h-3.5 w-3.5" aria-hidden />}
                Create &quot;{diagnostic.candidate_name}&quot; & link
              </Button>
            </div>
          )}

          <div className={`${!diagnostic.student_id ? "border-t border-hec-line pt-3 " : ""}space-y-2`}>
            <p className="text-hec-caption font-medium text-hec-ink-soft">
              {diagnostic.student_id ? "Choose student record to relink:" : "Or link to an existing student:"}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Input
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search existing student name…"
                className="h-9 sm:w-60"
              />
              {matchingStudents.length > 0 && (
                <>
                  <Select value={pickStudentId} onValueChange={setPickStudentId}>
                    <SelectTrigger className="h-9 sm:w-64" aria-label="Matching student">
                      <SelectValue placeholder="Choose matching student…" />
                    </SelectTrigger>
                    <SelectContent>
                      {matchingStudents
                        .filter((s: any) => s.id !== diagnostic.student_id)
                        .map((s: any) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.full_name}{s.date_of_birth ? ` (${s.date_of_birth})` : ""}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!pickStudentId || linkExisting.isPending}
                    onClick={() => linkExisting.mutate(pickStudentId)}
                  >
                    {linkExisting.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : "Link student"}
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Teacher / Admin Baseline CEFR Approval */}
      {diagnostic.student_id && (diagnostic.status === "graded" || diagnostic.status === "submitted") && (
        <div className="space-y-3 rounded-hec-md border border-hec-line bg-hec-surface p-3.5 text-hec-small">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-hec-ink">Approve baseline CEFR level & placement</p>
              <p className="text-hec-caption text-hec-ink-soft">
                Publishes the starting level to {diagnostic.student?.full_name || diagnostic.candidate_name}&apos;s growth chart (visible to the student and family).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {isAdmin && !isTrulyApproved && !relinking && (
                <button
                  type="button"
                  onClick={() => setRelinking(true)}
                  className="text-hec-caption font-medium text-hec-ink-soft underline underline-offset-2 hover:text-hec-ink"
                >
                  Change linked student
                </button>
              )}
              <Link
                to={`/students/${diagnostic.student_id}?tab=enrollments`}
                className="inline-flex items-center gap-1 text-hec-caption font-medium text-hec-ink underline underline-offset-2"
              >
                Open student profile & enrolments <ExternalLink className="h-3 w-3" aria-hidden />
              </Link>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <span className="block text-hec-caption font-medium text-hec-ink">Approved starting CEFR level</span>
              <Select value={chosenLevel} onValueChange={setChosenLevel}>
                <SelectTrigger className="min-h-hec-target" aria-label="Approved starting CEFR level">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {APPROVABLE_LEVELS.map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}{l === result?.level_estimate ? " (diagnostic estimate)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <span className="block text-hec-caption font-medium text-hec-ink">Recommended placement class (optional)</span>
              <Select value={chosenClassId} onValueChange={setChosenClassId}>
                <SelectTrigger className="min-h-hec-target" aria-label="Recommended placement class">
                  <SelectValue placeholder="Choose a class…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No class selected yet</SelectItem>
                  {activeClasses.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}{c.curriculum ? ` · ${c.curriculum}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-hec-small text-hec-ink">
            <Checkbox
              checked={setWorkingLevel}
              onCheckedChange={(v) => setSetWorkingLevel(v === true)}
            />
            <span>Also initialize their working level in Defend My Level</span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {isTrulyApproved ? (
              <p className="text-hec-caption text-hec-ink-soft">
                Approved as <b className="text-hec-ink">{diagnostic.approved_level}</b>
                {diagnostic.approved_at ? ` on ${dayLabel(diagnostic.approved_at)}` : ""}.
              </p>
            ) : (
              <span className="text-hec-caption text-hec-ink-soft">
                Nothing is visible to the student or family until you approve.
              </span>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {diagnostic.draft_id && diagnostic.draft_status === "draft" && !isTrulyApproved && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-hec-target"
                  disabled={discardDraft.isPending || approvePlacement.isPending}
                  onClick={() => discardDraft.mutate()}
                >
                  {discardDraft.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                  Discard draft
                </Button>
              )}
              <Button
                className="min-h-hec-target gap-1.5"
                disabled={approvePlacement.isPending || needsWritingGrade}
                onClick={() => approvePlacement.mutate()}
              >
                {approvePlacement.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden />
                )}
                {isTrulyApproved
                  ? `Save placement (${chosenLevel})`
                  : `Approve ${chosenLevel} onto growth chart`}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Proctoring & Integrity summary */}
      {(events.length > 0 || totalFlags > 0 || diagnostic.live_last_seen_at) && (() => {
        const integrity = integrityLevelOf({
          proctor_paste_count: pastes,
          proctor_away_count: away,
          proctor_flag_count: totalFlags,
          live_focused: diagnostic.live_focused,
          status: diagnostic.status === "submitted" ? "graded" : diagnostic.status,
        });
        return (
          <div className="space-y-2 rounded-hec-md border border-hec-line p-3 text-hec-small">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-hec-caption font-medium uppercase tracking-wider text-hec-ink-soft">
                Proctoring & integrity log · staff only
              </p>
              {integrity.level === "clear" ? (
                <StatusBadge tone="success" icon={ShieldCheck}>Integrity: Clear</StatusBadge>
              ) : integrity.level === "watch" ? (
                <StatusBadge tone="brass" icon={ShieldAlert}>Watch ({totalFlags})</StatusBadge>
              ) : (
                <StatusBadge tone="danger" icon={ShieldAlert}>Needs check ({totalFlags})</StatusBadge>
              )}
            </div>
            <p className="text-hec-caption tabular-nums text-hec-ink-soft">
              Window left / minimized: <b className="text-hec-ink">{away}</b> · Paste attempts blocked: <b className="text-hec-ink">{pastes}</b>
            </p>
            {flags.length > 0 && (
              <ul className="divide-y divide-hec-line rounded-hec-sm border border-hec-line bg-hec-sunken/70 px-2.5 py-1 text-hec-caption">
                {flags.slice(0, 8).map((ev) => (
                  <li key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-1">
                    <span className="text-hec-ink">
                      <b>{PROCTOR_EVENT_META[ev.event_type]?.shortLabel ?? ev.event_type}</b>
                      {formatEventDetails(ev) ? ` · ${formatEventDetails(ev)}` : ""}
                    </span>
                    <span className="tabular-nums text-hec-ink-soft">
                      {new Date(ev.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })()}
    </div>
  );
}
