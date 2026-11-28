import { Lock } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { EmptyState, Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { isStaffRole, micLabel, type MonitorView } from "@/lib/lessonWorkspace";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";
import { MonitorNotice, seconds } from "./speakerKinds";

/**
 * Per-child speaking SECONDS from the report's mics part: STAFF ONLY. It renders nothing unless the
 * signed-in person's role is admin or teacher (useAuth, the app's role check), and the data itself is
 * readable only by the lesson's own teacher (RLS on lesson_monitor_reports), so an admin sees the honest
 * notice. Never mount it on a family or child page, a PDF, or the family progress report (AGENTS.md:
 * not until Admin > Voices shows the targets met).
 *
 * The seconds under a name are the ENGINE's voice match, not a person's answer, and say so. Seconds the
 * engine could place only at a mic ("probably one of" the children seated there) are shown as
 * unattributed, per mic, and never under any child's name.
 */
export interface ChildSpeakingProps {
  view: MonitorView | null;
  access: MonitorAccess;
  /** Child id -> name (lesson roster). Unknown ids read "a child". */
  nameOf: (id: string) => string;
  /** Default "Speaking time by child". */
  title?: string;
  headingAs?: HeadingLevel;
  divided?: boolean;
  className?: string;
}

export const NOT_A_MEASURE = "Speaking time is not a measure of ability or effort.";

/** The gate with the role given (the preview uses this to show each role). The app mounts ChildSpeaking. */
export function ChildSpeakingForRole({ role, ...props }: ChildSpeakingProps & { role: string | null | undefined }) {
  if (!isStaffRole(role)) return null;
  return <ChildSpeakingBody {...props} />;
}

/** The panel, gated on the signed-in person's role. */
export function ChildSpeaking(props: ChildSpeakingProps) {
  const { role } = useAuth() as any;
  return <ChildSpeakingForRole role={role} {...props} />;
}

function ChildSpeakingBody({ view, access, nameOf, title = "Speaking time by child", headingAs = "h3", divided = true, className }: ChildSpeakingProps) {
  const badge = <StatusBadge tone="neutral" icon={Lock}>Staff only</StatusBadge>;
  if (access !== "visible") {
    return (
      <Section title={title} as={headingAs} size="md" divided={divided} className={className} action={badge}>
        <MonitorNotice access={access} what="per-child speaking time" />
      </Section>
    );
  }
  const s = view && view.status !== "refused" ? view.speaking : null;
  if (!s) {
    return (
      <Section title={title} as={headingAs} size="md" divided={divided} className={className} action={badge}>
        <EmptyState compact kind="none" title="No per-child seconds in this report"
          body="Only a lesson recorded with the four Lark mics carries them." />
      </Section>
    );
  }
  const max = Math.max(1, ...s.childrenS.map((c) => c.seconds));
  const unattributed = s.byMic.reduce((n, b) => n + b.seconds, 0);

  return (
    <Section title={title} as={headingAs} size="md" divided={divided} className={className} action={badge}
      description={`${NOT_A_MEASURE} Seconds under a name are the computer's voice match, not checked by a person.`}>
      <div className="space-y-5">
        {s.childrenS.length ? (
          <ul className="space-y-2" aria-label="Seconds matched to each child by voice">
            {s.childrenS.map((c) => (
              <li key={c.childId} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                <span className="min-w-0 break-words text-hec-small text-hec-ink">{nameOf(c.childId)}</span>
                <span className="text-hec-small tabular-nums text-hec-ink">{seconds(c.seconds)}</span>
                <span aria-hidden="true" className="col-span-2 block h-1.5 overflow-hidden rounded-full bg-hec-chart-track">
                  <span className="block h-full rounded-full bg-hec-chart-3" style={{ width: `${(c.seconds / max) * 100}%` }} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-hec-small text-hec-ink-soft">The computer matched no child's voice with enough certainty in this lesson.</p>
        )}

        <div className="space-y-2">
          <p className="text-hec-small font-semibold text-hec-ink">Not attributed to any child</p>
          <ul className="space-y-1 text-hec-small text-hec-ink-soft">
            {s.unknownS !== null ? <li>Child speech not matched to anyone: <span className="tabular-nums">{seconds(s.unknownS)}</span>.</li> : null}
            {s.byMic.map((b) => (
              <li key={b.mic}>
                {s.unknownS !== null ? "Of those, at " : "At "}{micLabel(b.mic)}: <span className="tabular-nums">{seconds(b.seconds)}</span>, not attributed. The computer could only say it was probably one of the children seated there; it is counted for none of them.
              </li>
            ))}
          </ul>
          {s.byMic.length > 1 ? <p className="text-hec-caption text-hec-ink-soft">Placed at a mic, in all: <span className="tabular-nums">{seconds(unattributed)}</span>, still counted for no child.</p> : null}
        </div>

        <ul className="space-y-1 text-hec-caption text-hec-ink-soft">
          {s.teacherS !== null ? <li>Teacher's microphone: <span className="tabular-nums">{seconds(s.teacherS)}</span>.</li> : null}
          {s.overlapS !== null ? <li>Child speech over the teacher: <span className="tabular-nums">{seconds(s.overlapS)}</span>.</li> : null}
          {s.shortShare !== null && s.shortS !== null ? (
            <li>{Math.round(s.shortShare * 100)} % of child speech came in pieces under {s.shortS} s, which a voice alone never names.</li>
          ) : null}
        </ul>
      </div>
    </Section>
  );
}
