import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Save } from "lucide-react";
import { EmptyState, ErrorState, Section } from "@/components/aurelia";

interface TeacherProfileFilesNotesProps {
  teacherId: string;
}

export function TeacherProfileFilesNotes({ teacherId }: TeacherProfileFilesNotesProps) {
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();
  const qc = useQueryClient();
  // teacher_admin_notes is new (migration 20261130120000), so the generated types do not know it yet.
  const table = () => (supabase as any).from("teacher_admin_notes");
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["teacher-admin-notes", teacherId],
    queryFn: async () => {
      const { data, error } = await table().select("notes").eq("teacher_id", teacherId).maybeSingle();
      if (error) throw error;
      return (data?.notes as string | undefined) ?? "";
    },
  });
  useEffect(() => { if (data !== undefined) setNotes(data); }, [data]);

  const handleSave = async () => {
    setSaving(true);
    const { error } = await table().upsert(
      { teacher_id: teacherId, notes, updated_at: new Date().toISOString(), updated_by: user?.id ?? null },
      { onConflict: "teacher_id" },
    );
    setSaving(false);
    if (error) {
      toast({ title: "Notes were not saved", description: error.message, variant: "destructive" });
      return;
    }
    await qc.invalidateQueries({ queryKey: ["teacher-admin-notes", teacherId] });
    toast({ title: "Notes saved" });
  };

  return (
    <div className="space-y-10">
      <p role="note" className="max-w-prose text-hec-small text-hec-ink-soft">
        Admin notes are saved. Document links are not saved yet: there is no table behind them.
      </p>

      <Section
        title="Admin notes"
        description="Private notes about this teacher (admin only)"
        size="md"
        divided={false}
      >
        {isError ? <ErrorState title="The notes could not be loaded" onRetry={() => refetch()} /> : (
        <div className="max-w-2xl space-y-4">
          <div className="space-y-2">
            <Label htmlFor="teacher-admin-notes">Notes</Label>
            <Textarea
              id="teacher-admin-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add notes about performance, schedule preferences, etc."
              rows={8}
            />
          </div>
          <Button onClick={handleSave} disabled={saving || isLoading}>
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? "Saving…" : "Save notes"}
          </Button>
        </div>
        )}
      </Section>

      <Section title="Document links" description="Add links to contracts, certificates, etc." size="md">
        <div className="max-w-2xl space-y-4">
          <div className="space-y-2">
            <Label htmlFor="teacher-doc-name">Document name</Label>
            <Input id="teacher-doc-name" placeholder="e.g. Teaching Certificate" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="teacher-doc-url">URL</Label>
            <Input id="teacher-doc-url" placeholder="https://..." />
          </div>
          <Button variant="outline">Add document link</Button>
        </div>
        <EmptyState kind="none" compact title="No documents added" />
      </Section>
    </div>
  );
}
