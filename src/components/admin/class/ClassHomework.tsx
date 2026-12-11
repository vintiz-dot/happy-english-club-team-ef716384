import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { files } from "@/lib/files";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { format } from "date-fns";
import { FileText, Upload } from "lucide-react";
// Staff only (/admin/classes/:id?tab=homework). The shared editor draws itself from the hec tokens, light and dark.
import { RichTextEditor, RichTextView } from "@/components/rich-text";
import { shrinkPhoto } from "@/lib/shrinkPhoto";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { EmptyState, ErrorState, Section, SkeletonRows } from "@/components/aurelia";
import { FOCUS, NAME } from "@/components/aurelia/shared";

const ClassHomework = ({ classId }: { classId: string }) => {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [creating, setCreating] = useState(false);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const { data: homeworks, refetch, isLoading, isError, isFetching } = useQuery({
    queryKey: ["class-homeworks", classId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("homeworks")
        .select(`
          *,
          homework_files(*)
        `)
        .eq("class_id", classId)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return data;
    },
  });

  const handleCreate = async () => {
    if (!title.trim()) {
      toast.error("Please enter a title");
      return;
    }

    setCreating(true);
    try {
      const { data: user } = await supabase.auth.getUser();

      const { error } = await supabase.from("homeworks").insert({
        class_id: classId,
        title: title.trim(),
        body: body.trim() || null,
        due_date: dueDate || null,
        created_by: user.user?.id,
      });

      if (error) {
        console.error("Error creating homework:", error);
        throw error;
      }

      toast.success("Homework posted successfully");
      setTitle("");
      setBody("");
      setDueDate("");
      // Invalidate all homework queries
      queryClient.invalidateQueries({ queryKey: ["class-homeworks"] });
      queryClient.invalidateQueries({ queryKey: ["teacher-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
      refetch();
    } catch (error: any) {
      console.error("Error creating homework:", error);
      toast.error(error.message || "Failed to post homework");
    } finally {
      setCreating(false);
    }
  };

  const handleFileUpload = async (homeworkId: string, picked: File) => {
    // Shrink a phone photo first, so the 5 MB limit applies to what is stored.
    const file = await shrinkPhoto(picked);
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File size must be less than 5MB");
      return;
    }

    setUploadingFor(homeworkId);
    try {
      const fileExt = file.name.split(".").pop();
      const timestamp = Date.now();
      const sanitizedFileName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
      const filePath = `assignments/${homeworkId}/${timestamp}-${sanitizedFileName}`;

      try {
        await files.upload("homework", filePath, file);
      } catch (uploadError: any) {
        console.error("Storage upload error:", uploadError);
        throw new Error(`Upload failed: ${uploadError.message}`);
      }

      const { error: dbError } = await supabase.from("homework_files").insert({
        homework_id: homeworkId,
        file_name: file.name,
        storage_key: filePath,
        size_bytes: file.size,
      });

      if (dbError) {
        console.error("File record insert error:", dbError);
        throw dbError;
      }

      toast.success("File uploaded successfully");
      // Invalidate all homework queries
      queryClient.invalidateQueries({ queryKey: ["class-homeworks"] });
      queryClient.invalidateQueries({ queryKey: ["teacher-assignments"] });
      refetch();
    } catch (error: any) {
      console.error("Error uploading file:", error);
      toast.error(error.message || "Failed to upload file");
    } finally {
      setUploadingFor(null);
    }
  };

  const openFile = async (storageKey: string) => {
    try {
      const signedUrl = await files.signedUrl("homework", storageKey, 3600);
      if (!signedUrl) throw new Error("File not found, or not yours to open.");
      // noopener: a file a family uploaded never gets a handle on this window (security review, 12 Dec 2026).
      window.open(signedUrl, "_blank", "noopener,noreferrer");
    } catch (error: any) {
      console.error("Error opening file:", error);
      toast.error(error.message || "Failed to open file");
    }
  };

  const handleEdit = (homework: any) => {
    setEditingId(homework.id);
    setTitle(homework.title);
    setBody(homework.body || "");
    setDueDate(homework.due_date || "");
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setTitle("");
    setBody("");
    setDueDate("");
  };

  const handleUpdate = async () => {
    if (!editingId || !title.trim()) {
      toast.error("Please enter a title");
      return;
    }

    setCreating(true);
    try {
      const { error } = await supabase
        .from("homeworks")
        .update({
          title: title.trim(),
          body: body.trim() || null,
          due_date: dueDate || null,
        })
        .eq("id", editingId);

      if (error) throw error;

      toast.success("Homework updated successfully");
      handleCancelEdit();
      // Invalidate all homework queries
      queryClient.invalidateQueries({ queryKey: ["class-homeworks"] });
      queryClient.invalidateQueries({ queryKey: ["teacher-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["student-assignments"] });
      refetch();
    } catch (error: any) {
      console.error("Error updating homework:", error);
      toast.error(error.message || "Failed to update homework");
    } finally {
      setCreating(false);
    }
  };

  const deleteMutation = useMutation({
    mutationFn: async (homeworkId: string) => {
      const { error } = await supabase
        .from("homeworks")
        .delete()
        .eq("id", homeworkId);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Homework deleted successfully");
      queryClient.invalidateQueries({ queryKey: ["class-homeworks", classId] });
      setDeleteId(null);
    },
    onError: (error: any) => {
      console.error("Error deleting homework:", error);
      toast.error(error.message || "Failed to delete homework");
    },
  });

  const deleting = homeworks?.find((h) => h.id === deleteId);

  return (
    <div className="space-y-8">
      <Section
        title={editingId ? "Edit homework" : "Post homework"}
        description={editingId ? "You are changing homework that is already posted." : "It appears for every child in this class."}
        divided={false}
      >
        <div className="max-w-3xl space-y-6">
          <div className="space-y-2">
            <Label htmlFor="class-homework-title">Title</Label>
            <Input
              id="class-homework-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Grammar Exercise 5"
              className="min-h-hec-target"
            />
          </div>

          <div className="space-y-2">
            <Label id="class-homework-notes-label" htmlFor="class-homework-notes">Notes</Label>
            <RichTextEditor
              id="class-homework-notes"
              ariaLabelledBy="class-homework-notes-label"
              toolbar="homework"
              value={body}
              onChange={setBody}
              placeholder="Optional instructions or notes..."
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="class-homework-due">Due date (optional)</Label>
            <Input
              id="class-homework-due"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="min-h-hec-target w-full tabular-nums sm:w-56"
            />
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            {editingId ? (
              <>
                <Button onClick={handleUpdate} disabled={creating} className="min-h-hec-target w-full sm:w-auto">
                  {creating ? "Updating..." : "Update homework"}
                </Button>
                <Button onClick={handleCancelEdit} variant="outline" className="min-h-hec-target w-full sm:w-auto">
                  Keep it as posted
                </Button>
              </>
            ) : (
              <Button onClick={handleCreate} disabled={creating} className="min-h-hec-target w-full sm:w-auto">
                {creating ? "Publishing..." : "Publish homework"}
              </Button>
            )}
          </div>
        </div>
      </Section>

      <Section
        title="Posted homework"
        description={homeworks ? (homeworks.length === 1 ? "1 piece of homework for this class, newest first." : `${homeworks.length} pieces of homework for this class, newest first.`) : undefined}
      >
        {isLoading ? (
          <SkeletonRows rows={3} avatar={false} figure={false} label="Loading the homework" />
        ) : isError ? (
          <ErrorState
            title="The homework could not be loaded"
            body="This is not an empty list: the homework did not arrive. Nothing was changed."
            onRetry={() => { void refetch(); }}
            retrying={isFetching}
          />
        ) : !homeworks?.length ? (
          <EmptyState kind="none" title="No homework posted yet" body="Homework you publish above appears here." />
        ) : (
          <ul className="divide-y divide-hec-line">
            {homeworks.map((hw) => (
              <li key={hw.id}>
                <article className="space-y-4 py-6 first:pt-0">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1">
                      <h3 className={`${NAME} font-display text-hec-h2 font-medium text-hec-ink`}>{hw.title}</h3>
                      {hw.due_date && (
                        <p className="text-hec-small tabular-nums text-hec-ink-soft">
                          Due {format(new Date(hw.due_date), "d MMM yyyy")}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <Button
                        variant="outline"
                        className="min-h-hec-target"
                        onClick={() => handleEdit(hw)}
                        aria-label={`Edit homework ${hw.title}`}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        className="min-h-hec-target text-hec-danger"
                        onClick={() => setDeleteId(hw.id)}
                        aria-label={`Delete homework ${hw.title}`}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>

                  {hw.body && (
                    <RichTextView
                      className="prose prose-sm max-w-prose break-words text-hec-small text-hec-ink-soft"
                      html={hw.body}
                    />
                  )}

                  {hw.homework_files && hw.homework_files.length > 0 && (
                    <div className="space-y-2">
                      <Label>Attached files</Label>
                      <div className="space-y-1">
                        {hw.homework_files.map((file: any) => (
                          <button
                            key={file.id}
                            onClick={() => openFile(file.storage_key)}
                            className={`flex min-h-hec-target min-w-0 items-center gap-2 break-all rounded-hec-sm text-left text-hec-small text-hec-brass underline-offset-4 hover:underline ${FOCUS}`}
                          >
                            <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                            {file.file_name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor={`class-homework-file-${hw.id}`}>Add a file (up to 5 MB)</Label>
                    <div className="flex min-w-0 gap-2">
                      <Input
                        id={`class-homework-file-${hw.id}`}
                        type="file"
                        className="min-h-hec-target"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleFileUpload(hw.id, file);
                          e.target.value = "";
                        }}
                        disabled={uploadingFor === hw.id}
                      />
                      {uploadingFor === hw.id && (
                        <Button disabled className="min-h-hec-target" aria-label="Uploading the file">
                          <Upload className="h-4 w-4 animate-spin" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">
              {deleting ? `Delete "${deleting.title}"?` : "Delete homework"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this homework? This action cannot be undone and will also delete all student submissions.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep the homework</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-hec-danger-fill text-hec-on-danger hover:bg-hec-danger-fill/90"
            >
              Delete the homework
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ClassHomework;
