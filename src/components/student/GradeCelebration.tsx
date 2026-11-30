/**
 * The grade moment on the homework page: a homework the teacher marked in the last 48 hours that this device has not
 * celebrated yet. Nothing is awarded here; the grade and its points were written by the teacher's marking.
 *
 * Seen = shown (C1 STU-HW, 30 Nov 2026): the moment is recorded in `celebration_seen_<studentId>` (the same key and
 * meaning as before: the submission ids already celebrated) AS it is shown, not when it is closed, so a reload during
 * or after it never plays it again; momentGate's page-load memory covers a device that cannot store it, so a refetch
 * or a remount never shows it twice either. One moment per visit still holds (claimMoment): a moment that loses the
 * slot is not recorded and plays on a later visit.
 */
import { useEffect, useState } from "react";
import { GradeMoment } from "./GradeMoment";
import { soundManager } from "@/lib/soundManager";
import { claimMoment, markMomentShown, momentShown } from "@/lib/momentGate";

const seenKey = (studentId: string) => `celebration_seen_${studentId}`;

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
}

interface GradedItem {
  id: string;
  title: string;
  grade: string;
  className: string;
  /** the teacher's words, if the submission the page already holds carries them */
  feedback: string | null;
  /** when it was marked, from the same submission */
  gradedAt: string | null;
}

export function GradeCelebration({ studentId, assignments, onActiveChange }: GradeCelebrationProps) {
  const [celebrationItem, setCelebrationItem] = useState<GradedItem | null>(null);
  const [queue, setQueue] = useState<GradedItem[]>([]);

  const active = !!celebrationItem;
  useEffect(() => {
    onActiveChange?.(active);
    return () => onActiveChange?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  useEffect(() => {
    // one moment is up: a refetch while it shows changes nothing
    if (celebrationItem) return;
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
  }, [assignments, studentId]);

  // Closing only takes it down: it was recorded as seen when it was shown.
  const handleComplete = () => {
    setQueue([]);
    setCelebrationItem(null);
  };

  if (!celebrationItem) return null;

  return (
    <GradeMoment
      grade={celebrationItem.grade}
      title={celebrationItem.title}
      className={celebrationItem.className}
      feedback={celebrationItem.feedback}
      gradedAt={celebrationItem.gradedAt}
      more={Math.max(0, queue.length - 1)}
      onClose={handleComplete}
    />
  );
}
