import { memo, useEffect, useRef, useState } from "react";
import { motion, useAnimationControls } from "framer-motion";
import { Tick } from "@/components/fx/Tick";
import { dur, ease, useMotionLevel } from "@/components/fx/motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { PointFeedbackAnimation } from "./PointFeedbackAnimation";
import { Check, CircleAlert, Loader2, TrendingUp, TrendingDown, Minus } from "lucide-react";
import type { LucideIcon } from "lucide-react";

type AttendanceStatus = "Present" | "Absent" | "Excused" | null;

export interface FeedbackItem {
  id: string;
  points: number;
  icon: LucideIcon;
  color: string;
  count?: number;
  studentId: string;
  /** where the teacher tapped (set by the grid); a token with one takes dur.page to land */
  origin?: { x: number; y: number } | null;
}

/** An award that was sent and has not been answered yet (the card says so in words). */
export interface PendingAward {
  label: string;
}

/**
 * An award whose request failed. The page does not know whether it was saved
 * (two inserts; the answer may have been lost after they committed), so the
 * card says exactly that and offers "Check the points" (a re-read of the
 * grid's own points read), never a blind Retry (R2 ruling M2).
 */
export interface FailedAward {
  label: string;
  /** How many children the failed award was for (more than 1 = a bulk award). */
  count: number;
  /** The child's "today" figure as the grid showed it when the award failed. */
  pointsBefore: number;
  /** The points of the failed award itself (so the check can say "the +10 is there / is not there"). */
  points?: number;
  /** The check: not asked yet, reading, read (with the figure), or the read failed. */
  check: "idle" | "checking" | "done" | "failed";
  /** The child's "today" figure from the check (only when check is "done"). */
  pointsNow?: number;
}

interface AssessmentStudentCardProps {
  studentId: string;
  fullName: string;
  avatarUrl: string | null;
  todayPoints: number;
  attendanceStatus: AttendanceStatus;
  bulkMode: boolean;
  isSelected: boolean;
  feedbacks: FeedbackItem[];
  pending?: PendingAward | null;
  failure?: FailedAward | null;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  onFeedbackComplete: (studentId: string, feedbackId: string) => void;
  /** Re-read the points (no write). */
  onCheck?: (studentId: string) => void;
  onDismissFailure?: (studentId: string) => void;
}

function isUnavailable(status: AttendanceStatus) {
  return status === "Absent" || status === "Excused";
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

const signed = (n: number) => `${n > 0 ? "+" : ""}${n}`;

/** How long the still "Just awarded" mark stays on a card. */
const RECENT_MS = 2500;

function AssessmentStudentCardImpl({
  studentId,
  fullName,
  avatarUrl,
  todayPoints,
  attendanceStatus,
  bulkMode,
  isSelected,
  feedbacks,
  pending = null,
  failure = null,
  onSelect,
  onToggle,
  onFeedbackComplete,
  onCheck,
  onDismissFailure,
}: AssessmentStudentCardProps) {
  const unavailable = isUnavailable(attendanceStatus);

  // The avatar's one press-pulse when a positive token lands (full motion only), then it is still again.
  const level = useMotionLevel();
  const pulse = useAnimationControls();
  const seen = useRef<Set<string>>(new Set());
  // The still mark: "Just awarded +10". It is text on the card, so it is there at every motion level and
  // never lives only in the flying token (which is not drawn at Off and only fades at Calm).
  const [recent, setRecent] = useState<string | null>(null);
  useEffect(() => {
    const timers: number[] = [];
    for (const f of feedbacks) {
      if (seen.current.has(f.id)) continue;
      seen.current.add(f.id);
      setRecent(f.count && f.count > 1 ? `${signed(f.points)} each` : signed(f.points));
      timers.push(window.setTimeout(() => setRecent(null), RECENT_MS));
      if (f.points > 0 && level === "full") {
        timers.push(window.setTimeout(() => pulse.start({ scale: [1, 1.08, 1], transition: { duration: dur.reveal, ease } }), f.origin ? dur.page * 1000 : 0));
      }
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [feedbacks, level, pulse]);

  const PointIcon = todayPoints > 0 ? TrendingUp : todayPoints < 0 ? TrendingDown : Minus;
  const selected = bulkMode && isSelected && !unavailable;

  return (
    <div
      data-student-card={studentId}
      className={cn(
        "relative flex h-full flex-col overflow-hidden rounded-hec-lg border bg-hec-surface text-hec-ink shadow-hec-1",
        unavailable ? "border-hec-line bg-hec-sunken text-hec-ink-soft" : "border-hec-line",
        selected && "border-hec-brass bg-hec-sunken",
        failure && "border-hec-danger/50",
      )}
    >
      <button
        type="button"
        disabled={unavailable}
        aria-pressed={bulkMode && !unavailable ? isSelected : undefined}
        onClick={() => {
          if (unavailable) return;
          if (bulkMode) onToggle(studentId);
          else onSelect(studentId);
        }}
        className={cn(
          "relative flex min-h-[9.5rem] w-full flex-1 touch-manipulation select-none flex-col items-center gap-2 p-4 text-center",
          "transition-[background-color,transform] duration-hec-press ease-hec",
          "focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-hec-ring",
          unavailable
            ? "cursor-not-allowed"
            : "cursor-pointer hover:bg-hec-sunken active:scale-[0.98] active:bg-hec-sunken motion-reduce:active:scale-100",
        )}
      >
        {/* Bulk mode: a drawn box (not a second control) so one tap toggles once. The word is in aria-pressed. */}
        {bulkMode && !unavailable && (
          <span
            aria-hidden="true"
            className={cn(
              "absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-hec-sm border-2",
              isSelected ? "border-hec-brass bg-hec-brass-fill text-hec-on-brass" : "border-hec-line-strong bg-hec-raised text-transparent",
            )}
          >
            <Check className="h-4 w-4" strokeWidth={3} />
          </span>
        )}

        {unavailable && (
          <span
            className={cn(
              "absolute right-2 top-2 inline-flex items-center rounded-full border px-2 py-0.5 text-hec-caption font-medium",
              attendanceStatus === "Absent"
                ? "border-hec-danger/30 bg-hec-danger-tint text-hec-danger"
                : "border-hec-line bg-hec-raised text-hec-ink-soft",
            )}
          >
            {attendanceStatus === "Absent" ? "Absent" : "Excused"}
          </span>
        )}

        <span className="relative">
          <motion.span className="block" animate={pulse}>
            <Avatar data-card-avatar="" className="h-14 w-14">
              <AvatarImage src={avatarUrl || undefined} className="object-cover" />
              <AvatarFallback className="bg-hec-sunken text-hec-body font-semibold text-hec-ink-soft">
                {getInitials(fullName)}
              </AvatarFallback>
            </Avatar>
          </motion.span>
        </span>

        {/* The whole name, large enough to read across a room; it wraps and is never cut. */}
        <span className="w-full whitespace-normal break-words hyphens-none text-balance text-hec-body font-semibold sm:text-hec-h3">
          {fullName}
        </span>

        {attendanceStatus === "Present" && (
          <span className="inline-flex items-center gap-1 text-hec-caption font-medium text-hec-leaf">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Present
          </span>
        )}

        <span
          className={cn(
            "mt-auto inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-hec-small font-semibold tabular-nums",
            todayPoints > 0
              ? "border-hec-leaf/30 bg-hec-leaf-tint text-hec-leaf"
              : todayPoints < 0
                ? "border-hec-danger/30 bg-hec-danger-tint text-hec-danger"
                : "border-hec-line bg-hec-sunken text-hec-ink-soft",
          )}
        >
          <PointIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <Tick value={todayPoints} format={(n) => `${Math.round(n) > 0 ? "+" : ""}${Math.round(n)}`} />
          <span className="font-medium">today</span>
        </span>
      </button>

      {/* One status line at most, in words: sending, just awarded. Polite, so it never interrupts the teacher. */}
      <div aria-live="polite" className="min-h-0">
        {pending && !failure ? (
          <p className="flex items-center justify-center gap-1.5 border-t border-hec-line bg-hec-sunken px-3 py-2 text-hec-small font-medium text-hec-ink-soft">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            Sending {pending.label}
          </p>
        ) : recent && !failure ? (
          <p className="flex items-center justify-center gap-1.5 border-t border-hec-brass/40 bg-hec-sunken px-3 py-2 text-hec-small font-semibold tabular-nums text-hec-ink">
            <Check className="h-4 w-4 text-hec-brass" aria-hidden="true" />
            Just awarded {recent}
          </p>
        ) : null}
      </div>

      {failure && (
        <div role="alert" className="border-t border-hec-danger/30 bg-hec-danger-tint p-3 text-hec-small text-hec-ink">
          {/* The page does not know whether the award was saved, so it does not say either way (R2 ruling M2). */}
          <p className="flex items-start gap-1.5 font-medium text-hec-danger">
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0 break-words">
              This award may or may not have been saved: {failure.label}
              {failure.count > 1 ? ` for ${failure.count} children` : ""}.
            </span>
          </p>
          {failure.check === "done" && failure.pointsNow !== undefined ? (
            <p className="mt-1 break-words tabular-nums text-hec-ink">
              {/* Said outright, so the teacher does not have to subtract (R2 N6). Only an exact match is called
                  "there", and only no change at all "not there"; anything else is reported as it is. */}
              {(() => {
                const now = failure.pointsNow as number;
                const diff = now - failure.pointsBefore;
                const award = failure.points;
                if (award !== undefined && award !== 0 && diff === award) {
                  return `Checked: ${fullName} has ${signed(now)} today, ${signed(award)} more than before. The ${signed(award)} is there; do not give it again.`;
                }
                if (diff === 0 && award !== undefined) {
                  return `Checked: ${fullName} still has ${signed(now)} today, as before. The ${signed(award)} is not there; give it again if you meant to.`;
                }
                return `Checked: ${fullName} has ${signed(now)} today (${signed(failure.pointsBefore)} before): a change of ${signed(diff)}${award !== undefined ? `, not the ${signed(award)} of this award` : ""}. Look at the board before you give points again.`;
              })()}
            </p>
          ) : failure.check === "failed" ? (
            <p className="mt-1 break-words text-hec-ink">The points could not be read either. Try the check again in a moment.</p>
          ) : (
            <p className="mt-1 break-words text-hec-ink-soft">Check {fullName}'s points before you give these points again.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={failure.check === "checking"}
              onClick={() => onCheck?.(studentId)}
              className="inline-flex min-h-hec-target items-center gap-1.5 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
            >
              {failure.check === "checking" ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  Checking...
                </>
              ) : failure.check === "done" ? (
                "Check again"
              ) : (
                "Check the points"
              )}
            </button>
            <button
              type="button"
              onClick={() => onDismissFailure?.(studentId)}
              className="inline-flex min-h-hec-target items-center rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hec-ring"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <PointFeedbackAnimation
        feedbacks={feedbacks}
        onComplete={(id) => onFeedbackComplete(studentId, id)}
      />
    </div>
  );
}

export const AssessmentStudentCard = memo(AssessmentStudentCardImpl, (prev, next) => {
  return (
    prev.studentId === next.studentId &&
    prev.fullName === next.fullName &&
    prev.avatarUrl === next.avatarUrl &&
    prev.todayPoints === next.todayPoints &&
    prev.attendanceStatus === next.attendanceStatus &&
    prev.bulkMode === next.bulkMode &&
    prev.isSelected === next.isSelected &&
    prev.feedbacks === next.feedbacks &&
    prev.pending === next.pending &&
    prev.failure === next.failure
  );
});
