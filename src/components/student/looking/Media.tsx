/**
 * Picture tiles for the wall pages (My Work, Class Gallery) and the lesson page: a box whose shape is reserved before
 * the picture arrives (no layout shift), an image that fades in once decoded, a skeleton grid while a list loads.
 */
import { useState, type ReactNode } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia/shared";

/** The shape every picture tile keeps, loaded or not. */
export const TILE_RATIO = "aspect-[4/3]";

/** A fixed-shape box: the picture, a placeholder or a link tile sits inside it. */
export function MediaBox({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("compositing-group relative w-full overflow-hidden bg-hec-sunken", TILE_RATIO, className)}>{children}</div>;
}

/** The picture itself: skeleton shimmer until decoded, then a crisp composited cross-fade. A broken picture says so in words. */
export function FadeImage({ src, alt, missing }: { src: string; alt: string; missing: string }) {
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  if (state === "failed") {
    return (
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-3 text-center text-hec-caption text-hec-ink-soft">
        <ImageOff className="h-6 w-6" aria-hidden="true" />
        <span>{missing}</span>
      </span>
    );
  }
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "hec-skeleton pointer-events-none absolute inset-0 bg-hec-sunken transition-opacity duration-hec-overlay ease-hec",
          state === "ready" ? "opacity-0" : "opacity-100",
        )}
      />
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setState("ready")}
        onError={() => setState("failed")}
        className={cn(
          "absolute inset-0 h-full w-full object-cover transition-opacity duration-hec-overlay ease-hec",
          state === "ready" ? "opacity-100" : "opacity-0",
        )}
      />
    </>
  );
}

/** A tile that opens something (the lightbox, a link): the whole picture is the button. */
export const TILE_BUTTON = cn(
  "group relative block w-full rounded-t-hec-lg text-left focus-visible:outline-offset-[-2px]",
  FOCUS,
);

/** Skeleton tiles shaped like the real ones (a picture box and two lines), one spoken label for the lot. */
export function MediaGridSkeleton({ count = 6, label }: { count?: number; label: string }) {
  return (
    <div role="status" aria-live="polite" className="min-w-0">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-hec-lg border border-hec-line bg-hec-surface">
            <div className={cn("hec-skeleton w-full bg-hec-sunken", TILE_RATIO)} />
            <div className="space-y-2 p-3">
              <span className="hec-skeleton block h-4 w-2/3 rounded-hec-sm bg-hec-sunken" />
              <span className="hec-skeleton block h-3 w-1/3 rounded-hec-sm bg-hec-sunken" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
