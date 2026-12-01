/**
 * When a homework was handed in, as the saved result says it: "Mon 30 Nov, 17:42" on the school's clock (Hanoi), and
 * its Vietnamese ("T2 30/11, 17:42"). The year is added when it is not this year. Null when there is no time or it
 * cannot be read. One helper for the written hand-in (HomeworkSubmission) and the video hand-in
 * (VideoHomeworkSubmission), so both saved results print the same time the same way (C4 STU, R7-STUDENT S1).
 */
import { dayjs } from "@/lib/date";
import { viShortDate } from "@/components/student/home/dueWords";

export function handedWhen(iso: string | null | undefined): { en: string; vi: string } | null {
  if (!iso) return null;
  const d = dayjs(iso).tz();
  if (!d.isValid()) return null;
  const time = d.format("HH:mm");
  const enDay = d.format(d.year() === dayjs().tz().year() ? "ddd D MMM" : "ddd D MMM YYYY");
  return { en: `${enDay}, ${time}`, vi: `${viShortDate(d)}, ${time}` };
}
