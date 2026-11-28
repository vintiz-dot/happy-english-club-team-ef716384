import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { format } from "date-fns";
import { RichTextView } from "@/components/rich-text";

interface JournalEntry {
  id: string;
  title: string;
  content_rich: string;
  type: string;
  created_at: string;
  updated_at: string;
  owner_user_id: string;
}

interface JournalViewerProps {
  entry: JournalEntry | null;
  onClose: () => void;
}

export function JournalViewer({ entry, onClose }: JournalViewerProps) {
  if (!entry) return null;

  return (
    <Dialog open={!!entry} onOpenChange={onClose}>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="break-words">{entry.title}</DialogTitle>
          <DialogDescription className="tabular-nums">
            <time dateTime={entry.created_at}>{format(new Date(entry.created_at), "EEEE d MMMM yyyy")}</time>
            {entry.updated_at !== entry.created_at && ` · edited ${format(new Date(entry.updated_at), "d MMM yyyy")}`}
          </DialogDescription>
        </DialogHeader>
        <RichTextView
          className="prose prose-sm max-w-none mt-4 break-words text-hec-ink"
          html={entry.content_rich}
        />
      </DialogContent>
    </Dialog>
  );
}
