import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { files } from "@/lib/files";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Calendar, Clock, User, FileText, Download, Printer, Settings } from "lucide-react";
import { Link } from "react-router-dom";
import { format } from "date-fns";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { SessionActionsModal } from "@/components/admin/SessionActionsModal";
import { SkeletonRows, StatusBadge } from "@/components/aurelia";
import type { Tone } from "@/components/aurelia/shared";

interface SessionDrawerProps {
  session: any;
  onClose: () => void;
  onEdit?: (session: any) => void;
  onRefresh?: () => void;
}

const SessionDrawer = ({ session, onClose, onEdit, onRefresh }: SessionDrawerProps) => {
  const { role } = useAuth();
  const [showActions, setShowActions] = useState(false);
  const { data: studentAttendance } = useQuery({
    queryKey: ["session-student-attendance", session?.id],
    queryFn: async () => {
      if (!session?.id) return null;
      
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return null;

      // Get student ID for this user
      const { data: student } = await supabase
        .from("students")
        .select("id")
        .eq("linked_user_id", user.id)
        .maybeSingle();
      
      if (!student) return null;

      // Get attendance for this student and session
      const { data: attendance } = await supabase
        .from("attendance")
        .select("status")
        .eq("session_id", session.id)
        .eq("student_id", student.id)
        .maybeSingle();

      return attendance;
    },
    enabled: !!session?.id,
  });

  const { data: homework, isLoading: homeworkLoading } = useQuery({
    queryKey: ["session-homework", session?.class_id],
    queryFn: async () => {
      if (!session?.class_id) return [];

      const { data } = await supabase
        .from("homeworks")
        .select(`
          id,
          title,
          body,
          due_date,
          created_at,
          homework_files(id, file_name, storage_key, size_bytes)
        `)
        .eq("class_id", session.class_id)
        .order("created_at", { ascending: false })
        .limit(5);

      return data || [];
    },
    enabled: !!session?.class_id,
  });


  const downloadFile = async (storageKey: string, fileName: string) => {
    let data: Blob;
    try { data = await files.download("homework", storageKey); }
    catch { toast.error("Failed to download file"); return; }

    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const className: string | undefined = session?.classes?.name ?? session?.class?.name ?? undefined;
  const tone = (status: string): Tone => (status === "Held" ? "success" : status === "Canceled" ? "danger" : "neutral");
  const attendanceTone = (status: string): Tone => (status === "Present" ? "success" : status === "Absent" ? "danger" : "neutral");

  return (
    <>
      <Sheet open={true} onOpenChange={onClose}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
          <SheetHeader className="space-y-1 text-left">
            <SheetTitle className="whitespace-normal break-words font-display text-hec-h2 font-medium">
              {className ? className : "Lesson details"}
            </SheetTitle>
            <p className="text-hec-small tabular-nums text-hec-ink-soft">
              {format(new Date(session.date), "EEEE, MMMM d, yyyy")}
            </p>
          </SheetHeader>

          <div className="mt-6 space-y-8">
            {/* The lesson's facts first. */}
            <dl className="space-y-4">
              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className="text-hec-caption font-medium text-hec-ink-soft">Time</dt>
                  <dd className="text-hec-body tabular-nums text-hec-ink">
                    {session.start_time?.slice(0, 5)}–{session.end_time?.slice(0, 5)}
                  </dd>
                </div>
              </div>

              {session.teacher && (
                <div className="flex items-start gap-3">
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                  <div className="min-w-0">
                    <dt className="text-hec-caption font-medium text-hec-ink-soft">Teacher</dt>
                    <dd className="whitespace-normal break-words text-hec-body text-hec-ink">{session.teacher.full_name}</dd>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-3">
                <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
                <div className="min-w-0 space-y-2">
                  <dt className="text-hec-caption font-medium text-hec-ink-soft">Status</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    {/* The stored value stays "Canceled"; a person reads "Cancelled" (R1 minor 12). */}
                    <StatusBadge tone={tone(session.status)}>
                      {session.status === "Canceled" ? "Cancelled" : session.status}
                    </StatusBadge>
                    {studentAttendance && (
                      <StatusBadge tone={attendanceTone(studentAttendance.status)}>
                        Attendance: {studentAttendance.status}
                      </StatusBadge>
                    )}
                  </dd>
                </div>
              </div>
            </dl>

            {/* The lesson's pack: run sheet, teacher's copy, the paper for the start of class (owner, 10 Dec 2026). The
                page itself refuses a lesson that is not the viewer's. */}
            {(role === "admin" || role === "teacher") && session.id && session.status !== "Canceled" && (
              <div className="border-t border-hec-line pt-6">
                <Button variant="outline" className="min-h-hec-target" asChild>
                  <Link to={`/lesson-pack/${session.id}`}>
                    <Printer className="mr-2 h-4 w-4" aria-hidden="true" />
                    Lesson pack: run sheet and paper
                  </Link>
                </Button>
              </div>
            )}

            {/* Actions, grouped. The destructive ones (cancel, delete) are inside the Actions dialog, behind their own guard. */}
            {(role === "admin" || onEdit) && (
              <div className="flex flex-col gap-2 border-t border-hec-line pt-6 sm:flex-row">
                {onEdit && (
                  <Button variant="outline" className="min-h-hec-target" onClick={() => onEdit(session)}>
                    Edit the lesson
                  </Button>
                )}
                {role === "admin" && (
                  <Button variant="outline" className="min-h-hec-target" onClick={() => setShowActions(true)}>
                    <Settings className="mr-2 h-4 w-4" aria-hidden="true" />
                    More actions
                  </Button>
                )}
              </div>
            )}

            {homeworkLoading ? (
              <SkeletonRows rows={2} avatar={false} figure={false} label="Loading the homework" />
            ) : homework && homework.length > 0 ? (
              <section className="border-t border-hec-line pt-6" aria-labelledby="session-drawer-homework">
                <h3 id="session-drawer-homework" className="mb-3 flex items-center gap-2 text-hec-h3 text-hec-ink">
                  <FileText className="h-4 w-4 text-hec-ink-soft" aria-hidden="true" />
                  Recent homework ({homework.length})
                </h3>
                <ul className="divide-y divide-hec-line">
                  {homework.map((hw: any) => (
                    <li key={hw.id} className="py-3 first:pt-0">
                      <p className="whitespace-normal break-words text-hec-body font-medium text-hec-ink">{hw.title}</p>
                      {hw.due_date && (
                        <p className="mt-1 text-hec-caption tabular-nums text-hec-ink-soft">
                          Due {format(new Date(hw.due_date), "MMM d, yyyy")}
                        </p>
                      )}
                      {hw.homework_files && hw.homework_files.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {hw.homework_files.map((file: any) => (
                            <Button
                              key={file.id}
                              variant="outline"
                              size="sm"
                              className="h-auto min-h-hec-target max-w-full whitespace-normal break-all py-2 text-left"
                              onClick={() => downloadFile(file.storage_key, file.file_name)}
                            >
                              <Download className="mr-1 h-4 w-4 shrink-0" aria-hidden="true" />
                              {file.file_name}
                            </Button>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      {showActions && (
        <SessionActionsModal
          session={session}
          onClose={() => setShowActions(false)}
          onSuccess={() => {
            onRefresh?.();
            onClose();
          }}
        />
      )}
    </>
  );
};

export default SessionDrawer;
