/**
 * Opening a homework file for a child (C9 STU, R12-STUDENT Z6, Z7, 2 Dec 2026): a teacher's attached file in the
 * homework sheet, and the child's own handed-in file in the answer box.
 *
 * Z6: a teacher's file was opened with a signed link and `window.open` after an await; a failed read, or no link,
 * reached only the console, and iPhone Safari commonly blocks a `window.open` that comes after an await as a pop-up,
 * so the tap could do nothing at all. Now every file is read into the page and handed to the browser as a download
 * (an anchor, no pop-up), the way the child's own file already was; while it is read the row says "Opening…", and a
 * failure is one line under that row (`role="alert"`, the Vietnamese beneath by the band's rule) with Try again.
 *
 * Z7: the child's own file said its failure in a toast, which now falls on the sheet's close button (toasts moved to
 * the top). It uses the same line under the file instead, so no toast rises while a sheet is up.
 *
 * The read is the file store's own (`files.download`, the same bucket and path as before); nothing is written.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, RotateCw } from "lucide-react";
import { files } from "@/lib/files";
import { Bi } from "@/components/student/band/Bi";
import { BUTTON_QUIET } from "@/components/student/nova/ivory";
import { pressClass } from "@/components/fx/Pressable";
import type { StudentCopyKey } from "@/lib/copy/student";
import { cn } from "@/lib/utils";

/** How long the page keeps the file's link after handing it over (Safari reads it after the click returns). */
const KEEP_LINK_MS = 60_000;

/** Reads a homework file the child may read and hands it to the browser as a download. Throws when it cannot. */
export async function saveHomeworkFile(storageKey: string, fileName: string): Promise<void> {
  const blob = await files.download("homework", storageKey);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName || "file";
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), KEEP_LINK_MS);
}

/**
 * Which file is opening and which one did not open, by an id the caller chooses (a teacher's file's id, "own" for the
 * child's file). One at a time: a second tap while a file is being read does nothing.
 */
export function useFileOpen() {
  const [opening, setOpening] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  const open = useCallback(async (id: string, storageKey: string | null | undefined, fileName: string) => {
    if (busy.current) return;
    if (!storageKey) {
      setFailed(id);
      return;
    }
    busy.current = true;
    setOpening(id);
    setFailed(null);
    try {
      await saveHomeworkFile(storageKey, fileName);
    } catch {
      if (alive.current) setFailed(id);
    } finally {
      busy.current = false;
      if (alive.current) setOpening(null);
    }
  }, []);
  return { opening, failed, open };
}

/** "Opening…" beside a file while it is read (its Vietnamese beneath by the band's rule). */
export function FileOpening({ className }: { className?: string }) {
  return <Bi k="hwd.opening" className={className} viClassName="text-hec-caption" />;
}

/**
 * The line under a file that did not open: what happened and Try again, in place (never a toast over the sheet).
 * C10 STU (R13 A5): the sentence says only what happened ("The file could not be opened."); the button beside it is
 * the Try again (the old sentence ended "Try again." beside a Try again button, and left "again." alone on a line).
 * Also the homework sheet's PDF that could not be made (A4: `k="hwd.pdfFail"`, in place of a toast).
 */
export function FileOpenFailed({
  onRetry,
  className,
  k = "hwd.openFail",
}: {
  onRetry: () => void;
  className?: string;
  /** what happened (default: a file that could not be opened) */
  k?: StudentCopyKey;
}) {
  return (
    <div role="alert" className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-hec-small text-hec-ink", className)}>
      <span className="flex min-w-0 flex-1 basis-48 items-start gap-2">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-hec-danger" aria-hidden />
        <Bi k={k} className="min-w-0 text-pretty" viClassName="text-hec-caption" />
      </span>
      {/* R14 B5: when it wraps under its sentence, Try again's icon and words start on the line's own columns (the
          button's 12 px padding pulled back, as FailPanel's quiet note does); beside the sentence its padding is the
          gap */}
      <button type="button" onClick={onRetry} className={cn(BUTTON_QUIET, pressClass, "-my-1 -ml-3 shrink-0 px-3 text-hec-small")}>
        <RotateCw className="h-4 w-4 shrink-0" aria-hidden />
        {/* (its two lines on one edge: a button centres them, which set the Vietnamese to the right of the English) */}
        <Bi k="hwd.retry" viClassName="text-hec-caption" className="text-left" />
      </button>
    </div>
  );
}
