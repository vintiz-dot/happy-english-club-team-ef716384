/**
 * The family home while it loads (Aurelia FAM-HOME round 4, R3 Minor 4): shaped like what arrives, so nothing jumps.
 * The band (brass rule, avatar circle, a display-size name bar, the level line, then the week's sentence beside it from
 * lg or under a hairline on a phone), then the Split's first two parts: the latest lesson (eyebrow, title, a paragraph,
 * the practice panel) beside the points. One `role="status"` with a spoken bilingual label; the blocks are hidden.
 * The blocks use the same class as the Aurelia skeletons (`hec-skeleton`, a slow opacity pulse, still under reduced
 * motion and motion level "off").
 */
import { surfaceClass } from "@/components/aurelia";
import { cn } from "@/lib/utils";

const BLOCK = "hec-skeleton block rounded-hec-sm bg-hec-sunken";

export function PortraitSkeleton({ label, tabs = false }: { label: string; /** hold the children's tab row (2+) */ tabs?: boolean }) {
  return (
    <div role="status" aria-live="polite" className="min-w-0">
      <span className="sr-only">{label}</span>
      {/* Round 5 (R4 Minor 5): the tab row's place, when the page expects two or more children (the caller knows from
          the shell's cached roster), so the band does not drop ~60 px when the tabs arrive. Its bottom margin is the
          tabs' content margin (mt-6). */}
      {tabs ? (
        <div aria-hidden="true" className="mb-6 flex min-h-[3.25rem] items-end gap-6 border-b border-hec-line pb-3">
          <span className={cn(BLOCK, "h-4 w-28")} />
          <span className={cn(BLOCK, "h-4 w-24")} />
        </div>
      ) : null}
      <div aria-hidden="true" className="space-y-12">
        <div className={cn(surfaceClass("raised", "lg"), "relative overflow-hidden")}>
          <span className="absolute inset-x-0 top-0 h-1 bg-hec-brass-fill/40" />
          <div className="lg:grid lg:grid-cols-12 lg:gap-12">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-4 lg:col-span-7">
              <span className={cn(BLOCK, "h-14 w-14 shrink-0 rounded-full lg:h-16 lg:w-16")} />
              <span className={cn(BLOCK, "h-9 w-3/5 lg:h-11")} />
              <div className="basis-full space-y-2">
                <span className={cn(BLOCK, "h-4 w-2/3")} />
                <span className={cn(BLOCK, "h-3 w-1/2")} />
              </div>
            </div>
            <div className="mt-6 space-y-3 border-t border-hec-line pt-6 lg:col-span-5 lg:mt-0 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0">
              <span className={cn(BLOCK, "h-3 w-24")} />
              <span className={cn(BLOCK, "h-4 w-full")} />
              <span className={cn(BLOCK, "h-4 w-4/5")} />
              <span className={cn(BLOCK, "h-3 w-3/5")} />
            </div>
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="min-w-0 space-y-4 lg:col-span-8">
            <span className={cn(BLOCK, "h-3 w-32")} />
            <span className={cn(BLOCK, "h-8 w-1/2")} />
            <span className={cn(BLOCK, "h-4 w-2/3")} />
            <div className="max-w-prose space-y-3 pt-2">
              <span className={cn(BLOCK, "h-4 w-full")} />
              <span className={cn(BLOCK, "h-4 w-11/12")} />
              <span className={cn(BLOCK, "h-4 w-3/5")} />
            </div>
            <span className={cn(BLOCK, "h-20 w-full max-w-prose rounded-hec-md")} />
          </div>
          <div className="min-w-0 space-y-4 border-t border-hec-line pt-6 lg:col-span-4 lg:border-t-0 lg:pt-0">
            <span className={cn(BLOCK, "h-3 w-24")} />
            <span className={cn(BLOCK, "h-6 w-1/2")} />
            <span className={cn(BLOCK, "h-10 w-32")} />
            <span className={cn(BLOCK, "h-4 w-2/3")} />
          </div>
        </div>
      </div>
    </div>
  );
}
