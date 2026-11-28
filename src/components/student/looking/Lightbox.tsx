/**
 * MediaLightbox: a picture opened bigger. Radix Dialog underneath, so focus is trapped while it is open, Escape
 * closes it and focus returns to the tile that opened it. Left / Right arrows (and the two buttons) step through the
 * pictures of the list. The only motion is an opacity cross-fade between pictures and the overlay's fade.
 * Presentational: the caller owns the list and the open index.
 */
import { useCallback, type KeyboardEvent, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { FOCUS } from "@/components/aurelia/shared";

export interface LightboxItem {
  id: string;
  src: string;
  alt: string;
  /** Under the picture. Never truncated: a child's name may be in it. */
  caption?: ReactNode;
}

const ROUND_BUTTON = cn(
  "inline-flex min-h-hec-target min-w-hec-target items-center justify-center rounded-full border border-hec-line-strong bg-hec-raised text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken disabled:cursor-not-allowed disabled:opacity-40",
  FOCUS,
);

export function MediaLightbox({
  items,
  index,
  onIndexChange,
  onClose,
  title,
  closeLabel,
  prevLabel,
  nextLabel,
  countLabel,
}: {
  items: LightboxItem[];
  /** null = closed */
  index: number | null;
  onIndexChange: (next: number) => void;
  onClose: () => void;
  /** Read out when it opens. */
  title: string;
  closeLabel: string;
  prevLabel: string;
  nextLabel: string;
  /** "Picture 2 of 6", already worded. */
  countLabel: (n: number, total: number) => string;
}) {
  const open = index !== null && index >= 0 && index < items.length;
  const item = open && index !== null ? items[index] : null;
  const total = items.length;

  const step = useCallback(
    (delta: number) => {
      if (index === null) return;
      const next = index + delta;
      if (next >= 0 && next < total) onIndexChange(next);
    },
    [index, total, onIndexChange],
  );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      step(-1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      step(1);
    }
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[100] bg-hec-scrim/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-hec-overlay" />
        <DialogPrimitive.Content
          onKeyDown={onKeyDown}
          className="fixed inset-0 z-[101] flex flex-col items-center justify-center gap-4 p-4 outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 duration-hec-overlay sm:p-8"
        >
          <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{item ? item.alt : title}</DialogPrimitive.Description>

          <div className="flex w-full max-w-5xl items-center justify-between gap-3">
            <p className="text-hec-small tabular-nums text-hec-paper">{open && index !== null ? countLabel(index + 1, total) : ""}</p>
            <DialogPrimitive.Close className={ROUND_BUTTON} aria-label={closeLabel}>
              <X className="h-5 w-5" aria-hidden="true" />
            </DialogPrimitive.Close>
          </div>

          <div className="flex w-full max-w-5xl min-h-0 flex-1 items-center justify-center gap-3">
            <button type="button" className={ROUND_BUTTON} aria-label={prevLabel} disabled={index === null || index <= 0} onClick={() => step(-1)}>
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex min-h-0 min-w-0 flex-1 items-center justify-center">
              {item ? (
                <img
                  key={item.id}
                  src={item.src}
                  alt={item.alt}
                  className="max-h-[70dvh] max-w-full rounded-hec-md object-contain animate-in fade-in-0 duration-hec-overlay"
                />
              ) : null}
            </div>
            <button type="button" className={ROUND_BUTTON} aria-label={nextLabel} disabled={index === null || index >= total - 1} onClick={() => step(1)}>
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {item?.caption ? (
            <div className="w-full max-w-3xl whitespace-normal break-words rounded-hec-md bg-hec-raised px-4 py-3 text-center text-hec-small text-hec-ink">
              {item.caption}
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
