import { Link } from "react-router-dom";
import { AudioLines } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextLink } from "@/components/aurelia";
import { dailyReadingHref, readingProgressWords } from "@/lib/voiceRollCall";
import { useVoiceReadingToday } from "./useVoiceReadingToday";

/**
 * The daily voice reading on a lesson of the teacher's day (owner, 1 Dec 2026, O1 and O6): while the lesson is on,
 * "Daily voice reading · 3 of 7 done", opening the roll-call page in daily mode, where each child reads today's
 * short text at their own Lark mic.
 *
 * Shown only while the lesson is in progress and lesson_voice_reading_today says it applies (the lesson monitor is on
 * for the class and Lark mics are in use). Nothing at all otherwise, and nothing on any error of the call (before
 * 20261201170000 is pasted, or for someone who is not staff of the lesson), so a client ahead of the migration
 * degrades rather than breaks. Primary emphasis (the NOW card) is an OUTLINE button: the card keeps its one filled
 * primary. Secondary (a row of the day) is a quiet link.
 *
 * `state` is the day's LessonState (src/components/teacher/day/lessonState.ts); only its `kind` is read, so a
 * structural type keeps this file free of that module.
 */
export interface LessonStateLike {
  kind: string;
}

export function RollCallLessonAction({
  sessionId,
  state,
  emphasis = "secondary",
}: {
  sessionId: string;
  state: LessonStateLike;
  emphasis?: "primary" | "secondary";
}): JSX.Element | null {
  const live = state?.kind === "in_progress";
  const q = useVoiceReadingToday(live ? sessionId : null, { poll: live });
  if (!live || q.isError || !q.data || !q.data.applies) return null;
  const w = readingProgressWords(q.data, emphasis);
  const to = dailyReadingHref(sessionId);
  if (emphasis === "primary") {
    return (
      <Button asChild variant="outline" className="w-full 2xl:w-auto">
        <Link to={to} aria-label={w.label}>
          <AudioLines aria-hidden="true" />
          {w.text}
        </Link>
      </Button>
    );
  }
  return (
    <TextLink to={to} className="whitespace-nowrap tabular-nums">
      <span aria-hidden="true">{w.text}</span>
      <span className="sr-only">{w.label}</span>
    </TextLink>
  );
}
