import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Upload, FileText, X } from "lucide-react";
import { RichTextEditor } from "@/components/rich-text";

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export interface ExamReportEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided, restricts the class picker to this class. */
  fixedClassId?: string;
  /** When provided, restricts the student picker to this student. */
  fixedStudentId?: string;
  /** Existing report to edit. When omitted, a new report is created. */
  report?: {
    id: string;
    title: string;
    content_html: string | null;
    file_storage_key: string | null;
    file_name: string | null;
    exam_date: string | null;
    class_id: string | null;
    student_id: string;
  } | null;
  /** Limits class options to those the staff member teaches. Pass null/undefined for admin (all classes). */
  staffClassIds?: string[] | null;
}

export function ExamReportEditor({
  open,
  onOpenChange,
  fixedClassId,
  fixedStudentId,
  report,
  staffClassIds,
}: ExamReportEditorProps) {
  const { toast } = useToast();
  const qc = useQueryClient();

  const [title, setTitle] = useState("");
  const [contentHtml, setContentHtml] = useState("");
  const [classId, setClassId] = useState<string | undefined>(fixedClassId);
  const [studentId, setStudentId] = useState<string | undefined>(fixedStudentId);
  const [examDate, setExamDate] = useState<string>("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [existingFileName, setExistingFileName] = useState<string | null>(null);
  const [existingStorageKey, setExistingStorageKey] = useState<string | null>(null);
  const [removeExistingFile, setRemoveExistingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (report) {
      setTitle(report.title);
      setContentHtml(report.content_html || "");
      setClassId(report.class_id || fixedClassId);
      setStudentId(report.student_id);
      setExamDate(report.exam_date || "");
      setExistingFileName(report.file_name);
      setExistingStorageKey(report.file_storage_key);
      setRemoveExistingFile(false);
      setPdfFile(null);
    } else {
      setTitle("");
      setContentHtml("");
      setClassId(fixedClassId);
      setStudentId(fixedStudentId);
      setExamDate("");
      setExistingFileName(null);
      setExistingStorageKey(null);
      setRemoveExistingFile(false);
      setPdfFile(null);
    }
  }, [open, report, fixedClassId, fixedStudentId]);

  // Classes available to pick from
  const { data: classes } = useQuery({
    queryKey: ["exam-report-classes", staffClassIds],
    enabled: open && !fixedClassId,
    queryFn: async () => {
      let q = supabase.from("classes").select("id, name").eq("is_active", true).order("name");
      if (staffClassIds && staffClassIds.length > 0) {
        q = q.in("id", staffClassIds);
      } else if (staffClassIds && staffClassIds.length === 0) {
        return [];
      }
      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });

  // Students enrolled in selected class
  const { data: students } = useQuery({
    queryKey: ["exam-report-students", classId],
    enabled: open && !!classId && !fixedStudentId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("student_id, students(id, full_name)")
        .eq("class_id", classId!)
        .is("end_date", null);
      if (error) throw error;
      const list = (data || [])
        .map((e: any) => e.students)
        .filter(Boolean) as { id: string; full_name: string }[];
      // Dedup
      const seen = new Set<string>();
      return list.filter((s) => (seen.has(s.id) ? false : (seen.add(s.id), true)));
    },
  });

  const handlePdfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (f.type !== "application/pdf") {
      toast({ title: "Invalid file", description: "Only PDF files are allowed.", variant: "destructive" });
      return;
    }
    if (f.size > MAX_PDF_BYTES) {
      toast({ title: "File too large", description: "Maximum size is 10 MB.", variant: "destructive" });
      return;
    }
    setPdfFile(f);
    setRemoveExistingFile(false);
  };

  const handleSubmit = async () => {
    const found: Record<string, string> = {};
    if (!title.trim()) found.title = "Give the report a title.";
    if (!studentId) found.student = "Pick the student this report is for.";
    if (!classId) found.class = "Pick a class.";
    if (!contentHtml.replace(/<[^>]*>/g, "").trim() && !pdfFile && !existingFileName) {
      found.content = "Write the report or attach a PDF.";
    }
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Not authenticated");

      let storageKey: string | null = existingStorageKey;
      let fileName: string | null = existingFileName;
      let fileSize: number | null = null;

      if (removeExistingFile && existingStorageKey) {
        await supabase.storage.from("exam-reports").remove([existingStorageKey]);
        storageKey = null;
        fileName = null;
      }

      if (pdfFile) {
        // Replace any old file
        if (existingStorageKey && !removeExistingFile) {
          await supabase.storage.from("exam-reports").remove([existingStorageKey]);
        }
        const key = `${studentId}/${Date.now()}-${pdfFile.name.replace(/[^\w.\-]/g, "_")}`;
        const { error: upErr } = await supabase.storage
          .from("exam-reports")
          .upload(key, pdfFile, { contentType: "application/pdf", upsert: false });
        if (upErr) throw upErr;
        storageKey = key;
        fileName = pdfFile.name;
        fileSize = pdfFile.size;
      }

      const payload = {
        title: title.trim(),
        content_html: contentHtml.trim() || null,
        student_id: studentId,
        class_id: classId,
        exam_date: examDate || null,
        file_storage_key: storageKey,
        file_name: fileName,
        ...(fileSize !== null ? { file_size: fileSize } : {}),
      };

      if (report?.id) {
        const { error } = await supabase
          .from("exam_reports")
          .update(payload)
          .eq("id", report.id);
        if (error) throw error;
        toast({ title: "Report updated" });
      } else {
        const { error } = await supabase
          .from("exam_reports")
          .insert({ ...payload, created_by: user.id });
        if (error) throw error;
        toast({ title: "Report created" });
      }

      qc.invalidateQueries({ queryKey: ["exam-reports"] });
      qc.invalidateQueries({ queryKey: ["student-exam-reports"] });
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Failed to save", description: err.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{report ? "Edit exam report" : "New exam report"}</DialogTitle>
          <DialogDescription>Once this report is saved, the student it is for can read it.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {!fixedClassId && (
              <div className="space-y-2">
                <Label htmlFor="exam-class">Class (required)</Label>
                <Select value={classId} onValueChange={(v) => { setClassId(v); if (!fixedStudentId) setStudentId(undefined); }}>
                  <SelectTrigger id="exam-class" aria-invalid={!!errors.class} aria-describedby={errors.class ? "exam-class-error" : undefined}><SelectValue placeholder="Select class" /></SelectTrigger>
                  <SelectContent>
                    {classes?.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.class ? <p id="exam-class-error" role="alert" className="text-hec-small text-hec-danger">{errors.class}</p> : null}
              </div>
            )}
            {!fixedStudentId && (
              <div className="space-y-2">
                <Label htmlFor="exam-student">Student (required)</Label>
                <Select value={studentId} onValueChange={setStudentId} disabled={!classId}>
                  <SelectTrigger id="exam-student" aria-invalid={!!errors.student} aria-describedby={errors.student ? "exam-student-error" : undefined}><SelectValue placeholder={classId ? "Select student" : "Pick a class first"} /></SelectTrigger>
                  <SelectContent>
                    {students?.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.student ? <p id="exam-student-error" role="alert" className="text-hec-small text-hec-danger">{errors.student}</p> : null}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="exam-title">Report title (required)</Label>
              <Input id="exam-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Midterm Exam Report" maxLength={200} aria-invalid={!!errors.title} aria-describedby={errors.title ? "exam-title-error" : undefined} />
              {errors.title ? <p id="exam-title-error" role="alert" className="text-hec-small text-hec-danger">{errors.title}</p> : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="exam-date">Exam date (optional)</Label>
              <Input id="exam-date" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label id="exam-content-label" htmlFor="exam-content">Report content (write it here, or attach a PDF below)</Label>
            {errors.content ? <p role="alert" className="text-hec-small text-hec-danger">{errors.content}</p> : null}
            <RichTextEditor
              id="exam-content"
              ariaLabelledBy="exam-content-label"
              toolbar="homework"
              value={contentHtml}
              onChange={setContentHtml}
              fallback={<div className="flex h-40 items-center justify-center text-hec-ink-faint"><Loader2 className="h-5 w-5 animate-spin" aria-hidden={true} /></div>}
            />
          </div>

          <div className="space-y-2">
            <Label>Attach PDF (optional, max 10 MB)</Label>
            {existingFileName && !removeExistingFile && !pdfFile && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-hec-md border border-hec-line bg-hec-sunken p-2">
                <div className="flex min-w-0 items-center gap-2 text-hec-small text-hec-ink">
                  <FileText className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden={true} />
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">{existingFileName}</span>
                </div>
                <Button type="button" variant="ghost" size="sm" className="min-h-hec-target min-w-hec-target shrink-0 p-0" aria-label={`Remove ${existingFileName}`} onClick={() => setRemoveExistingFile(true)}>
                  <X className="h-5 w-5" aria-hidden={true} />
                </Button>
              </div>
            )}
            {pdfFile && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-hec-md border border-hec-line bg-hec-sunken p-2">
                <div className="flex min-w-0 items-center gap-2 text-hec-small text-hec-ink">
                  <FileText className="h-4 w-4 shrink-0 text-hec-ink-soft" aria-hidden={true} />
                  <span className="min-w-0 break-words [overflow-wrap:anywhere]">{pdfFile.name}</span>
                </div>
                <Button type="button" variant="ghost" size="sm" className="min-h-hec-target min-w-hec-target shrink-0 p-0" aria-label={`Remove ${pdfFile.name}`} onClick={() => setPdfFile(null)}>
                  <X className="h-5 w-5" aria-hidden={true} />
                </Button>
              </div>
            )}
            <label className="flex min-h-hec-target cursor-pointer items-center justify-center gap-2 rounded-hec-md border border-dashed border-hec-line-strong p-4 text-hec-ink transition-colors duration-hec-1 ease-hec hover:bg-hec-sunken focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-hec-ring">
              <Upload className="h-4 w-4" aria-hidden={true} />
              <span className="text-hec-small">Choose PDF file</span>
              <input type="file" accept="application/pdf" className="sr-only" onChange={handlePdfChange} />
            </label>
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" className="min-h-hec-target" onClick={() => onOpenChange(false)} disabled={submitting}>Close without saving</Button>
          <Button className="min-h-hec-target" onClick={handleSubmit} disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden={true} />}
            {submitting ? "Saving..." : report ? "Save changes" : "Create report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
