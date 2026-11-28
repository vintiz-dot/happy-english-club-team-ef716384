import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Plus, FileText, Pencil, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { ExamReportEditor } from "./ExamReportEditor";
import { useToast } from "@/hooks/use-toast";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { RichTextView } from "@/components/rich-text";
import {
  EmptyState,
  ErrorState,
  FilterBar,
  PageHeader,
  SkeletonRows,
  StatusBadge,
  Surface,
  NAME,
} from "@/components/aurelia";
import { cn } from "@/lib/utils";

interface ExamReportsManagerProps {
  /** Pass when used inside a single class context (limits to that class). */
  fixedClassId?: string;
  /** Pass when used inside a single student profile (limits to that student). */
  fixedStudentId?: string;
  /** Restricts the class picker. Null = all classes (admin). */
  staffClassIds?: string[] | null;
  /** Whether the current user can edit/delete other people's reports. */
  isAdmin?: boolean;
  /** Current user id, used to determine ownership-based edit rights. */
  currentUserId?: string;
  title?: string;
  /** True when this is the whole page (the teacher's Exam reports): the heading is the page title (h1). */
  pageHeading?: boolean;
}

export function ExamReportsManager({
  fixedClassId,
  fixedStudentId,
  staffClassIds,
  isAdmin = false,
  currentUserId,
  title = "Exam reports",
  pageHeading = false,
}: ExamReportsManagerProps) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // A teacher with an empty class list sees no reports (R2 ruling M3). Before, an empty list
  // dropped the class filter, so the list showed every report the RLS allows.
  const noStaffClasses =
    !isAdmin && !fixedStudentId && !fixedClassId && Array.isArray(staffClassIds) && staffClassIds.length === 0;

  const { data: reports, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["exam-reports", { fixedClassId, fixedStudentId, staffClassIds }],
    queryFn: async () => {
      if (noStaffClasses) return [] as any[];
      let q = supabase
        .from("exam_reports")
        .select("id, title, content_html, file_storage_key, file_name, file_size, exam_date, class_id, student_id, created_by, created_at, students(full_name), classes(name)")
        .order("created_at", { ascending: false });

      if (fixedStudentId) q = q.eq("student_id", fixedStudentId);
      if (fixedClassId) q = q.eq("class_id", fixedClassId);
      if (!isAdmin && !fixedStudentId && !fixedClassId && staffClassIds && staffClassIds.length > 0) {
        q = q.in("class_id", staffClassIds);
      }

      const { data, error } = await q;
      if (error) throw error;
      return data || [];
    },
  });

  const filtered = (reports || []).filter((r: any) => {
    if (!search.trim()) return true;
    const s = search.toLowerCase();
    return (
      r.title?.toLowerCase().includes(s) ||
      r.students?.full_name?.toLowerCase().includes(s) ||
      r.classes?.name?.toLowerCase().includes(s)
    );
  });

  const canEdit = (r: any) => isAdmin || r.created_by === currentUserId;

  const handleDelete = async () => {
    if (!deleteId) return;
    const r = reports?.find((x: any) => x.id === deleteId);
    try {
      if (r?.file_storage_key) {
        await supabase.storage.from("exam-reports").remove([r.file_storage_key]);
      }
      const { error } = await supabase.from("exam_reports").delete().eq("id", deleteId);
      if (error) throw error;
      toast({ title: "Report deleted" });
      qc.invalidateQueries({ queryKey: ["exam-reports"] });
      qc.invalidateQueries({ queryKey: ["student-exam-reports"] });
    } catch (err: any) {
      toast({ title: "Delete failed", description: err.message, variant: "destructive" });
    } finally {
      setDeleteId(null);
    }
  };

  const toDelete = deleteId ? (reports || []).find((x: any) => x.id === deleteId) : null;
  const newReport = () => { setEditing(null); setEditorOpen(true); };
  const searchable = !fixedStudentId && !fixedClassId;

  let body;
  if (isLoading) {
    body = <SkeletonRows rows={3} figure={false} label="Loading exam reports" />;
  } else if (isError) {
    body = (
      <ErrorState
        title="Exam reports could not be loaded"
        body="Nothing was changed. This is not the same as having no reports."
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    );
  } else if (noStaffClasses) {
    body = (
      <EmptyState
        kind="none"
        title="No classes, so no exam reports"
        body="Exam reports are listed for the classes you teach. You have no classes yet; when you do, their reports appear here."
      />
    );
  } else if ((reports || []).length === 0) {
    body = (
      <EmptyState
        kind="none"
        title="No exam reports yet"
        body="A report you write here is visible to the student it is for. Start with New report."
        action={<Button className="min-h-hec-target" onClick={newReport}><Plus className="h-4 w-4" aria-hidden={true} /> New report</Button>}
      />
    );
  } else if (filtered.length === 0) {
    body = (
      <EmptyState
        kind="filtered"
        title="No report matches"
        action={<Button variant="outline" className="min-h-hec-target" onClick={() => setSearch("")}>Clear the search</Button>}
      />
    );
  } else {
    body = (
      <ul className="space-y-3">
        {filtered.map((r: any) => (
          <li key={r.id}>
            <Surface padding="md" className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  {r.students?.full_name ? (
                    <p className={cn(NAME, "text-hec-body font-semibold text-hec-ink")}>{r.students.full_name}</p>
                  ) : null}
                  <h3 className={cn(NAME, "font-display text-hec-h2 font-medium text-hec-ink")}>{r.title}</h3>
                  <p className="text-hec-small text-hec-ink-soft tabular-nums">
                    {[
                      r.classes?.name ? r.classes.name : null,
                      r.exam_date ? `Exam on ${format(new Date(r.exam_date), "d MMM yyyy")}` : null,
                      `Written ${format(new Date(r.created_at), "d MMM yyyy")}`,
                    ].filter(Boolean).join(" · ")}
                  </p>
                  {r.file_name ? (
                    <StatusBadge tone="neutral" icon={FileText}>PDF attached</StatusBadge>
                  ) : null}
                </div>
                {canEdit(r) && (
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" size="icon" className="min-h-hec-target min-w-hec-target" aria-label={`Edit ${r.title}`} onClick={() => { setEditing(r); setEditorOpen(true); }}>
                      <Pencil className="h-5 w-5" aria-hidden={true} />
                    </Button>
                    <Button variant="ghost" size="icon" className="min-h-hec-target min-w-hec-target text-hec-danger hover:bg-hec-danger-tint hover:text-hec-danger" aria-label={`Delete ${r.title}`} onClick={() => setDeleteId(r.id)}>
                      <Trash2 className="h-5 w-5" aria-hidden={true} />
                    </Button>
                  </div>
                )}
              </div>
              {r.content_html && (
                <RichTextView
                  className="prose prose-sm max-w-none break-words text-hec-ink"
                  html={r.content_html}
                />
              )}
            </Surface>
          </li>
        ))}
      </ul>
    );
  }

  const newButton = (
    <Button className="min-h-hec-target w-full md:w-auto" onClick={newReport}>
      <Plus className="h-4 w-4" aria-hidden={true} /> New report
    </Button>
  );

  return (
    <div className="space-y-6">
      {pageHeading ? (
        <PageHeader
          eyebrow="Class notes and reports"
          title={title}
          description="Write a report for one student. Once it is saved the student can read it; you can edit or delete it at any time."
          actions={newButton}
        />
      ) : (
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-display text-hec-h1 font-medium text-hec-ink">{title}</h2>
            <p className="mt-2 text-hec-small text-hec-ink-soft">Write a report for a student. Once it is saved the student can read it.</p>
          </div>
          {newButton}
        </div>
      )}

      {searchable && !isLoading && !isError && (reports || []).length > 0 ? (
        <FilterBar
          query={search}
          onQueryChange={setSearch}
          searchLabel="Search exam reports"
          placeholder="Title, student or class"
          resultCount={filtered.length}
          onReset={search ? () => setSearch("") : undefined}
        />
      ) : null}

      {body}

      <ExamReportEditor
        open={editorOpen}
        onOpenChange={setEditorOpen}
        fixedClassId={fixedClassId}
        fixedStudentId={fixedStudentId}
        staffClassIds={staffClassIds}
        report={editing}
      />

      <ConfirmDestructiveDialog
        open={!!deleteId}
        onOpenChange={(o) => { if (!o) setDeleteId(null); }}
        title={toDelete ? `Delete "${toDelete.title}"?` : "Delete this report?"}
        description={
          toDelete
            ? `${toDelete.students?.full_name ? `The report for ${toDelete.students.full_name}` : "This report"} will be removed and the student can no longer read it. This cannot be undone.${toDelete.file_name ? " The attached PDF will also be removed." : ""}`
            : "This cannot be undone."
        }
        keepLabel="Keep the report"
        actionLabel="Delete the report"
        busyLabel="Deleting..."
        onConfirm={handleDelete}
      />
    </div>
  );
}
