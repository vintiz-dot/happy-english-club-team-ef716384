import { useState, useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageContextNote, useLessonContext } from "@/components/teacher/PageContext";
import { cleanId, contextNote, effectiveClassId, readPageContext, withClass } from "@/lib/teacherPageContext";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { getStaffClassIdsForUser } from "@/hooks/useStaffProfile";
import { useToast } from "@/hooks/use-toast";
import { JournalEditor } from "@/components/journal/JournalEditor";
import { JournalList } from "@/components/journal/JournalList";
import { JournalViewer } from "@/components/journal/JournalViewer";
import { Button } from "@/components/ui/button";
import { MailOpen, Plus } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { EmptyState, ErrorState, StatusBadge, UnderlineTabs, UnderlineTabsContent } from "@/components/aurelia";

interface Student {
  id: string;
  full_name: string;
}

interface Class {
  id: string;
  name: string;
}

interface JournalEntry {
  id: string;
  title: string;
  content_rich: string;
  type: string;
  owner_user_id: string;
  created_at: string;
  updated_at: string;
  student_id?: string;
  class_id?: string;
  is_deleted: boolean;
}

export function TeacherJournalViewEnhanced() {
  const { user } = useAuth();
  // C1 (30 Nov 2026): opened from a lesson (`?class=` / `?session=`), the journal opens on Class journals for
  // that class when it is one of the classes listed here, and says so; picking another class drops the link.
  const [searchParams, setSearchParams] = useSearchParams();
  const linkCtx = readPageContext(searchParams);
  const [students, setStudents] = useState<Student[]>([]);
  const [classes, setClasses] = useState<Class[]>([]);
  // A failed read of the pickers is shown as a failure, never as an empty picker.
  const [pickersFailed, setPickersFailed] = useState(false);
  const [pickersLoading, setPickersLoading] = useState(true);
  const [selectedStudentId, setSelectedStudentId] = useState<string>("");
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingEntry, setViewingEntry] = useState<JournalEntry | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [justSaved, setJustSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<"student" | "class" | "private">(() =>
    linkCtx.classId || linkCtx.sessionId ? "class" : "student",
  );
  const { toast } = useToast();

  const { lesson: linkLesson } = useLessonContext(linkCtx.sessionId);
  const linkClassId = effectiveClassId(linkCtx, linkLesson && linkLesson !== "failed" ? linkLesson.class_id : null);
  const linkNote = contextNote({
    ctx: linkCtx,
    classes: pickersLoading || pickersFailed ? null : classes,
    lesson: linkLesson,
  });
  const linkApplied = useRef<string | null>(null);
  useEffect(() => {
    if (!linkClassId || linkApplied.current === linkClassId) return;
    if (!classes.some((c) => c.id === linkClassId)) return;
    linkApplied.current = linkClassId;
    setSelectedClassId(linkClassId);
    setActiveTab("class");
  }, [linkClassId, classes]);
  const clearLink = () => setSearchParams((prev) => withClass(prev, null), { replace: true });
  // The class picker shows the link's class (R10 N10: said under the picker, not by a note with its own button).
  const fromLink = linkNote.kind === "class" && !!linkClassId && selectedClassId === linkClassId;
  const pickClass = (id: string) => {
    setSelectedClassId(id);
    if (linkCtx.classId || linkCtx.sessionId) clearLink();
  };

  // C9 (R12-TEACHER N7): a child's journal invitation opens `?student=<id>`: that child on Student journals, when the
  // child is one of the students listed here (else the page as it is). Picking another child drops the link.
  const linkStudentId = cleanId(searchParams.get("student"));
  const studentLinkApplied = useRef<string | null>(null);
  useEffect(() => {
    if (!linkStudentId || studentLinkApplied.current === linkStudentId) return;
    if (!students.some((s) => s.id === linkStudentId)) return;
    studentLinkApplied.current = linkStudentId;
    setSelectedStudentId(linkStudentId);
    setActiveTab("student");
  }, [linkStudentId, students]);
  // R13 N7: any active teacher can be invited to a child's journal, but this page lists only the children of the
  // teacher's own classes. When the invitation's child is not one of them, nothing could be selected and the tab said a
  // bare "Choose a student" with the id left in the address: it says why instead, once the pickers have loaded (a failed
  // read is said by its own error, never as "not in your classes").
  // C11 (R14 N7): and the journal the teacher was invited to is opened there, under that sentence. The list is the
  // same read the tab makes for any child (JournalList by `student_id`, through the teacher's own client): RLS returns
  // only the entries this teacher may read about that child (the ones they were invited to, and any they wrote), so the
  // id in the address shows nothing more than the database allows. No new read, no write.
  const linkStudentOutside =
    !!linkStudentId && !pickersLoading && !pickersFailed && !selectedStudentId && !students.some((s) => s.id === linkStudentId);
  const pickStudent = (id: string) => {
    setSelectedStudentId(id);
    if (linkStudentId && id !== linkStudentId) {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete("student");
        return next;
      }, { replace: true });
    }
  };

  useEffect(() => {
    void loadPickers();
  }, [user]);

  const loadPickers = async () => {
    setPickersFailed(false);
    setPickersLoading(true);
    try {
      await Promise.all([loadStudents(), loadClasses()]);
    } catch {
      setPickersFailed(true);
    } finally {
      setPickersLoading(false);
    }
  };

  const loadStudents = async () => {
    if (!user) return;

    const classIds = await getStaffClassIdsForUser(user.id);
    if (classIds.length === 0) return;

    // Get students enrolled in those classes
    const { data: enrollmentData } = await supabase
      .from("enrollments")
      .select("student_id")
      .in("class_id", classIds);

    if (!enrollmentData) return;

    const studentIds = [...new Set(enrollmentData.map(e => e.student_id))];

    const { data, error } = await supabase
      .from("students")
      .select("id, full_name")
      .eq("is_active", true)
      .in("id", studentIds)
      .order("full_name");

    if (error) {
      setPickersFailed(true);
      toast({
        title: "Error loading students",
        description: error.message,
        variant: "destructive",
      });
    } else {
      setStudents(data || []);
    }
  };

  const loadClasses = async () => {
    if (!user) return;

    const classIds = await getStaffClassIdsForUser(user.id);
    if (classIds.length === 0) return;


    const { data, error } = await supabase
      .from("classes")
      .select("id, name")
      .eq("is_active", true)
      .in("id", classIds)
      .order("name");

    if (error) {
      setPickersFailed(true);
      toast({
        title: "Error loading classes",
        description: error.message,
        variant: "destructive",
      });
    } else {
      setClasses(data || []);
    }
  };

  const handleSave = () => {
    setIsCreating(false);
    setEditingId(null);
    setJustSaved(true);
    setRefreshKey((k) => k + 1);
  };

  const newEntry = () => {
    setJustSaved(false);
    setIsCreating(true);
  };

  if (isCreating || editingId) {
    return (
      <div className="max-w-3xl">
        <JournalEditor
          type={activeTab === "private" ? "personal" : activeTab === "student" ? "student" : "class"}
          studentId={activeTab === "student" ? selectedStudentId : undefined}
          classId={activeTab === "class" ? selectedClassId : undefined}
          entryId={editingId || undefined}
          onSave={handleSave}
          onCancel={() => {
            setIsCreating(false);
            setEditingId(null);
          }}
        />
      </div>
    );
  }

  const newEntryButton = (
    <Button className="min-h-hec-target w-full sm:w-auto" onClick={newEntry}>
      <Plus className="h-4 w-4" aria-hidden={true} /> New entry
    </Button>
  );

  const pickerNote = pickersFailed ? (
    <ErrorState
      title="Your students and classes could not be loaded"
      body="Nothing was changed. The pickers below may be incomplete until this loads."
      onRetry={() => void loadPickers()}
      retrying={pickersLoading}
    />
  ) : null;

  return (
    <div className="max-w-3xl space-y-6">
      {justSaved ? (
        <div role="status">
          <StatusBadge tone="success">Entry saved</StatusBadge>
        </div>
      ) : null}
      {pickerNote}
      <UnderlineTabs
        label="Journal kinds"
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as "student" | "class" | "private")}
        // R13 N8: under the section strip on a phone the three full labels did not fit and "Private journals" was cut
        // to "Private jou" with no cue. Below sm the strip says the kind alone (the section strip above already says
        // Journal), so all three fit whole at 375; the full names from sm, as the class page shortens "Leaderboard".
        items={[
          { value: "student", label: <><span className="sm:hidden">Students</span><span className="hidden sm:inline">Student journals</span></> },
          { value: "class", label: <><span className="sm:hidden">Classes</span><span className="hidden sm:inline">Class journals</span></> },
          { value: "private", label: <><span className="sm:hidden">Private</span><span className="hidden sm:inline">Private journals</span></> },
        ]}
      >
        <UnderlineTabsContent value="student" className="space-y-6 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1 space-y-2 sm:max-w-sm">
              <Label htmlFor="journal-student-picker">Student</Label>
              <Select value={selectedStudentId} onValueChange={pickStudent}>
                <SelectTrigger id="journal-student-picker" aria-describedby={linkStudentOutside ? "journal-student-outside" : undefined}>
                  <SelectValue placeholder="Select a student" />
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
            {newEntryButton}
          </div>

          {selectedStudentId ? (
            <>
              <JournalList
                key={refreshKey}
                studentId={selectedStudentId}
                onEdit={setEditingId}
                onView={setViewingEntry}
              />
              <JournalViewer entry={viewingEntry} onClose={() => setViewingEntry(null)} />
            </>
          ) : linkStudentOutside ? (
            // R13 N7: the invitation's child is outside this teacher's classes: said, in place of "Choose a student".
            // R14 N7: and the entries about that child this teacher may read are listed under it, the invited one
            // among them, each with Read (RLS decides which; see linkStudentOutside).
            <>
              <InvitationNote
                id="journal-student-outside"
                title="Not in your classes"
                body="The child this invitation is about is not in your classes, so they are not in the Student list. Below are the journal entries about them that you can read: the ones you were invited to, and any you wrote."
              />
              <JournalList
                key={refreshKey}
                studentId={linkStudentId ?? undefined}
                onEdit={setEditingId}
                onView={setViewingEntry}
              />
              <JournalViewer entry={viewingEntry} onClose={() => setViewingEntry(null)} />
            </>
          ) : (
            <EmptyState
              kind="none"
              title="Choose a student"
              body="Pick a student to read the journal entries written about them."
              compact
            />
          )}
        </UnderlineTabsContent>

        <UnderlineTabsContent value="class" className="space-y-6 pt-6">
          {/* A link's class is the picker's own value, so the picker is the one control for it: no note with a
              "Choose another class" button a screen above it, doing what the picker does (R10 N10, R9 N7's second
              half). A link that cannot be used is still said here, in its tab (R9 N7), and picking a class clears it. */}
          {linkNote.kind !== "class" ? <PageContextNote note={linkNote} what="the journal" instead="no class is chosen yet" /> : null}
          {/* R13 N8: New entry lines up with the select, and the link's note sits under the picker on its own row. With
              the note inside the picker's column, `items-end` lined the button up with the note, between the select and
              its hint. From sm a two-column grid: the picker and New entry on the first row (bottoms aligned), the note
              under the picker on the second. On a phone, one column: picker, its note, then New entry. */}
          <div className="flex flex-col gap-3 sm:grid sm:grid-cols-[minmax(0,24rem)_1fr] sm:items-end sm:gap-x-3 sm:gap-y-2">
            <div className="min-w-0 space-y-2">
              <Label htmlFor="journal-class-picker">Class</Label>
              <Select value={selectedClassId} onValueChange={pickClass}>
                <SelectTrigger id="journal-class-picker" aria-describedby={fromLink ? "journal-class-from-link" : undefined}>
                  <SelectValue placeholder="Select a class" />
                </SelectTrigger>
                <SelectContent>
                  {classes.map((cls) => (
                    <SelectItem key={cls.id} value={cls.id}>
                      {cls.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {/* Where the picker's class came from, said quietly under it while it is the link's. */}
            {fromLink ? (
              <p id="journal-class-from-link" className="-mt-1 text-pretty text-hec-caption text-hec-ink-soft sm:col-start-1 sm:row-start-2 sm:mt-0">
                {linkNote.kind === "class" && linkNote.lesson
                  ? `Chosen by the link to your lesson on ${linkNote.lesson}.`
                  : "Chosen by the link that opened this page."}
              </p>
            ) : null}
            <div className="sm:col-start-2 sm:row-start-1 sm:justify-self-end">{newEntryButton}</div>
          </div>

          {selectedClassId ? (
            <>
              <JournalList
                key={refreshKey}
                classId={selectedClassId}
                onEdit={setEditingId}
                onView={setViewingEntry}
              />
              <JournalViewer entry={viewingEntry} onClose={() => setViewingEntry(null)} />
            </>
          ) : (
            <EmptyState
              kind="none"
              title="Choose a class"
              body="Pick a class to read the journal entries written for it."
              compact
            />
          )}
        </UnderlineTabsContent>

        <UnderlineTabsContent value="private" className="space-y-6 pt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-hec-small text-hec-ink-soft">Your private journal entries.</p>
            {newEntryButton}
          </div>
          <JournalList
            key={refreshKey}
            type="personal"
            onEdit={setEditingId}
            onView={setViewingEntry}
          />
          <JournalViewer entry={viewingEntry} onClose={() => setViewingEntry(null)} />
        </UnderlineTabsContent>
      </UnderlineTabs>
    </div>
  );
}

/**
 * R14 N7: the invitation's child is outside the teacher's classes. Said once above the entries the teacher may read about
 * that child (a note, not an empty state: there may be entries under it). Quiet, as the page's other notes; its id is what
 * the student picker is described by.
 */
function InvitationNote({ id, title, body }: { id: string; title: string; body: string }) {
  return (
    <div id={id} className="flex min-w-0 items-start gap-3 rounded-hec-md border border-hec-line bg-hec-sunken px-4 py-3">
      <MailOpen className="mt-0.5 h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="text-hec-small font-semibold text-hec-ink">{title}</p>
        <p className="text-pretty text-hec-small text-hec-ink-soft">{body}</p>
      </div>
    </div>
  );
}
