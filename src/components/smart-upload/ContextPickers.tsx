import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ClassOption, StudentOption } from "./types";

interface ContextPickersProps {
  classId: string;
  setClassId: (id: string) => void;
  studentId: string;
  setStudentId: (id: string) => void;
  classesLoading: boolean;
  classes: ClassOption[];
  students: StudentOption[];
}

/** The class and student pickers at the top of the page (presentational: the page owns the state). */
export function ContextPickers({ classId, setClassId, studentId, setStudentId, classesLoading, classes, students }: ContextPickersProps) {
  return (
    <>
        {/* Context pickers */}
        <Card>
          <CardContent className="pt-6 flex flex-col md:flex-row gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-hec-small font-medium text-hec-ink mb-2">Class</p>
              <Select
                value={classId}
                onValueChange={(v) => { setClassId(v); setStudentId(""); }}
                disabled={classesLoading || classes.length === 0}
              >
                <SelectTrigger aria-label="Class">
                  <SelectValue
                    placeholder={classesLoading ? "Loading your classes" : "Select class"}
                  />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
              {/* An empty picker used to be impossible here, because
                  everyone fell through to every active class. Now that it
                  is scoped it can legitimately be empty, and an unexplained
                  dead dropdown reads as a broken page. */}
              {!classesLoading && classes.length === 0 && (
                <p className="text-hec-caption text-hec-ink-soft mt-2">
                  You are not assigned to any classes at the moment, so there is nothing to
                  upload against. Ask an admin to put you on a class.
                </p>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-hec-small font-medium text-hec-ink mb-2">
                Student <span className="font-normal text-hec-ink-soft">(required for vocab scans)</span>
              </p>
              <Select value={studentId} onValueChange={setStudentId} disabled={!classId}>
                <SelectTrigger aria-label="Student"><SelectValue placeholder="Auto-detect from the page" /></SelectTrigger>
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
              {studentId && !students.find((s) => s.id === studentId)?.linked_user_id && (
                <p className="text-hec-caption text-hec-ink-soft mt-2">
                  This student has no app account yet — scans are still saved to their name and
                  will appear in their word bank as soon as an account is linked.
                </p>
              )}
            </div>
          </CardContent>
        </Card>
    </>
  );
}
