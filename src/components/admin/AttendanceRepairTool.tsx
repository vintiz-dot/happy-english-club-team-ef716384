import { useState, useEffect } from "react";
import { proofRefusalFromBody } from "@/lib/attendanceProof";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { EmptyState, ErrorState, RowItem, RowList, Table, Tbody, Td, Th, Thead, Tr } from "@/components/aurelia";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { moneyErrorText, needsMoneyDialog } from "@/lib/moneyGuard";
import { useMoneyChange } from "@/components/admin/money-guard/useMoneyChange";
import { MoneyGuardDialog } from "@/components/admin/money-guard/MoneyGuardDialog";

interface Student {
  id: string;
  full_name: string;
}

interface Enrollment {
  class_id: string;
  classes: {
    name: string;
  };
}

/** A YYYY-MM-DD day in the house short form ("27 Nov 2026"); anything else is shown as it is. */
const dayLabel = (day: string) => {
  if (!/^\d{4}-\d{2}-\d{2}/.test(day)) return day;
  const d = new Date(`${day.slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export function AttendanceRepairTool() {
  const [students, setStudents] = useState<Student[]>([]);
  const [selectedStudent, setSelectedStudent] = useState("");
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [selectedClass, setSelectedClass] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [defaultStatus, setDefaultStatus] = useState<"Present" | "Absent" | "Excused">("Present");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<any>(null);
  const [failure, setFailure] = useState<{ text: string; proof: boolean } | null>(null);
  const [studentsFailed, setStudentsFailed] = useState(false);
  const [studentsRetrying, setStudentsRetrying] = useState(false);

  useEffect(() => {
    loadStudents();
  }, []);

  useEffect(() => {
    if (selectedStudent) {
      loadEnrollments();
    } else {
      setEnrollments([]);
      setSelectedClass("");
    }
  }, [selectedStudent]);

  const loadStudents = async () => {
    // The failure stays on screen while the retry runs, and its button says it is trying (review R2, interface 3).
    setStudentsRetrying(true);
    const { data, error } = await supabase
      .from("students")
      .select("id, full_name")
      .eq("is_active", true)
      .order("full_name");

    // A failed read must not look like "no students": it is said, with a retry.
    setStudentsFailed(!!error);
    setStudentsRetrying(false);
    if (data) setStudents(data);
  };

  const loadEnrollments = async () => {
    const { data } = await supabase
      .from("enrollments")
      .select("class_id, classes(name)")
      .eq("student_id", selectedStudent);
    
    if (data) setEnrollments(data as any);
  };

  // D4 step 1b (G-12): "Preview" only reads (it used to write the rows
  // straight away). "Repair Attendance" writes through the checked path on
  // the admin's own JWT; when old billed months are reached the server
  // answers 409 with its preview and the money guard dialog asks for a reason.
  const guard = useMoneyChange((result) => {
    toast.success(`Repaired ${result?.written ?? 0} attendance records`);
    setPreview(null);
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

  const callRepair = async (previewOnly: boolean) => {
    if (!selectedStudent || !selectedClass || !startDate || !endDate) {
      toast.error("Please fill all fields");
      return;
    }

    setLoading(true);
    setFailure(null);
    try {
      const { data, error } = await supabase.functions.invoke("repair-attendance", {
        body: {
          studentId: selectedStudent,
          classId: selectedClass,
          startDate,
          endDate,
          defaultStatus,
          preview: previewOnly,
        },
      });

      if (error) {
        const body = await readBody(error);
        if (!previewOnly && needsMoneyDialog(body)) {
          guard.open(
            { entity: "attendance", op: "repair",
              args: { student_id: selectedStudent, class_id: selectedClass, from: startDate, to: endDate, status: defaultStatus } },
            body.preview,
          );
          return;
        }
        const proofText = proofRefusalFromBody(body);
        if (proofText) { const pe: any = new Error(proofText); pe.proof = true; throw pe; }
        throw new Error(moneyErrorText(body?.code, body?.kind, body?.error ?? body?.message ?? error.message));
      }

      if (previewOnly) {
        setPreview(data);
        toast.success(`Found ${data.sessions?.length || 0} missing attendance records`);
      } else {
        setPreview(null);
        toast.success(data.message || `Repaired ${data.inserted || 0} attendance records`);
      }
    } catch (error: any) {
      toast.error(error.message || "Failed to repair attendance");
      setFailure({ text: error.message || "Failed to repair attendance", proof: !!error.proof });
      if (previewOnly) setPreview(null);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setPreview(null);
    setSelectedStudent("");
    setSelectedClass("");
    setStartDate("");
    setEndDate("");
    setDefaultStatus("Present");
  };

  const sessions: any[] = preview?.sessions ?? [];
  const [confirmOpen, setConfirmOpen] = useState(false);
  const inputsReady = !!selectedStudent && !!selectedClass && !!startDate && !!endDate;
  // Changing anything after a dry run makes the dry run out of date: it is dropped, so
  // the repair below always applies exactly what the dry run listed.
  const changed = (fn: () => void) => { fn(); if (preview) setPreview(null); };
  const studentName = students.find((s) => s.id === selectedStudent)?.full_name ?? "this child";
  const className = enrollments.find((e) => e.class_id === selectedClass)?.classes?.name ?? "the class";

  return (
    <div className="space-y-5">
      <p className="text-hec-small text-hec-ink-soft">
        Adds the missing attendance marks for one child in one class and date range, as {defaultStatus}.
        It never changes a mark that already exists. Run the dry run first: it only reads and lists what would be written.
      </p>

      {studentsFailed && (
        <ErrorState
          title="The list of children could not be loaded"
          body="Nothing was changed. Try again before choosing a child."
          onRetry={() => { void loadStudents(); }}
          retrying={studentsRetrying}
        />
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="ar-student">Student</Label>
          {/* A new child means a new list of classes: the old class choice is dropped (R1 Minor 8). */}
          <Select value={selectedStudent} onValueChange={(v) => changed(() => { setSelectedStudent(v); setSelectedClass(""); })}>
            <SelectTrigger id="ar-student">
              <SelectValue placeholder="Select student" />
            </SelectTrigger>
            <SelectContent>
              {students.map((student) => (
                <SelectItem key={student.id} value={student.id}>
                  {student.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="ar-class">Class</Label>
          <Select
            value={selectedClass}
            onValueChange={(v) => changed(() => setSelectedClass(v))}
            disabled={!selectedStudent}
          >
            <SelectTrigger id="ar-class">
              <SelectValue placeholder="Select class" />
            </SelectTrigger>
            <SelectContent>
              {enrollments.map((enrollment) => (
                <SelectItem key={enrollment.class_id} value={enrollment.class_id}>
                  {enrollment.classes.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="ar-start">Start date</Label>
          <Input
            id="ar-start"
            type="date"
            value={startDate}
            onChange={(e) => changed(() => setStartDate(e.target.value))}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="ar-end">End date</Label>
          <Input
            id="ar-end"
            type="date"
            value={endDate}
            onChange={(e) => changed(() => setEndDate(e.target.value))}
          />
        </div>

        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="ar-status">Status to write for each missing mark</Label>
          <Select value={defaultStatus} onValueChange={(v: any) => changed(() => setDefaultStatus(v))}>
            <SelectTrigger id="ar-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Present">Present</SelectItem>
              <SelectItem value="Absent">Absent</SelectItem>
              <SelectItem value="Excused">Excused</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {failure && (
        <div role="alert" className="rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-4 text-hec-small">
          <p className="font-medium text-hec-danger">
            {failure.proof ? "Refused: the register shows this child was in the room" : "The repair did not run"}
          </p>
          <p className="mt-1 text-hec-ink">{failure.text}</p>
          {failure.proof && (
            <p className="mt-1 text-hec-ink-soft">
              Nothing was written. To mark such a child absent, remove the mistaken points award for that lesson first.
            </p>
          )}
        </div>
      )}

      {preview && (
        <div className="space-y-3" role="status">
          <h3 className="text-hec-h3 text-hec-ink">Dry run result</h3>
          <p className="text-hec-body text-hec-ink">
            {preview.message ?? `${sessions.length} missing mark${sessions.length === 1 ? "" : "s"} found.`}
          </p>
          {sessions.length > 0 ? (
            <>
              <div className="hidden sm:block">
                <Table caption={`Marks that would be written for ${studentName} in ${className}`}>
                  <Thead>
                    <tr>
                      <Th>Lesson date</Th>
                      <Th>Mark that would be written</Th>
                    </tr>
                  </Thead>
                  <Tbody>
                    {sessions.map((s: any, i: number) => (
                      <Tr key={i}>
                        <Td className="whitespace-nowrap tabular-nums">{dayLabel(String(s.date))}</Td>
                        <Td>{s.status}</Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </div>
              <RowList className="sm:hidden">
                {sessions.map((s: any, i: number) => (
                  <RowItem key={i} title={dayLabel(String(s.date))} description={`Would be marked ${s.status}`} />
                ))}
              </RowList>
            </>
          ) : (
            <EmptyState kind="none" compact title="Nothing to repair" body="Every held lesson in this range already has a mark." />
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {!preview ? (
          <Button onClick={() => callRepair(true)} disabled={loading || !inputsReady}>
            {loading ? "Running the dry run..." : "Run the dry run"}
          </Button>
        ) : (
          <>
            {sessions.length > 0 && (
              <Button onClick={() => setConfirmOpen(true)} disabled={loading}>
                {loading ? "Repairing..." : `Write ${sessions.length} mark${sessions.length === 1 ? "" : "s"}`}
              </Button>
            )}
            <Button variant="outline" onClick={() => callRepair(true)} disabled={loading}>Run the dry run again</Button>
          </>
        )}
        <Button onClick={handleReset} variant="ghost">
          Clear the form
        </Button>
      </div>

      <ConfirmDestructiveDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Write ${sessions.length} attendance mark${sessions.length === 1 ? "" : "s"}?`}
        description={`${studentName}, ${className}, ${dayLabel(startDate)} to ${dayLabel(endDate)}: each lesson with no mark is marked ${defaultStatus}. The dry run listed ${sessions.length}; the server checks again when you confirm, so if the register changed since, it writes what is missing then. Billed months may ask for a reason next. Marks that already exist are not changed.`}
        keepLabel="Do not write them"
        actionLabel={`Write ${sessions.length} mark${sessions.length === 1 ? "" : "s"}`}
        busyLabel="Writing..."
        onConfirm={() => callRepair(false)}
      />
      <MoneyGuardDialog
        guard={guard}
        names={Object.fromEntries(students.map((st) => [st.id, st.full_name]))}
      />
    </div>
  );
}
