import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { heldRefusedText } from "@/lib/lessonPayGuard";
import { Calendar, Save, Users } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/aurelia";
import { editsAfterSave, moneyErrorText, needsMoneyDialog } from "@/lib/moneyGuard";
import { useMoneyChange } from "@/components/admin/money-guard/useMoneyChange";
import { MoneyGuardDialog } from "@/components/admin/money-guard/MoneyGuardDialog";
import { useAttendanceProof } from "@/hooks/useAttendanceProof";
import { ProofLock } from "@/components/attendance/ProofLock";
import { nextStatus, proofRefusalFromBody, refusedBatchText, refusedStudentIds } from "@/lib/attendanceProof";

interface PastAttendanceEditorProps {
  classId: string;
}

// One lesson's rows. Its own component so each lesson asks for its own proof (a hook per lesson).
function LessonRegister({ sessionId, rows, edits, colorFor, onToggle }: {
  sessionId: string;
  rows: any[];
  edits?: Record<string, string>;
  colorFor: (status: string) => string;
  onToggle: (studentId: string, currentStatus: string, locked: boolean) => void;
}) {
  const proof = useAttendanceProof(sessionId);
  return (
    <div className="space-y-2">
      {rows.map((att: any) => {
        const currentStatus = edits?.[att.student_id] || att.status;
        const reason = proof.reason(att.student_id);
        return (
          <div
            key={att.id}
            className="flex min-h-hec-target items-start justify-between gap-3 rounded-hec-md border border-hec-line bg-hec-surface px-4 py-2"
          >
            <span className="min-w-0 flex-1 self-center whitespace-normal break-words hyphens-none text-hec-body font-medium text-hec-ink">{att.students?.full_name}</span>
            {reason && <ProofLock reason={reason} />}
            {/* Was a clickable badge (not reachable by keyboard); same handler. */}
            <button
              type="button"
              className={cn(
                "inline-flex min-h-hec-target min-w-hec-target shrink-0 items-center justify-center rounded-full border px-4 text-hec-caption font-medium transition-colors duration-hec-1 ease-hec focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring",
                colorFor(currentStatus),
              )}
              onClick={() => onToggle(att.student_id, currentStatus, !!reason)}
            >
              {currentStatus}
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function PastAttendanceEditor({ classId }: PastAttendanceEditorProps) {
  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), "yyyy-MM"));
  const [attendance, setAttendance] = useState<Record<string, Record<string, string>>>({});
  const queryClient = useQueryClient();

  const { data: sessions, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["past-attendance-sessions", classId, selectedMonth],
    queryFn: async () => {
      const startDate = `${selectedMonth}-01`;
      const monthEnd = new Date(Date.UTC(Number(selectedMonth.slice(0, 4)), Number(selectedMonth.slice(5, 7)), 0))
        .toISOString()
        .slice(0, 10);

      const { data, error } = await supabase
        .from("sessions")
        .select(
          `
          id,
          date,
          start_time,
          end_time,
          status,
          attendance (
            id,
            student_id,
            status,
            students (id, full_name)
          )
        `,
        )
        .eq("class_id", classId)
        .gte("date", startDate)
        .lte("date", monthEnd)
        .order("date", { ascending: false });

      if (error) throw error;
      return data || [];
    },
  });

  // D4 step 1b: one mark-attendance call per lesson (a batch). A lesson more
  // than a week old in a billed month answers 409 with the server's preview;
  // the money guard dialog then asks for the reason and confirms through
  // money_change_checked. Nothing here decides which changes need that.
  const guard = useMoneyChange((result) => {
    // The lesson whose dialog was confirmed is saved now: its edits leave the screen.
    if (result?.target_id) setAttendance((prev) => editsAfterSave(prev, [String(result.target_id)]));
    queryClient.invalidateQueries({ queryKey: ["past-attendance-sessions", classId, selectedMonth] });
    toast.success("Attendance updated, with your reason");
  });

  const readBody = async (error: any): Promise<any> => {
    try {
      const ctx = error?.context;
      const src = typeof ctx?.clone === "function" ? ctx.clone() : ctx;
      return (await src?.json?.()) ?? null;
    } catch {
      return null;
    }
  };

  const saveAttendanceMutation = useMutation({
    mutationFn: async ({ sessionId, marks }: { sessionId: string; marks: Array<{ studentId: string; status: string }> }) => {
      const { data, error } = await supabase.functions.invoke("mark-attendance", {
        body: { sessionId, batch: marks },
      });
      if (!error) {
        // D4 step 3A (review N-2): the marks are saved; a refused Held flip is said.
        const notHeld = heldRefusedText(data);
        if (notHeld) toast.warning(notHeld);
        const nameOf = (id: string) =>
          (sessions ?? []).flatMap((ss: any) => ss.attendance ?? []).find((a: any) => a.student_id === id)?.students?.full_name;
        const kept = refusedBatchText(data, nameOf);
        if (kept) toast.warning(kept);
        return { saved: true };
      }
      const body = await readBody(error);
      const proofText = proofRefusalFromBody(body);
      if (proofText) throw Object.assign(new Error(proofText), { proofRefusal: true });
      if (needsMoneyDialog(body)) {
        // Children the function left out because of proof are not sent again through the reason dialog.
        const left = new Set(refusedStudentIds(body));
        const sent = marks.filter((m) => !left.has(m.studentId));
        guard.open(
          { entity: "attendance", op: "set_marks",
            args: { session_id: sessionId, marks: sent.map((m) => ({ student_id: m.studentId, status: m.status })) } },
          body.preview,
        );
        return { saved: false, dialog: true };
      }
      throw new Error(moneyErrorText(body?.code, body?.kind, body?.error ?? error.message));
    },
    onSuccess: (r) => {
      if (r?.saved) {
        queryClient.invalidateQueries({ queryKey: ["past-attendance-sessions", classId, selectedMonth] });
      }
    },
    onError: (error: any, vars) => {
      toast.error(error.message || "Failed to update attendance");
      // A proof refusal: that lesson's unsaved edits go, so it shows the saved marks. Any other error keeps every edit.
      if (error?.proofRefusal) setAttendance((prev) => editsAfterSave(prev, [vars.sessionId]));
      queryClient.invalidateQueries({ queryKey: ["past-attendance-sessions", classId, selectedMonth] });
      queryClient.invalidateQueries({ queryKey: ["attendance-proof"] });
    },
  });

  const handleSaveAll = async () => {
    try {
      const saved: string[] = [];
      let paused = false;
      for (const [sessionId, studentStatuses] of Object.entries(attendance)) {
        const marks = Object.entries(studentStatuses).map(([studentId, status]) => ({ studentId, status }));
        // One lesson at a time: a lesson that needs a reason opens the dialog
        // for that lesson; the edits of the other lessons stay on screen.
        const r = await saveAttendanceMutation.mutateAsync({ sessionId, marks });
        if (r?.saved) saved.push(sessionId);
        if (r?.dialog) { paused = true; break; }   // its edits stay until the dialog is confirmed
      }
      setAttendance((prev) => editsAfterSave(prev, saved));
      if (!paused) toast.success("All attendance saved");
    } catch (error) {
      console.error("Error saving attendance:", error);
    }
  };

  const toggleAttendance = (sessionId: string, studentId: string, currentStatus: string, locked = false) => {
    const next = nextStatus(currentStatus, locked);

    setAttendance((prev) => ({
      ...prev,
      [sessionId]: {
        ...prev[sessionId],
        [studentId]: next,
      },
    }));
  };

  // DESIGN_SYSTEM s.14: present is leaf, absent is red, excused is neutral.
  const attendanceColor = (status: string) => {
    const colors: Record<string, string> = {
      Present: "border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf hover:bg-hec-leaf-tint/70",
      Absent: "border-hec-danger/30 bg-hec-danger-tint text-hec-danger hover:bg-hec-danger-tint/70",
      Excused: "border-hec-line bg-hec-sunken text-hec-ink-soft hover:bg-hec-line",
    };
    return colors[status] || "border-hec-line bg-hec-sunken text-hec-ink-soft";
  };

  const hasChanges = Object.keys(attendance).length > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          Past Attendance Editor
        </CardTitle>
        <CardDescription>View and edit past attendance records for this class</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="month-select">Select Month</Label>
          <div className="flex flex-wrap gap-2">
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger id="month-select" className="min-w-0 flex-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: 12 }, (_, i) => {
                  const date = new Date();
                  date.setMonth(date.getMonth() - i);
                  const monthValue = format(date, "yyyy-MM");
                  return (
                    <SelectItem key={monthValue} value={monthValue}>
                      {format(date, "MMMM yyyy")}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            {hasChanges && (
              <Button onClick={handleSaveAll} disabled={saveAttendanceMutation.isPending}>
                <Save className="h-4 w-4 mr-2" />
                {saveAttendanceMutation.isPending ? "Saving..." : "Save All"}
              </Button>
            )}
          </div>
        </div>

        {isLoading ? (
          <SkeletonRows rows={4} figure={false} label="Loading the lessons of this month" />
        ) : isError ? (
          <ErrorState
            title="The lessons of this month could not be loaded"
            body="This is not an empty month: the register did not arrive. Nothing was changed."
            onRetry={() => {
              void refetch();
            }}
            retrying={isFetching}
          />
        ) : sessions && sessions.length > 0 ? (
          <div className="space-y-6">
            {sessions.map((session: any) => (
              <section key={session.id} className="space-y-3 border-t border-hec-line pt-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 shrink-0 text-hec-ink-soft" />
                        <p className="text-hec-body font-medium text-hec-ink">{format(new Date(session.date), "EEEE, MMM d, yyyy")}</p>
                      </div>
                      <p className="text-hec-small tabular-nums text-hec-ink-soft">
                        {session.start_time?.slice(0, 5)} - {session.end_time?.slice(0, 5)}
                      </p>
                    </div>
                    <Badge variant={session.status === "Held" ? "success" : "secondary"} className="shrink-0">{session.status}</Badge>
                  </div>
                </div>
                <div>
                  {session.attendance && session.attendance.length > 0 ? (
                    <LessonRegister
                      sessionId={session.id}
                      rows={session.attendance}
                      edits={attendance[session.id]}
                      colorFor={attendanceColor}
                      onToggle={(studentId, currentStatus, locked) => toggleAttendance(session.id, studentId, currentStatus, locked)}
                    />
                  ) : (
                    <p className="text-hec-small text-hec-ink-soft">No attendance records</p>
                  )}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <EmptyState kind="none" compact title="No sessions found for this month" body="Pick another month, or generate this month's sessions from the Schedule." />
        )}
      </CardContent>
      <MoneyGuardDialog
        guard={guard}
        names={Object.fromEntries(
          (sessions ?? []).flatMap((ss: any) => (ss.attendance ?? []).map((a: any) => [a.student_id, a.students?.full_name ?? "A child"])),
        )}
      />
    </Card>
  );
}
