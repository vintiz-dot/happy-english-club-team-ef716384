import { FileAudio } from "lucide-react";
import { TextLink } from "@/components/aurelia";
import { useMyPilotClasses } from "@/hooks/useLessonMonitor";

/**
 * The lesson monitor's strip on the lesson reports list (Project Aurelia, LI-INTEGRATION), for a teacher
 * of a monitor class, or one who holds monitor reports with no lesson attached. It names what still lives
 * only in the lesson monitor (the pilot reader, /teacher/lesson-reports, teacher only) and links there.
 * It writes nothing and moves no control: target words and the stop switch stay where they are.
 */
export function MonitorStrip({ enabled, withoutLesson }: {
  /** Only a teacher can open the lesson monitor (its route is teacher only). */
  enabled: boolean;
  /** Monitor reports with no lesson attached, from useRecordingRows; null when unknown. */
  withoutLesson: number | null;
}) {
  const pilot = useMyPilotClasses(enabled);
  if (!enabled) return null;
  const classes = (pilot.data ?? []).filter((c) => c.enabled);
  const orphans = withoutLesson ?? 0;
  if (!classes.length && orphans === 0) return null;

  return (
    <aside aria-label="Lesson monitor" className="flex min-w-0 items-start gap-3 rounded-hec-lg bg-hec-sunken p-4">
      <FileAudio aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-hec-ink-soft" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-hec-small font-semibold text-hec-ink">Lesson monitor{classes.length ? `: ${classes.map((c) => c.class_name).join(", ")}` : ""}</p>
        <ul className="list-disc space-y-0.5 pl-5 text-hec-small text-hec-ink-soft">
          {classes.length ? <li>Target words for coming lessons, and stopping the monitor for a class, are set in the lesson monitor.</li> : null}
          {orphans > 0 ? (
            <li>
              {orphans === 1 ? "1 lesson monitor report has" : `${orphans} lesson monitor reports have`} no lesson attached, so no row below opens {orphans === 1 ? "it" : "them"}. {orphans === 1 ? "It is" : "They are"} read in the lesson monitor.
            </li>
          ) : null}
        </ul>
        <TextLink to="/teacher/lesson-reports" arrow>Open the lesson monitor</TextLink>
      </div>
    </aside>
  );
}
