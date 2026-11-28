/**
 * PictureGrid: a grid of pictures with stable boxes (no layout shift), alt text from the data, a caption that never
 * truncates, and the lightbox on click or Enter. A picture whose link is missing keeps its box and says so in words.
 * Used by the lesson page ("what we used in class", "your work from this lesson").
 */
import { useState, type ReactNode } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCopy } from "@/lib/copy/useCopy";
import { FadeImage, MediaBox, TILE_BUTTON } from "@/components/student/looking/Media";
import { MediaLightbox, type LightboxItem } from "@/components/student/looking/Lightbox";

export interface PictureItem {
  id: string;
  /** null while there is no link (the box stays, with a word). */
  url: string | null;
  alt: string;
  caption?: ReactNode;
}

export function PictureGrid({ items, title, className }: { items: PictureItem[]; title: string; className?: string }) {
  const { en } = useCopy();
  const [open, setOpen] = useState<number | null>(null);
  const shown: LightboxItem[] = items
    .filter((p) => !!p.url)
    .map((p) => ({ id: p.id, src: p.url as string, alt: p.alt, caption: p.caption }));

  return (
    <>
      <ul className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", className)}>
        {items.map((p) => {
          const at = shown.findIndex((s) => s.id === p.id);
          return (
            <li key={p.id} className="min-w-0 overflow-hidden rounded-hec-lg border border-hec-line bg-hec-surface">
              {p.url && at >= 0 ? (
                <button
                  type="button"
                  className={TILE_BUTTON}
                  aria-haspopup="dialog"
                  title={en("lk.openPicture")}
                  onClick={() => setOpen(at)}
                >
                  <MediaBox>
                    <FadeImage src={p.url} alt={p.alt} missing={en("lk.pictureMissing")} />
                  </MediaBox>
                </button>
              ) : (
                <MediaBox>
                  <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-3 text-center text-hec-caption text-hec-ink-soft">
                    <ImageOff className="h-6 w-6" aria-hidden="true" />
                    <span>{en("lk.pictureMissing")}</span>
                  </span>
                </MediaBox>
              )}
              {p.caption ? (
                <p className="whitespace-normal break-words p-2 text-hec-caption text-hec-ink-soft">{p.caption}</p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <MediaLightbox
        items={shown}
        index={open}
        onIndexChange={setOpen}
        onClose={() => setOpen(null)}
        title={title}
        closeLabel={en("lk.close")}
        prevLabel={en("lk.prevPicture")}
        nextLabel={en("lk.nextPicture")}
        countLabel={(n, total) => en("lk.pictureOf", { n, total })}
      />
    </>
  );
}
