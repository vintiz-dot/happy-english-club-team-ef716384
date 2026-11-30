/**
 * The grade moment on the homework page: a homework the teacher marked in the last 48 hours that this device has not
 * celebrated yet. Nothing is awarded here; the grade and its points were written by the teacher's marking.
 *
 * Seen = shown (C1 STU-HW, 30 Nov 2026): the moment is recorded in `celebration_seen_<studentId>` (the same key and
 * meaning as before: the submission ids already celebrated) AS it is shown, not when it is closed, so a reload during
 * or after it never plays it again; momentGate's page-load memory covers a device that cannot store it, so a refetch
 * or a remount never shows it twice either. One moment per visit still holds (claimMoment): a moment that loses the
 * slot is not recorded and plays on a later visit.
 *
 * Held while the homework sheet is open (C2 STU, R5 M2, 30 Nov 2026): Home links to `?homework=<id>`, so the sheet
 * opens as the list loads, and the moment used to come up BEHIND it (z-50 under the sheet's z-100), be recorded as
 * seen there and be lost when the child left through "Back to Home". While `paused` it neither claims the visit's
 * slot nor records anything; it starts once the sheet has closed and left the screen (HOLD_AFTER_CLOSE_MS), so it is
 * recorded as seen only when it is actually on screen. A moment already up when a sheet opens over it steps out and
 * comes back when the sheet closes. The Escape that closes the sheet never reaches it (it is not mounted then, and
 * RewardMoment ignores a key pressed before it appeared). "See it" opens the marked homework (R5 m17).
 *
 * Also on Home (C3 STU, R6 N5, 30 Nov 2026): a child who works from Home (Home -> the exact homework -> "Back to Home")
 * never sees the bare homework list, so a grade used to expire there uncelebrated. BandHome mounts this too, with the
 * same seen record, so a grade is celebrated once, on whichever page shows it first, and never on both.
 */
import { useEffect, useState } from "react";
import { GradeMoment } from "./GradeMoment";
import { soundManager } from "@/lib/soundManager";
import { claimMoment, markMomentShown, momentShown } from "@/lib/momentGate";

const seenKey = (studentId: string) => `celebration_seen_${studentId}`;

/** After the sheet closes, the moment waits this long (the sheet's own exit is 300 ms at most) before it comes up. */
const HOLD_AFTER_CLOSE_MS = 320;

function readSeen(studentId: string): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(seenKey(studentId)) || "[]");
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeSeen(studentId: string, ids: string[]) {
  // Keep localStorage from growing infinitely
  const kept = ids.length > 50 ? ids.slice(ids.length - 50) : ids;
  try {
    localStorage.setItem(seenKey(studentId), JSON.stringify(kept));
  } catch {
    /* storage blocked: the page-load memory still stops a second showing on this visit */
  }
}

interface GradeCelebrationProps {
  studentId: string;
  assignments: any[];
  /** told whenever the moment goes up or comes down, so a page can step its own Pip out (one Pip per screen) */
  onActiveChange?: (active: boolean) => void;
  /** a homework sheet is open over the page: hold the moment (nothing claimed, nothing recorded) until it closes */
  paused?: boolean;
  /** "See it": open the marked homework (by its homework id); not given = the moment offers Close only */
  onOpenHomework?: (homeworkId: string) => void;
}

interface GradedItem {
  id: string;
  /** the homework it belongs to, for "See it" */
  homeworkId: string;
  title: string;
  grade: string;
  className: string;
  /** the teacher's words, if the submission the page already holds carries them */
  feedback: string | null;
  /** when it was marked, from the same submission */
  gradedAt: string | null;
}

export function GradeCelebration({ studentId, assignments, onActiveChange, paused = false, onOpenHomework }: GradeCelebrationProps) {
  const [celebrationItem, setCelebrationItem] = useState<GradedItem | null>(null);
  const [queue, setQueue] = useState<GradedItem[]>([]);
  // true while a sheet is open, and for a moment after it closed (until it has left the screen)
  const [held, setHeld] = useState<boolean>(paused);
  useEffect(() => {
    if (paused) {
      setHeld(true);
      return undefined;
    }
    const t = window.setTimeout(() => setHeld(false), HOLD_AFTER_CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [paused]);

  const active = !!celebrationItem && !held;
  useEffect(() => {
    onActiveChange?.(active);
    return () => onActiveChange?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    // one moment is up: a refetch while it shows changes nothing
    if (celebrationItem) return;
    // a sheet is open (or still leaving): nothing is claimed or recorded until the moment can be seen
    if (held) return;
    // Only celebrate things graded in the last 48 hours to avoid
    // an avalanche of confetti for old grades if localStorage is cleared
    const cutoffDate = new Date();
    cutoffDate.setHours(cutoffDate.getHours() - 48);

    // Get locally seen IDs
    const seenSet = new Set(readSeen(studentId));

    const pending = assignments
      .map(a => a.submission)
      .filter(sub => {
        if (!sub) return false;
        if (sub.status !== "graded") return false;
        if (seenSet.has(sub.id)) return false;
        if (momentShown(`grade:${sub.id}`)) return false;

        const gradedDate = sub.graded_at ? new Date(sub.graded_at) : null;
        if (!gradedDate || gradedDate < cutoffDate) return false;
        
        return true;
      })
      .sort((a, b) => {
        const timeA = a.graded_at ? new Date(a.graded_at).getTime() : 0;
        const timeB = b.graded_at ? new Date(b.graded_at).getTime() : 0;
        return timeB - timeA; // newest first
      })
      .slice(0, 5) // max 5 celebrations per session
      .map(sub => {
        const hw = assignments.find(a => a.id === sub.homework_id);
        return {
          id: sub.id,
          homeworkId: String(sub.homework_id ?? ""),
          title: hw?.title || "Homework",
          grade: sub.grade || "✓",
          className: hw?.classes?.name || "Class",
          feedback: typeof sub.teacher_feedback === "string" && sub.teacher_feedback.trim() ? sub.teacher_feedback : null,
          gradedAt: typeof sub.graded_at === "string" ? sub.graded_at : null,
        };
      });

    // One moment per visit: if another moment already holds this visit's slot, this one is skipped and NOT marked
    // seen, so it plays on a later visit. When it gets the slot, every grade in the selection is recorded as seen
    // NOW, as it is shown (they are named by the moment's "and N more" line): a reload never brings it back.
    if (pending.length > 0 && queue.length === 0 && claimMoment("grade")) {
      for (const item of pending) markMomentShown(`grade:${item.id}`);
      writeSeen(studentId, [...readSeen(studentId).filter((id) => !pending.some((p) => p.id === id)), ...pending.map((p) => p.id)]);
      setQueue(pending);
      setCelebrationItem(pending[0]);
      soundManager.play("success");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignments, studentId, held]);

  // Closing only takes it down: it was recorded as seen when it was shown.
  const handleComplete = () => {
    setQueue([]);
    setCelebrationItem(null);
  };

  // up but held (a sheet opened over it): it steps out and comes back when the sheet has closed
  if (!celebrationItem || held) return null;

  const homeworkId = celebrationItem.homeworkId;
  const see =
    onOpenHomework && homeworkId && assignments.some((a) => a?.id === homeworkId)
      ? () => {
          handleComplete();
          onOpenHomework(homeworkId);
        }
      : undefined;

  return (
    <GradeMoment
      grade={celebrationItem.grade}
      title={celebrationItem.title}
      className={celebrationItem.className}
      feedback={celebrationItem.feedback}
      gradedAt={celebrationItem.gradedAt}
      more={Math.max(0, queue.length - 1)}
      onClose={handleComplete}
      onSee={see}
    />
  );
}
