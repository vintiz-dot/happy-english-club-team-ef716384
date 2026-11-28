import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Save } from "lucide-react";
import { EmptyState, Section } from "@/components/aurelia";

interface TeacherProfileFilesNotesProps {
  teacherId: string;
}

export function TeacherProfileFilesNotes({ teacherId }: TeacherProfileFilesNotesProps) {
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  const handleSave = async () => {
    setSaving(true);
    try {
      // In a real implementation, this would save to a teacher_notes table
      // For now, we'll just show a success message
      await new Promise((resolve) => setTimeout(resolve, 500));
      // Said plainly: nothing was written anywhere, so no success is claimed.
      toast({
        title: "Notes are not stored yet",
        description: "This tab has no database table to save to, so nothing was kept.",
      });
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-10">
      <p role="note" className="max-w-prose text-hec-small text-hec-ink-soft">
        Notes and document links on this tab are not saved yet: there is no table behind them.
      </p>

      <Section
        title="Admin notes"
        description="Private notes about this teacher (admin only)"
        size="md"
        divided={false}
      >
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
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4" aria-hidden="true" />
            Save notes
          </Button>
        </div>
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
