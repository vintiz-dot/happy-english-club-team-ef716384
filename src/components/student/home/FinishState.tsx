/**
 * The finish line (docs/EXPERIENCE_DESIGN_BRIEF.md I7): what a visit ends on when there is nothing left to do today.
 *   early   Pip waves (see the home). "All done! See you in class." with the Vietnamese beneath. No buttons.
 *   young   "You finished everything for today." with an ink tick (the weekly path under it carries today's stamp)
 *   junior  "Nothing left today." with an ink tick
 *   teen    "You're up to date." and the Seal, no mascot, no emoji.
 * (Pip waves from the top of the early home, not here: one Pip per screen.)
 * It is the last frame most visits end on, so it is designed, not an empty state: a quiet raised surface, the mark
 * centred, the line in the display serif and the next class beneath when the page knows it. Only shown when it is
 * true: the homework has loaded and nothing is open (the caller decides). Also used by the homework pages.
 */
import type { ReactNode } from "react";
import { Seal } from "@/components/fx/Seal";
import { InkCheck } from "@/components/fx/InkCheck";
import { Bi } from "@/components/student/band/Bi";
import { cn } from "@/lib/utils";
import { dayjs } from "@/lib/date";
import { fill, studentCopy } from "@/lib/copy/student";
import { useAgeBand } from "@/hooks/useAgeBand";
import type { AgeBand } from "@/lib/ageBand";
import { DrawOncePerDay } from "./DrawOncePerDay";

const LINE = { early: "finish.early", young: "finish.young", junior: "finish.junior", teen: "finish.teen" } as const;

export function FinishState({
  band,
  nextSession,
  action,
  drawScope,
  userId,
}: {
  band: AgeBand;
  nextSession?: any | null;
  /** one quiet next step under the line (round 4, R3 finding 12: the home's finish card offers the handed-in list) */
  action?: ReactNode;
  /**
   * Round 5 (R4 finding 7): with these, the Seal / tick draws on the day's first arrival only (per person and the
   * scope, which carries the child's id); without them it draws on every mount, as before (the homework pages).
   */
  drawScope?: string;
  userId?: string | null;
}) {
  const { viBeneath } = useAgeBand();
  const when = nextSession ? `${dayjs(nextSession.date).format("ddd D MMM")} ${String(nextSession.start_time).slice(0, 5)}` : null;
  const mark =
    band === "teen" ? (
      <Seal show label={studentCopy[LINE[band]].en} />
    ) : band === "young" || band === "junior" ? (
      <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-hec-leaf/40 bg-hec-leaf-tint text-hec-leaf">
        <InkCheck size={28} />
      </span>
    ) : null;
  return (
    <section
      aria-labelledby="finish-line"
      className={cn(
        "flex min-w-0 flex-col items-center gap-4 rounded-hec-lg border border-hec-line bg-hec-raised px-6 py-10 text-center shadow-hec-1 sm:px-10 sm:py-12",
        band === "early" && "py-12",
      )}
    >
      {mark && drawScope ? (
        <DrawOncePerDay scope={drawScope} userId={userId}>
          {mark}
        </DrawOncePerDay>
      ) : (
        mark
      )}
      <h2
        id="finish-line"
        className={cn(
          "max-w-prose whitespace-normal break-words text-balance font-display text-hec-ink [hyphens:none]",
          band === "early" ? "text-hec-display font-bold" : band === "young" ? "text-hec-h1 font-bold" : "text-hec-h1 font-medium",
        )}
      >
        <Bi k={LINE[band]} />
      </h2>
      {when && band !== "early" && (
        <p className="text-hec-small tabular-nums text-hec-ink-soft">
          {fill(studentCopy["finish.nextClass"].en, { when })}
          {viBeneath && (
            <span lang="vi" className="block">{fill(studentCopy["finish.nextClass"].vi, { when })}</span>
          )}
        </p>
      )}
      {action ? <div className="pt-1">{action}</div> : null}
    </section>
  );
}
