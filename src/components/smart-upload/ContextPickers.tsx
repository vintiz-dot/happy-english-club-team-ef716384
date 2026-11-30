import type { ReactNode } from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { ErrorState, Section } from "@/components/aurelia";
import type { ClassOption, StudentOption } from "./types";

interface ContextPickersProps {
  classId: string;
  setClassId: (id: string) => void;
  studentId: string;
  setStudentId: (id: string) => void;
  classesLoading: boolean;
  classesFailed?: boolean;
  onRetryClasses?: () => void;
  classes: ClassOption[];
  students: StudentOption[];
  /** Why the class is already chosen (a lesson link), said under the picker; null when the teacher chose it. */
  classHint?: string | null;
  /** A link that could not be used, said above the pickers (the page's note). */
  notice?: ReactNode;
}

/** Step 1: the class and the child (presentational: the page owns the state). */
export function ContextPickers({
  classId, setClassId, studentId, setStudentId, classesLoading, classesFailed, onRetryClasses, classes, students,
  classHint = null, notice = null,
}: ContextPickersProps) {
  return (
    <Section
      as="h2"
      size="md"
      divided={false}
      title="1. Choose the class and the child"
      description="Every photo you add below is filed under this class."
    >
      {notice ? <div className="mb-4">{notice}</div> : null}
      {classesFailed ? (
        <ErrorState
          title="Your classes could not be loaded"
          body="Nothing was changed. This is not the same as having no classes."
          onRetry={onRetryClasses}
        />
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="min-w-0 space-y-2">
            <Label htmlFor="smart-upload-class">Class (required)</Label>
            <Select
              value={classId}
              onValueChange={(v) => { setClassId(v); setStudentId(""); }}
              disabled={classesLoading || classes.length === 0}
            >
              <SelectTrigger id="smart-upload-class" aria-describedby={classHint ? "smart-upload-class-hint" : undefined}>
                <SelectValue placeholder={classesLoading ? "Loading your classes" : "Select a class"} />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
            {classHint ? (
              <p id="smart-upload-class-hint" className="text-hec-small text-hec-ink-soft">
                {classHint} Change it if the photos are from another class.
              </p>
            ) : null}
            {/* An empty picker can be legitimate (not assigned to any class), and an unexplained
                dead dropdown reads as a broken page. */}
            {!classesLoading && classes.length === 0 && (
              <p className="text-hec-small text-hec-ink-soft">
                You are not assigned to any classes at the moment, so there is nothing to
                upload against. Ask an admin to put you on a class.
              </p>
            )}
          </div>
          <div className="min-w-0 space-y-2">
            <Label htmlFor="smart-upload-student">Child (needed for vocabulary pages)</Label>
            <Select value={studentId} onValueChange={setStudentId} disabled={!classId}>
              <SelectTrigger id="smart-upload-student"><SelectValue placeholder={classId ? "Find the name on the page" : "Choose a class first"} /></SelectTrigger>
              <SelectContent>
                {students.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    <span className="flex flex-wrap items-center gap-x-2">
                      {s.full_name}
                      {!s.linked_user_id && (
                        <span className="text-hec-caption text-hec-ink-soft">no app login yet</span>
                      )}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-hec-small text-hec-ink-soft">
              For student work you can leave this empty: the assistant looks for the name on the page and you check it before approving.
            </p>
            {studentId && !students.find((s) => s.id === studentId)?.linked_user_id && (
              <p className="text-hec-small text-hec-ink-soft">
                This child has no app account yet. Scans are still saved to their name and
                will appear in their word bank as soon as an account is linked.
              </p>
            )}
          </div>
        </div>
      )}
    </Section>
  );
}
