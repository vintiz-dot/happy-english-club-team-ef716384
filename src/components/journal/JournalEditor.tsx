import { useState, useEffect } from "react";
import { RichTextEditor } from "@/components/rich-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ErrorState, SkeletonText, Surface } from "@/components/aurelia";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

type JournalType = "personal" | "student" | "class" | "collab_student_teacher";

interface JournalEditorProps {
  type?: JournalType;
  studentId?: string;
  classId?: string;
  entryId?: string;
  onSave?: () => void;
  onCancel?: () => void;
}

export function JournalEditor({ type: initialType, studentId: initialStudentId, classId: initialClassId, entryId, onSave, onCancel }: JournalEditorProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(false);
  const [journalType, setJournalType] = useState<JournalType>(initialType || "personal");
  const [selectedStudentId, setSelectedStudentId] = useState(initialStudentId || "");
  const [selectedClassId, setSelectedClassId] = useState(initialClassId || "");
  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [students, setStudents] = useState<Array<{ id: string; full_name: string }>>([]);
  const [classes, setClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [teachers, setTeachers] = useState<Array<{ id: string; full_name: string; user_id: string }>>([]);
  // What the page can honestly say about saving: nothing is saved until Save is pressed (no autosave).
  const [touched, setTouched] = useState(false);
  const [saveFailed, setSaveFailed] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [entryLoadFailed, setEntryLoadFailed] = useState(false);
  // While an entry is being read, no form is drawn (R1 m15): a fast Save would otherwise
  // have written the typed title over the entry with empty content.
  const [entryLoading, setEntryLoading] = useState<boolean>(!!entryId);

  useEffect(() => {
    loadOptions();
    if (entryId) {
      loadEntry();
    }
  }, [entryId]);

  const loadOptions = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    // Load students (for teachers/admins)
    const { data: studentsData } = await supabase
      .from("students")
      .select("id, full_name")
      .eq("is_active", true);
    if (studentsData) setStudents(studentsData);

    // Load classes (for teachers/admins)
    const { data: classesData } = await supabase
      .from("classes")
      .select("id, name")
      .eq("is_active", true);
    if (classesData) setClasses(classesData);

    // Load teachers (for students creating collab journals)
    const { data: teachersData } = await supabase
      .from("teachers")
      .select("id, full_name, user_id")
      .eq("is_active", true);
    if (teachersData) setTeachers(teachersData);
  };

  const loadEntry = async () => {
    setEntryLoadFailed(false);
    setEntryLoading(true);
    const { data, error } = await supabase
      .from("journals" as any)
      .select("*")
      .eq("id", entryId)
      .single();
    setEntryLoading(false);

    if (error) {
      setEntryLoadFailed(true);
      toast.error("Error loading entry", { description: error.message });
      return;
    }

    if (!data) return;

    const journalData = data as any;
    if (journalData && typeof journalData === 'object' && 'title' in journalData) {
      setTitle(journalData.title as string);
      setContent(journalData.content_rich as string);
      setJournalType(journalData.type as JournalType);
      if (journalData.student_id) setSelectedStudentId(journalData.student_id);
      if (journalData.class_id) setSelectedClassId(journalData.class_id);
    }
  };

  const handleSave = async () => {
    const found: Record<string, string> = {};
    if (!title.trim()) found.title = "Give the entry a title.";
    // Validate required fields based on type
    if (journalType === "student" && !selectedStudentId) found.student = "Pick the student this entry is about.";
    if (journalType === "class" && !selectedClassId) found.class = "Pick the class this entry is about.";
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }

    setLoading(true);
    setSaveFailed(null);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      if (entryId) {
        // Update existing entry
        const { error } = await supabase
          .from("journals" as any)
          .update({ 
            title, 
            content_rich: content,
            updated_at: new Date().toISOString() 
          })
          .eq("id", entryId);

        if (error) throw error;
        toast.success("Entry updated successfully");
      } else {
        // Create new entry
        const insertData: any = {
          title,
          content_rich: content,
          type: journalType,
          owner_user_id: user.id,
        };
        
        if (journalType === "student") {
          insertData.student_id = selectedStudentId;
        } else if (journalType === "class") {
          insertData.class_id = selectedClassId;
        } else if (journalType === "collab_student_teacher" && initialStudentId) {
          // a child's shared journal names the child (20270102052000_journal_create.sql)
          insertData.student_id = initialStudentId;
        }

        const { data: newJournal, error } = await supabase
          .from("journals" as any)
          .insert(insertData)
          .select()
          .single();

        if (error) throw error;

        // If collab journal, create invite for teacher
        if (journalType === "collab_student_teacher" && selectedTeacherId) {
          if (!newJournal) throw new Error("Failed to create journal");
          
          const journalData = newJournal as any;
          const teacher = teachers.find(t => t.id === selectedTeacherId);
          if (teacher?.user_id && journalData && typeof journalData === 'object' && 'id' in journalData) {
            await supabase.from("journal_members" as any).insert({
              journal_id: journalData.id,
              user_id: teacher.user_id,
              role: "contributor",
              status: "active",
              accepted_at: new Date().toISOString(),
            });
          }
        }

        toast.success("Entry created successfully");
      }

      setTitle("");
      setContent("");
      onSave?.();
    } catch (error: any) {
      setSaveFailed(error?.message ? String(error.message) : "The entry was not saved.");
      toast.error("Error saving entry", { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const dirty = touched;
  const statusLine = loading
    ? { tone: "neutral" as const, word: "Saving..." }
    : saveFailed
      ? { tone: "danger" as const, word: `Not saved: ${saveFailed}. Your text is still here; press Save entry to try again.` }
      : dirty
        ? { tone: "warn" as const, word: "Unsaved changes. Nothing is saved until you press Save entry." }
        : { tone: "neutral" as const, word: entryId ? "No changes since you opened this entry." : "Nothing written yet. Nothing is saved until you press Save entry." };

  if (entryId && entryLoadFailed) {
    return (
      <ErrorState
        title="This entry could not be loaded"
        body="Nothing was changed. The editor stays closed so an empty form cannot overwrite the entry."
        onRetry={() => void loadEntry()}
        retryLabel="Try again"
      />
    );
  }

  if (entryId && entryLoading) {
    return (
      <Surface padding="lg" className="space-y-6">
        <SkeletonText lines={2} label="Loading the entry" />
        <SkeletonText lines={6} />
      </Surface>
    );
  }

  return (
    <Surface padding="lg" className="space-y-6">
      <div className="space-y-1">
        <h2 className="font-display text-hec-h1 font-medium text-hec-ink">{entryId ? "Edit journal entry" : "New journal entry"}</h2>
        <p role="status" aria-live="polite" className={`text-hec-small ${statusLine.tone === "danger" ? "text-hec-danger" : "text-hec-ink-soft"}`}>
          {statusLine.word}
        </p>
      </div>
      <div className="space-y-4">
        {!entryId && !initialType && (
          <div className="space-y-2">
            <Label htmlFor="journal-editor-type">Journal type</Label>
            <Select value={journalType} onValueChange={(v) => setJournalType(v as JournalType)}>
              <SelectTrigger id="journal-editor-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="personal">Personal</SelectItem>
                <SelectItem value="student">Student</SelectItem>
                <SelectItem value="class">Class</SelectItem>
                <SelectItem value="collab_student_teacher">Collaborate with Teacher</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}

        {journalType === "student" && !entryId && (
          <div className="space-y-2">
            <Label htmlFor="journal-editor-student">Student (required)</Label>
            <Select value={selectedStudentId} onValueChange={setSelectedStudentId}>
              <SelectTrigger id="journal-editor-student" aria-invalid={!!errors.student} aria-describedby={errors.student ? "journal-editor-student-error" : undefined}>
                <SelectValue placeholder="Select a student" />
              </SelectTrigger>
              <SelectContent>
                {students.map((s) => (
                  <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.student ? <p id="journal-editor-student-error" role="alert" className="text-hec-small text-hec-danger">{errors.student}</p> : null}
          </div>
        )}

        {journalType === "class" && !entryId && (
          <div className="space-y-2">
            <Label htmlFor="journal-editor-class">Class (required)</Label>
            <Select value={selectedClassId} onValueChange={setSelectedClassId}>
              <SelectTrigger id="journal-editor-class" aria-invalid={!!errors.class} aria-describedby={errors.class ? "journal-editor-class-error" : undefined}>
                <SelectValue placeholder="Select a class" />
              </SelectTrigger>
              <SelectContent>
                {classes.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.class ? <p id="journal-editor-class-error" role="alert" className="text-hec-small text-hec-danger">{errors.class}</p> : null}
          </div>
        )}

        {journalType === "collab_student_teacher" && !entryId && (
          <div className="space-y-2">
            <Label htmlFor="journal-editor-teacher">Invite a teacher</Label>
            <Select value={selectedTeacherId} onValueChange={setSelectedTeacherId}>
              <SelectTrigger id="journal-editor-teacher">
                <SelectValue placeholder="Select a teacher" />
              </SelectTrigger>
              <SelectContent>
                {teachers.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.full_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="journal-editor-title">Title (required)</Label>
          <Input
            id="journal-editor-title"
            placeholder="Entry title..."
            value={title}
            onChange={(e) => { setTitle(e.target.value); setTouched(true); }}
            aria-invalid={!!errors.title}
            aria-describedby={errors.title ? "journal-editor-title-error" : undefined}
          />
          {errors.title ? <p id="journal-editor-title-error" role="alert" className="text-hec-small text-hec-danger">{errors.title}</p> : null}
        </div>

        <div className="space-y-2">
          <Label id="journal-editor-content-label" htmlFor="journal-editor-content">Content</Label>
          <RichTextEditor
            id="journal-editor-content"
            ariaLabelledBy="journal-editor-content-label"
            toolbar="full"
            value={content}
            onChange={(html: string) => { if (html !== content) { setContent(html); setTouched(true); } }}
            minHeight="250px"
          />
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <Button className="min-h-hec-target" onClick={handleSave} disabled={loading}>
            {loading ? "Saving..." : "Save entry"}
          </Button>
          {onCancel && (
            <Button variant="outline" className="min-h-hec-target" onClick={onCancel} disabled={loading}>
              {dirty ? "Close without saving" : "Close"}
            </Button>
          )}
        </div>
      </div>
    </Surface>
  );
}
