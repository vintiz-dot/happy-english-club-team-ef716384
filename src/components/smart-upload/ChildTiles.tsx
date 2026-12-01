import { useState } from "react";
import { Input } from "@/components/ui/input";
import { EmptyState, ErrorState, NAME, SkeletonRows } from "@/components/aurelia";
import { cn } from "@/lib/utils";
import { foldName, type OrderedTile } from "@/lib/smartUpload/rules";
import { Camera, CheckCircle2, Loader2, AlertTriangle } from "lucide-react";

/** What this page has filed to each child so far (this visit only). */
export interface TileState { count: number; busy: boolean; failed: boolean }

interface ChildTilesProps {
  tiles: OrderedTile[];
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  /** The class's name, for the empty state. */
  className: string | null;
  /** Why the tiles cannot be used yet (no class), in words; null when they can. */
  disabledReason: string | null;
  mode: "work" | "vocab";
  /** True when today's register ordered the tiles (present first). */
  fromRegister: boolean;
  states: Record<string, TileState>;
  onFiles: (child: OrderedTile, files: FileList) => void;
}

const FILTER_FROM = 12;

/**
 * One tap per child (Aurelia's idea, owner 1 Dec 2026): each tile IS the camera button for that
 * child. On a phone `capture` opens the camera at once; on a laptop it opens the file chooser. The
 * photo is filed to that child straight away, so the review card never asks whose it is (the name
 * on the page is only a check). Tiles are labels around a visually hidden file input, so they work
 * from the keyboard like the Dropzone does.
 */
export function ChildTiles({
  tiles, loading, failed, onRetry, className, disabledReason, mode, fromRegister, states, onFiles,
}: ChildTilesProps) {
  const [filter, setFilter] = useState("");
  if (disabledReason) {
    return <p className="text-hec-small text-hec-ink-soft">{disabledReason}</p>;
  }
  if (loading) return <SkeletonRows rows={3} figure={false} avatar label="Loading the class's children" />;
  if (failed) {
    return (
      <ErrorState
        title="The children in this class could not be loaded"
        body="Nothing was changed. This is not the same as an empty class."
        onRetry={onRetry}
      />
    );
  }
  if (tiles.length === 0) {
    return (
      <EmptyState
        kind="none"
        title={className ? `Nobody is enrolled in ${className} today` : "Nobody is enrolled in this class today"}
        body="Choose another class in step 1."
      />
    );
  }

  const f = foldName(filter);
  const shown = f ? tiles.filter((t) => foldName(t.full_name).includes(f)) : tiles;
  const what = mode === "vocab" ? "vocabulary page" : "work";

  return (
    <div className="space-y-3">
      {tiles.length >= FILTER_FROM ? (
        <div className="max-w-sm space-y-1">
          <label htmlFor="smart-upload-tile-filter" className="text-hec-small font-medium text-hec-ink">Find a child</label>
          <Input id="smart-upload-tile-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Type part of a name" />
        </div>
      ) : null}
      {fromRegister ? (
        <p className="text-hec-caption text-hec-ink-soft">Children marked present today come first.</p>
      ) : null}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((t) => {
          const s = states[t.id];
          const label = `Take a photo of ${t.full_name}'s ${what}`;
          return (
            <li key={t.id} className="min-w-0">
              <label
                className={cn(
                  "flex h-full min-h-hec-target cursor-pointer flex-col gap-1 rounded-hec-md border bg-hec-raised p-3 transition-colors duration-hec-hover ease-hec",
                  "focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-hec-ring hover:border-hec-brass hover:bg-hec-sunken",
                  s?.count ? "border-hec-brass" : "border-hec-line",
                  !t.present && "opacity-70",
                )}
              >
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  capture="environment"
                  className="sr-only"
                  aria-label={label}
                  onChange={(e) => {
                    const files = e.target.files;
                    if (files?.length) onFiles(t, files);
                    e.target.value = "";
                  }}
                />
                <span className="flex items-start gap-2">
                  {s?.busy ? (
                    <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-hec-ink-soft" aria-hidden={true} />
                  ) : s?.count ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-hec-leaf" aria-hidden={true} />
                  ) : (
                    <Camera className="mt-0.5 h-4 w-4 shrink-0 text-hec-brass" aria-hidden={true} />
                  )}
                  <span className={cn(NAME, "min-w-0 break-words text-hec-small font-semibold text-hec-ink")}>{t.full_name}</span>
                </span>
                <span className="text-hec-caption text-hec-ink-soft" aria-live="polite">
                  {s?.busy
                    ? "Uploading..."
                    : s?.count
                      ? `${s.count} photo${s.count === 1 ? "" : "s"} filed`
                      : !t.present
                        ? "Not marked present today"
                        : "Tap to take a photo"}
                </span>
                {s?.failed ? (
                  <span className="flex items-center gap-1 text-hec-caption text-hec-danger">
                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden={true} />A photo failed: see step 3
                  </span>
                ) : null}
                {mode === "vocab" && !t.linked_user_id ? (
                  <span className="text-hec-caption text-hec-ink-soft">No app login yet: the words still go to their word bank</span>
                ) : null}
              </label>
            </li>
          );
        })}
      </ul>
      {f && shown.length === 0 ? <p className="text-hec-small text-hec-ink-soft">No child in this class has that name.</p> : null}
    </div>
  );
}
