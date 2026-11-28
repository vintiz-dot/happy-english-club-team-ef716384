import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { CircleAlert, Loader2, Trash2 } from "lucide-react";
import { RichTextEditor } from "@/components/rich-text";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { ErrorState, SkeletonText } from "@/components/aurelia";

interface EditHomeworkDialogProps {
  homeworkId: string | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function EditHomeworkDialog({ homeworkId, isOpen, onClose, onSuccess }: EditHomeworkDialogProps) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [loading, setLoading] = useState(false);
  // A failed read: the form is not shown, so a save can never overwrite the homework with empty fields.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (homeworkId && isOpen) {
      loadHomework();
    }
  }, [homeworkId, isOpen]);

  const loadHomework = async () => {
    if (!homeworkId) return;

    setLoading(true);
    setLoadError(null);
    setTitleError(null);
    try {
      const { data, error } = await supabase
        .from("homeworks")
        .select("title, body, due_date")
        .eq("id", homeworkId)
        .single();

      if (error) throw error;

      setTitle(data.title || "");
      setBody(data.body || "");
      setDueDate(data.due_date || "");
    } catch (error: any) {
      setLoadError(error?.message || "The homework could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!homeworkId || !title) {
      setTitleError("Give the homework a title.");
      return;
    }
    setTitleError(null);

    setSaving(true);
    try {
      const { error } = await supabase
        .from("homeworks")
        .update({
          title,
          body: body || null,
          due_date: dueDate || null,
        })
        .eq("id", homeworkId);

      if (error) throw error;

      toast({
        title: "Homework saved",
        description: "Your changes are saved.",
      });

      onSuccess();
      onClose();
    } catch (error: any) {
      toast({
        title: "Your changes were not saved",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  // Runs after the confirm dialog's "Delete the homework". The delete itself is unchanged.
  const handleDelete = async () => {
    if (!homeworkId) return;

    setDeleting(true);
    try {
      const { error } = await supabase
        .from("homeworks")
        .delete()
        .eq("id", homeworkId);

      if (error) throw error;

      toast({
        title: "Homework deleted",
        description: `"${title}" is deleted.`,
      });

      onSuccess();
      onClose();
    } catch (error: any) {
      toast({
        title: "The homework was not deleted",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setDeleting(false);
    }
  };

  const busy = saving || deleting;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-h-[85dvh] w-[calc(100vw-2rem)] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit homework</DialogTitle>
          <DialogDescription>Change the title, the instructions or the due date. Who the homework is for stays the same.</DialogDescription>
        </DialogHeader>

        {loading ? (
          <SkeletonText heading lines={5} label="Loading the homework" />
        ) : loadError ? (
          <ErrorState
            title="This homework could not be loaded"
            body={`Nothing was changed. ${loadError}`}
            onRetry={() => void loadHomework()}
            retrying={loading}
          />
        ) : (
          <form
            className="space-y-5"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void handleSave();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="edit-title" className="text-hec-small font-medium text-hec-ink">Title (required)</Label>
              <Input
                id="edit-title"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (titleError) setTitleError(null);
                }}
                placeholder="e.g. Unit 5 reading log"
                aria-invalid={titleError ? true : undefined}
                aria-describedby={titleError ? "edit-title-error" : undefined}
                className="text-hec-body"
              />
              {titleError ? (
                <p id="edit-title-error" className="flex items-center gap-1 text-hec-caption text-hec-danger">
                  <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {titleError}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label id="edit-description-label" htmlFor="edit-description" className="text-hec-small font-medium text-hec-ink">Instructions</Label>
              <RichTextEditor
                id="edit-description"
                ariaLabelledBy="edit-description-label"
                toolbar="full"
                value={body}
                onChange={setBody}
                placeholder="What to do, and how to hand it in"
                fallback={<div className="flex h-40 items-center justify-center gap-2 rounded-hec-md border border-hec-line-strong text-hec-ink-faint"><Loader2 className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />Loading the editor...</div>}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-due-date" className="text-hec-small font-medium text-hec-ink">Due date</Label>
              <Input
                id="edit-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="text-hec-body"
              />
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-hec-line pt-4 sm:flex-row sm:items-center">
              <Button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
                variant="destructive-quiet"
                className="w-full sm:mr-auto sm:w-auto"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {deleting ? "Deleting..." : "Delete the homework"}
              </Button>
              <Button type="button" onClick={onClose} variant="outline" disabled={busy} className="w-full sm:w-auto">
                Close without saving
              </Button>
              <Button type="submit" disabled={busy} className="w-full sm:w-auto">
                {saving ? "Saving..." : "Save the changes"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
      <ConfirmDestructiveDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={title ? `Delete "${title}"?` : "Delete this homework?"}
        description="The homework is removed for every child it was set for. This cannot be undone."
        keepLabel="Keep the homework"
        actionLabel="Delete the homework"
        busyLabel="Deleting..."
        onConfirm={handleDelete}
      />
    </Dialog>
  );
}
