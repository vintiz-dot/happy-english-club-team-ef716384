import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, GraduationCap, ArrowLeft, CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyState, ErrorState, SkeletonRows, StatusBadge, FOCUS, NAME } from "@/components/aurelia";
import { useQueryClient } from "@tanstack/react-query";

interface Student {
  id: string;
  full_name: string;
  avatar_url: string | null;
}

interface GradeOfflineDialogProps {
  homeworkId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function GradeOfflineDialog({ homeworkId, isOpen, onClose, onSuccess }: GradeOfflineDialogProps) {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [grade, setGrade] = useState("");
  const [points, setPoints] = useState("");
  const [feedback, setFeedback] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // A failed read of the class list: said as an error, never as "everyone handed in online".
  const [loadError, setLoadError] = useState<string | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (homeworkId && isOpen) {
      loadStudentsWithoutSubmission();
    }
  }, [homeworkId, isOpen]);

  const loadStudentsWithoutSubmission = async () => {
    if (!homeworkId) return;

    setLoading(true);
    setLoadError(null);
    try {
      // Get homework details including class_id
      const { data: homework, error: hwError } = await supabase
        .from("homeworks")
        .select("class_id")
        .eq("id", homeworkId)
        .single();

      if (hwError) throw hwError;

      // Get all enrolled students in the class
      const { data: enrollments, error: enrollError } = await supabase
        .from("enrollments")
        .select("student_id, students(id, full_name, avatar_url)")
        .eq("class_id", homework.class_id)
        .is("end_date", null);

      if (enrollError) throw enrollError;

      // Get all students who have submitted
      const { data: submissions, error: subError } = await supabase
        .from("homework_submissions")
        .select("student_id")
        .eq("homework_id", homeworkId);

      if (subError) throw subError;

      const submittedStudentIds = new Set(submissions?.map((s) => s.student_id) || []);

      // Deduplicate by student_id and filter out already-submitted
      const seen = new Set<string>();
      const studentsWithoutSubmission: Student[] = [];
      for (const e of enrollments || []) {
        const s = e.students as unknown as Student | null;
        if (s && !submittedStudentIds.has(s.id) && !seen.has(s.id)) {
          seen.add(s.id);
          studentsWithoutSubmission.push(s);
        }
      }

      setStudents(studentsWithoutSubmission);
    } catch (error: any) {
      setLoadError(error?.message || "The class list could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitGrade = async () => {
    if (!selectedStudent || !homeworkId) {
      toast({
        title: "Missing information",
        description: "Please select a student",
        variant: "destructive",
      });
      return;
    }

    if (!grade) {
      setGradeError("Enter a grade first.");
      return;
    }
    setGradeError(null);

    setSubmitting(true);
    try {
      // Create or update homework submission with grade
      const { error: submissionError } = await supabase.from("homework_submissions").upsert({
        homework_id: homeworkId,
        student_id: selectedStudent.id,
        status: "graded",
        grade: grade,
        teacher_feedback: feedback || null,
        graded_at: new Date().toISOString(),
        submission_text: "Graded offline",
      });

      if (submissionError) throw submissionError;

      // Update student points if provided
      const pointsValue = Number(points);
      if (Number.isFinite(pointsValue) && pointsValue >= -100 && pointsValue <= 100) {

        // One award per child per homework, through the one function
        // that knows that (20261023090000). This used to be a blind
        // insert, here and in two other components, so correcting a
        // grade from 6 to 8 left the child holding both. The function
        // also resolves the class and the due-date month, which all
        // three copies were doing for themselves.
        const { error: pointsError } = await supabase.rpc("award_homework_points", {
          p_student: selectedStudent.id,
          p_homework: homeworkId,
          p_points: pointsValue,
          p_grade: grade,
        });

        if (pointsError) throw pointsError;
      }

      toast({
        title: "Grade saved",
        description: `Grade saved for ${selectedStudent.full_name}`,
      });

      // Invalidate leaderboard queries to refresh the UI
      queryClient.invalidateQueries({ queryKey: ["class-board"] });
      queryClient.invalidateQueries({ queryKey: ["monthly-leader"] });

      // Reset form and reload students
      setSelectedStudent(null);
      setGrade("");
      setPoints("");
      setFeedback("");
      loadStudentsWithoutSubmission();
      onSuccess();
    } catch (error: any) {
      toast({
        title: "The grade was not saved",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setGradeError(null);
    setSelectedStudent(null);
    setGrade("");
    setPoints("");
    setFeedback("");
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="flex max-h-[85dvh] w-[calc(100vw-2rem)] max-w-lg flex-col overflow-hidden p-0">
        {/* ---- HEADER ---- */}
        <div className="shrink-0 border-b border-hec-line px-4 pb-3 pt-6 sm:px-6">
          <DialogHeader>
            {selectedStudent ? (
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="min-h-hec-target min-w-hec-target shrink-0 p-0"
                  onClick={() => setSelectedStudent(null)}
                  aria-label="Back to the list of students"
                >
                  <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                </Button>
                <div className="min-w-0 flex-1">
                  <DialogTitle>Grade work handed in on paper</DialogTitle>
                  <DialogDescription className={NAME}>{selectedStudent.full_name}</DialogDescription>
                </div>
              </div>
            ) : (
              <>
                <DialogTitle>Grade work handed in on paper</DialogTitle>
                <DialogDescription>Children in the class with nothing handed in through the app.</DialogDescription>
              </>
            )}
          </DialogHeader>
        </div>

        {/* ---- SCROLLABLE CONTENT ---- */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6">
          {loading ? (
            <SkeletonRows rows={4} avatar figure={false} label="Loading the class" />
          ) : loadError ? (
            <ErrorState
              title="The class list could not be loaded"
              body={`Nothing was changed. ${loadError}`}
              onRetry={() => void loadStudentsWithoutSubmission()}
              retrying={loading}
            />
          ) : students.length === 0 ? (
            <EmptyState
              compact
              kind="none"
              title="Everyone has handed in through the app"
              body="Every child in the class has a submission for this homework. Grade them under Grade."
            />
          ) : !selectedStudent ? (
            /* ===== STUDENT PICKER ===== */
            <div className="space-y-2">
              <p className="text-hec-small font-semibold text-hec-ink">Choose a child</p>
              <ul className="space-y-2">
                {students.map((student) => (
                  <li key={student.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setGradeError(null);
                        setSelectedStudent(student);
                      }}
                      className={cn(
                        "flex min-h-hec-target w-full items-start gap-3 rounded-hec-md border border-hec-line bg-hec-surface p-3 text-left transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken/60",
                        FOCUS,
                      )}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-hec-sunken">
                        <GraduationCap className="h-5 w-5 text-hec-ink-soft" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 space-y-1">
                        <span className={cn(NAME, "block text-hec-body font-medium text-hec-ink")}>{student.full_name}</span>
                        <StatusBadge tone="neutral">Nothing handed in</StatusBadge>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            /* ===== GRADING FORM ===== */
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="offline-grade" className="text-hec-small font-medium text-hec-ink">Grade (required)</Label>
                <Input
                  id="offline-grade"
                  autoFocus
                  value={grade}
                  onChange={(e) => {
                    setGrade(e.target.value);
                    if (gradeError) setGradeError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      if (!submitting) void handleSubmitGrade();
                    }
                  }}
                  placeholder="e.g. A, B+, 95/100"
                  aria-invalid={gradeError ? true : undefined}
                  aria-describedby={gradeError ? "offline-grade-error" : undefined}
                  className="text-hec-body"
                />
                {gradeError ? (
                  <p id="offline-grade-error" className="flex items-center gap-1 text-hec-caption text-hec-danger">
                    <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {gradeError}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="offline-points" className="text-hec-small font-medium text-hec-ink">Points (-100 to 100)</Label>
                <Input
                  id="offline-points"
                  type="number"
                  inputMode="numeric"
                  min="-100"
                  max="100"
                  value={points}
                  onChange={(e) => setPoints(e.target.value)}
                  placeholder="Optional leaderboard points"
                  className="text-hec-body"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="offline-feedback" className="text-hec-small font-medium text-hec-ink">Feedback for the child (optional)</Label>
                <Textarea
                  id="offline-feedback"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Optional feedback for the student..."
                  rows={3}
                  className="text-hec-body"
                />
              </div>

              <div className="flex flex-col gap-2 pb-1 pt-2 sm:flex-row">
                <Button onClick={handleSubmitGrade} disabled={submitting} className="min-h-hec-target w-full sm:flex-1">
                  {submitting ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : null}
                  {submitting ? "Saving..." : "Save grade"}
                </Button>
                <Button onClick={() => setSelectedStudent(null)} variant="outline" disabled={submitting} className="min-h-hec-target w-full sm:w-auto">
                  Back to the class
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
