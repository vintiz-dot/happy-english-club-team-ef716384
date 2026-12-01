import { useRef, useState } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDestructiveDialog } from "@/components/ConfirmDestructiveDialog";
import { ErrorState, FOCUS } from "@/components/aurelia";
import { ServerDetails } from "@/components/lessonWorkspace/ServerDetails";
import { serverDetail } from "@/lib/lessonWorkspace";
import { cn } from "@/lib/utils";
import { PHOTO_KINDS, useAddLessonPhotos, useDeleteLessonPhoto, useLessonPhotos, type LessonPhoto } from "@/hooks/useLessonReport";

/**
 * Photos of a lesson's screen, whiteboard, worksheets and other material, for
 * its lesson report. For the lesson's teacher and a TA on the session (the
 * database decides; anyone else's upload is refused). Each photo is shrunk in
 * the browser before upload. Staff only: a family sees a photo only if the
 * teacher shares it in an approved report.
 *
 * Aurelia C3 (R6 Major 1, the Report region): hec type and tokens, shaped loading, busy said in words (no spinner),
 * Delete asked in a named dialog that stays open until the server answers, failures in the house's words with the
 * server's own behind "Details", 44 px targets, captions that wrap. The upload and the delete calls are unchanged.
 *
 * Aurelia C4: "Take photo" is an outline button (R7 Minor 4: one filled button per region), and the two fields carry
 * visible names that match what a screen reader says (R7 Minor 5).
 */
export default function LessonPhotoCapture({ sessionId, classId, compact = false }: { sessionId: string; classId: string; compact?: boolean }) {
  const photos = useLessonPhotos(sessionId);
  const add = useAddLessonPhotos(sessionId, classId);
  const remove = useDeleteLessonPhoto(sessionId);
  const [kind, setKind] = useState<string>("whiteboard");
  const [caption, setCaption] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  /** Photos that could not be added on the last try: how many, and what the server said (for "Details"). */
  const [addFailure, setAddFailure] = useState<{ count: number; added: number; detail: string | null } | null>(null);
  const [toDelete, setToDelete] = useState<LessonPhoto | null>(null);
  const [deleteFailure, setDeleteFailure] = useState<{ detail: string | null } | null>(null);

  const onFiles = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (!files.length) return;
    setAddFailure(null);
    try {
      const { added, failed } = await add.mutateAsync({ files, kind, caption });
      if (added) toast.success(added === 1 ? "Photo added" : `${added} photos added`);
      if (failed.length) setAddFailure({ count: failed.length, added, detail: failed.slice(0, 5).join("\n") });
      if (added) setCaption("");
    } catch (e: unknown) {
      setAddFailure({ count: files.length, added: 0, detail: serverDetail(e) });
    } finally {
      if (camera.current) camera.current.value = "";
      if (library.current) library.current.value = "";
    }
  };

  const confirmDelete = async () => {
    const p = toDelete;
    if (!p) return;
    setDeleteFailure(null);
    try {
      await remove.mutateAsync(p);
    } catch (e: unknown) {
      setDeleteFailure({ detail: serverDetail(e) });
      throw new Error("The photo is still there. Close this to see the details, then try again.");
    }
  };

  const label = (k: string) => PHOTO_KINDS.find((x) => x.value === k)?.label ?? k;

  return (
    <div className="space-y-3">
      {!compact && (
        <p className="text-hec-small text-hec-ink-soft">
          Photos of the screen, whiteboard, worksheets or materials help write this lesson's report. Staff only until you share one in an approved report.
        </p>
      )}
      {/* Each field has its name above it, the same words a screen reader says (C4, R7 Minor 5). */}
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <span aria-hidden="true" className="block text-hec-caption font-medium text-hec-ink-soft">What the photo shows</span>
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger className="w-40" aria-label="What the photo shows"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PHOTO_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <label className="block min-w-0 flex-1 basis-40 space-y-1">
          <span className="block text-hec-caption font-medium text-hec-ink-soft">Caption for new photos (optional)</span>
          <Input maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} />
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {/* Outline (C4, R7 Minor 4): the Report region keeps one filled button, Build report or Approve. */}
        <Button type="button" variant="outline" onClick={() => camera.current?.click()} disabled={add.isPending} aria-busy={add.isPending || undefined}>
          <Camera aria-hidden="true" className="h-4 w-4" />
          {add.isPending ? "Adding the photos…" : "Take photo"}
        </Button>
        <Button type="button" variant="outline" onClick={() => library.current?.click()} disabled={add.isPending}>
          <ImagePlus aria-hidden="true" className="h-4 w-4" /> Upload photos
        </Button>
        <input ref={camera} type="file" accept="image/*" capture="environment" multiple className="hidden"
          onChange={(e) => void onFiles(e.target.files)} />
        <input ref={library} type="file" accept="image/*" multiple className="hidden"
          onChange={(e) => void onFiles(e.target.files)} />
      </div>

      {addFailure && (
        <div role="alert" className="space-y-1 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
          <p className="font-medium text-hec-danger">
            {addFailure.count === 1 ? "A photo could not be added." : `${addFailure.count} photos could not be added.`}
          </p>
          <p>
            {addFailure.added > 0 ? `${addFailure.added === 1 ? "One was" : `${addFailure.added} were`} saved. ` : "None was saved. "}
            Try {addFailure.count === 1 ? "it" : "them"} again; if it keeps failing, tell the office.
          </p>
          <ServerDetails detail={addFailure.detail} />
        </div>
      )}
      {deleteFailure && !toDelete && (
        <div role="alert" className="space-y-1 rounded-hec-md border border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
          <p className="font-medium text-hec-danger">A photo could not be deleted. It is still there.</p>
          <ServerDetails detail={deleteFailure.detail} />
        </div>
      )}

      {photos.isLoading ? (
        <div role="status" aria-live="polite">
          <span className="sr-only">Loading this lesson's photos</span>
          <div aria-hidden="true" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[0, 1, 2].map((i) => <span key={i} className="hec-skeleton block h-36 rounded-hec-md bg-hec-sunken" />)}
          </div>
        </div>
      ) : photos.error ? (
        <ErrorState title="This lesson's photos could not be loaded" body="Nothing was changed."
          onRetry={() => void photos.refetch()} retrying={photos.isFetching} />
      ) : (photos.data ?? []).length === 0 ? (
        <p className="text-hec-small text-hec-ink-soft">No photos for this lesson yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {(photos.data ?? []).map((p) => (
            <li key={p.id} className="relative overflow-hidden rounded-hec-md border border-hec-line bg-hec-sunken">
              {p.url ? <img src={p.url} alt={p.caption || label(p.kind)} className="h-28 w-full object-cover" loading="lazy" />
                : <div className="h-28 w-full" />}
              <div className="space-y-0.5 p-2 text-hec-caption">
                <span className="block font-medium text-hec-ink">{label(p.kind)}</span>
                {p.caption && <span className="block break-words text-hec-ink-soft">{p.caption}</span>}
              </div>
              <button type="button" onClick={() => { setDeleteFailure(null); setToDelete(p); }} disabled={remove.isPending}
                className={cn(
                  "absolute right-1 top-1 inline-flex min-h-hec-target min-w-hec-target items-center justify-center rounded-hec-md bg-hec-raised/90 text-hec-danger transition-colors duration-hec-hover ease-hec hover:bg-hec-raised disabled:opacity-50",
                  FOCUS,
                )}
                aria-label={`Delete photo: ${p.caption || label(p.kind)}`}>
                <Trash2 aria-hidden="true" className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <ConfirmDestructiveDialog
        open={!!toDelete}
        onOpenChange={(open) => { if (!open) setToDelete(null); }}
        title="Delete this photo?"
        description={toDelete ? `${label(toDelete.kind)}${toDelete.caption ? `: ${toDelete.caption}` : ""}. It is removed from this lesson's photos.` : ""}
        keepLabel="Keep the photo"
        actionLabel="Delete the photo"
        busyLabel="Deleting…"
        onConfirm={confirmDelete}
      />
    </div>
  );
}
