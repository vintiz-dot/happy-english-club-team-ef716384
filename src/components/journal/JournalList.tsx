import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { format } from "date-fns";
import { Pencil, Trash2, Eye, LogOut } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, FilterBar, SkeletonRows, NAME } from "@/components/aurelia";
import { cn } from "@/lib/utils";

type JournalType = "personal" | "student" | "class" | "collab_student_teacher";

interface JournalEntry {
  id: string;
  title: string;
  content_rich: string;
  type: JournalType;
  created_at: string;
  updated_at: string;
  owner_user_id: string;
  student_id?: string;
  class_id?: string;
  is_deleted: boolean;
}

interface JournalListProps {
  type?: JournalType;
  studentId?: string;
  classId?: string;
  onEdit?: (id: string) => void;
  onView?: (entry: JournalEntry) => void;
}

const KIND_WORDS: Record<JournalType, string> = {
  personal: "Personal",
  student: "About a student",
  class: "About a class",
  collab_student_teacher: "Shared with a teacher",
};

export function JournalList({ type, studentId, classId, onEdit, onView }: JournalListProps) {
  const { user, role } = useAuth();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  // A failed read is its own state: it must never read as "no entries".
  const [loadFailed, setLoadFailed] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isOwner, setIsOwner] = useState<Record<string, boolean>>({});
  const [isMember, setIsMember] = useState<Record<string, boolean>>({});

  useEffect(() => {
    loadEntries();
  }, [type, studentId, classId]);

  const loadEntries = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      if (!user) {
        setLoading(false);
        return;
      }

      let query = supabase
        .from("journals" as any)
        .select("*")
        .eq("is_deleted", false)
        .order("created_at", { ascending: false });

      if (type) {
        query = query.eq("type", type);
      }
      if (studentId) {
        query = query.eq("student_id", studentId);
      }
      if (classId) {
        query = query.eq("class_id", classId);
      }

      const { data, error } = await query;

      if (error) throw error;

      setEntries((data || []) as any as JournalEntry[]);

      // Check ownership and membership in batch
      const ownershipMap: Record<string, boolean> = {};
      const membershipMap: Record<string, boolean> = {};

      const entries = (data || []) as any as JournalEntry[];
      const journalIds = entries.map(e => e.id);

      // Batch query for all memberships
      if (journalIds.length > 0) {
        const { data: memberships } = await supabase
          .from("journal_members" as any)
          .select("journal_id")
          .in("journal_id", journalIds)
          .eq("user_id", user.id)
          .eq("status", "active");

        const memberJournalIds = new Set((memberships as any)?.map((m: any) => m.journal_id) || []);

        for (const entry of entries) {
          ownershipMap[entry.id] = entry.owner_user_id === user.id;
          membershipMap[entry.id] = memberJournalIds.has(entry.id);
        }
      }

      setIsOwner(ownershipMap);
      setIsMember(membershipMap);
    } catch (error: any) {
      setLoadFailed(true);
      toast.error("Error loading entries", { description: error.message });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;

    try {
      const { error } = await supabase
        .from("journals" as any)
        .update({ is_deleted: true })
        .eq("id", deleteId);

      if (error) throw error;

      toast.success("Entry deleted");
      loadEntries();
    } catch (error: any) {
      toast.error("Error deleting entry", { description: error.message });
    } finally {
      setDeleteId(null);
    }
  };

  const handleLeave = async (journalId: string) => {
    try {
      if (!user) return;

      const { error } = await supabase
        .from("journal_members" as any)
        .delete()
        .eq("journal_id", journalId)
        .eq("user_id", user.id);

      if (error) throw error;

      toast.success("Left journal");
      loadEntries();
    } catch (error: any) {
      toast.error("Error leaving journal", { description: error.message });
    }
  };

  const filteredEntries = entries.filter((entry) =>
    entry.title.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const toDelete = deleteId ? entries.find((e) => e.id === deleteId) : null;

  if (loading) {
    return <SkeletonRows rows={3} figure={false} label="Loading journal entries" />;
  }

  if (loadFailed) {
    return (
      <ErrorState
        title="The journal entries could not be loaded"
        body="Nothing was changed. This is not the same as having no entries."
        onRetry={() => void loadEntries()}
      />
    );
  }

  return (
    <div className="space-y-6">
      {entries.length > 0 ? (
        <FilterBar
          query={searchQuery}
          onQueryChange={setSearchQuery}
          searchLabel="Search entries by title"
          placeholder="Title"
          resultCount={filteredEntries.length}
          formatResultCount={(n) => (n === 1 ? "1 entry" : `${n} entries`)}
          onReset={searchQuery ? () => setSearchQuery("") : undefined}
        />
      ) : null}

      {entries.length === 0 ? (
        <EmptyState
          kind="none"
          title="No journal entries yet"
          body="Entries you write here are listed newest first."
          compact
        />
      ) : filteredEntries.length === 0 ? (
        <EmptyState
          kind="filtered"
          title="No entry matches"
          action={<Button variant="outline" className="min-h-hec-target" onClick={() => setSearchQuery("")}>Clear the search</Button>}
          compact
        />
      ) : (
        <div className="space-y-8">
          {filteredEntries.map((entry) => {
            const plain = entry.content_rich.replace(/<[^>]*>/g, "");
            const truncatedContent = plain.substring(0, 150);

            return (
              <article key={entry.id} className="space-y-3 border-t border-hec-line pt-6 first:border-t-0 first:pt-0">
                <header className="space-y-1">
                  <p className="text-hec-caption text-hec-ink-soft tabular-nums">
                    <time dateTime={entry.created_at}>{format(new Date(entry.created_at), "EEEE d MMMM yyyy")}</time>
                    {" · "}
                    {KIND_WORDS[entry.type] ?? entry.type.replace(/_/g, " ")}
                    {entry.updated_at !== entry.created_at ? " · edited" : ""}
                  </p>
                  <h3 className={cn(NAME, "font-display text-hec-h2 font-medium text-hec-ink")}>{entry.title}</h3>
                </header>
                {truncatedContent ? (
                  <p className="break-words text-hec-body text-hec-ink-soft">
                    {truncatedContent}
                    {plain.length > 150 && "..."}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  {onView && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onView(entry)}
                      className="min-h-hec-target flex-1 sm:flex-none"
                      aria-label={`Read ${entry.title}`}
                    >
                      <Eye className="h-4 w-4 mr-2" aria-hidden={true} />
                      Read
                    </Button>
                  )}
                  {onEdit && isOwner[entry.id] && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onEdit(entry.id)}
                      className="min-h-hec-target flex-1 sm:flex-none"
                      aria-label={`Edit ${entry.title}`}
                    >
                      <Pencil className="h-4 w-4 mr-2" aria-hidden={true} />
                      Edit
                    </Button>
                  )}
                  {isOwner[entry.id] ? (
                    <Button
                      variant="destructive-quiet"
                      size="sm"
                      onClick={() => setDeleteId(entry.id)}
                      className="min-h-hec-target flex-1 sm:flex-none"
                      aria-label={`Delete ${entry.title}`}
                    >
                      <Trash2 className="h-4 w-4 mr-2" aria-hidden={true} />
                      Delete
                    </Button>
                  ) : (
                    // Only show Leave button for teachers who are members of collaborative journals
                    role === "teacher" &&
                    isMember[entry.id] &&
                    entry.type === "collab_student_teacher" && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleLeave(entry.id)}
                        className="min-h-hec-target flex-1 sm:flex-none"
                        aria-label={`Leave ${entry.title}`}
                      >
                        <LogOut className="h-4 w-4 mr-2" aria-hidden={true} />
                        Leave
                      </Button>
                    )
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDestructiveDialog
        open={!!deleteId}
        onOpenChange={(o) => { if (!o) setDeleteId(null); }}
        title={toDelete ? `Delete "${toDelete.title}"?` : "Delete this entry?"}
        description="The entry is removed from every list. This cannot be undone."
        keepLabel="Keep the entry"
        actionLabel="Delete the entry"
        busyLabel="Deleting..."
        onConfirm={handleDelete}
      />
    </div>
  );
}
