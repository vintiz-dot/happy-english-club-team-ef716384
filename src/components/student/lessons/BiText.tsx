/**
 * One line from studentLessons.ts: English, with the Vietnamese beneath in the small type when the child's band
 * (or the device switch) asks for it. Same rule as band/Bi, for this page's own dictionary.
 * C11 STU (R2 m12): drawn by the portal's one bilingual line, `BiLines` (band/Bi.tsx).
 */
import { cn } from "@/lib/utils";
import { BiLines } from "@/components/student/band/Bi";
import { studentLessonsCopy, type StudentLessonsKey } from "@/lib/copy/studentLessons";

export function BiText({ k, className, viClassName, always, viFirst }: {
  k: StudentLessonsKey; className?: string; viClassName?: string;
  /** show the Vietnamese whatever the band (a page every reader gets in both languages) */
  always?: boolean;
  viFirst?: boolean;
}) {
  const entry = studentLessonsCopy[k];
  return (
    <BiLines
      en={entry.en}
      vi={entry.vi}
      always={always}
      viFirst={viFirst}
      className={cn("inline-block min-w-0 break-words", className)}
      viClassName={viClassName}
    />
  );
}
