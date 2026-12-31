import { useId, useState } from "react";
import { ChevronDown, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { EmptyState, FOCUS, Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { Disclosure } from "@/components/fx";
import {
  CLASS_WORD, childSpeakingRows, childSpeakingSummary, clock, isStaffRole, micLabel, type MonitorView,
} from "@/lib/lessonWorkspace";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";
import { ClassMark, MonitorNotice, seconds } from "./speakerKinds";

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
  /** Closed by default behind a Show button, its figures summed up in the header (the workspace's Who spoke). */
  collapsible?: boolean;
  /**The report window as read, for the notice shown when no report can be opened. */
  reportDays?: number | null;
  /** Why no monitor report is ever made for this lesson (noMonitorReportWhy), when the lifecycle knows (C7, R10 Minor 4). */
  noReportWhy?: string | null;
  /** Plain explanation of why no child was named in this report, when 0 children have matched speaking seconds. */
  whyNone?: { reason: string; reminder: string | null } | null;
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

function ChildSpeakingBody({ view, access, nameOf, title = "Speaking time by child", headingAs = "h3", divided = true, className, collapsible = false, reportDays, noReportWhy, whyNone }: ChildSpeakingProps) {
  const [open, setOpen] = useState(!collapsible);
  const contentId = useId();
  const badge = <StatusBadge tone="neutral" icon={Lock}>Staff only</StatusBadge>;
  if (access !== "visible") {
    return (
      <Section title={title} as={headingAs} size="md" divided={divided} className={className} action={badge}>
        <MonitorNotice access={access} what="per-child speaking time" reportDays={reportDays} noReportWhy={noReportWhy} />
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
  // In the register's order (by name), never by seconds; the only scale is the lesson's length, the same for
  // every child, so no child is "the full bar" (ruling 5).
  const rows = childSpeakingRows(s, nameOf, view?.durationS ?? null);
  const unattributed = s.byMic.reduce((n, b) => n + b.seconds, 0);
  const summary = childSpeakingSummary(s);

  const action = collapsible ? (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {badge}
      <button type="button" aria-expanded={open} aria-controls={contentId} onClick={() => setOpen((o) => !o)}
        className={cn("inline-flex min-h-hec-target items-center gap-1.5 rounded-hec-md border border-hec-line-strong bg-hec-raised px-4 text-hec-small font-medium text-hec-ink transition-colors duration-hec-hover ease-hec hover:bg-hec-sunken", FOCUS)}>
        {open ? "Hide" : "Show"}
        <ChevronDown aria-hidden="true" className={cn("h-4 w-4 transition-transform duration-hec-tab ease-hec motion-reduce:transition-none", open && "rotate-180")} />
      </button>
    </div>
  ) : badge;

  const body = (
      <div className="space-y-5">
        {/* The same four kinds as the transcript: these seconds are the computer's voice match, never confirmed. */}
        <p className="flex items-center gap-2 text-hec-small font-semibold text-hec-ink">
          <ClassMark cls="suggested" />
          <span>Matched by voice <span className="font-normal text-hec-ink-soft">({CLASS_WORD.suggested.toLowerCase()})</span></span>
        </p>
        {rows.length ? (
          <ul className="divide-y divide-hec-line" aria-label="Seconds matched to each child by voice, by name">
            {rows.map((c) => (
              <li key={c.childId} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2">
                <span className="min-w-0 break-words text-hec-small text-hec-ink">{c.name}</span>
                <span className="text-hec-small tabular-nums text-hec-ink" title={seconds(c.seconds)}>
                  {clock(c.seconds)}<span className="sr-only"> ({seconds(c.seconds)})</span>
                </span>
                {c.ofLesson !== null ? (
                  // One fixed scale for every child: the lesson's length. Thin and neutral; not a score.
                  <span aria-hidden="true" className="col-span-2 block h-1 overflow-hidden rounded-full bg-hec-chart-track">
                    <span className="block h-full rounded-full bg-hec-ink-faint" style={{ width: `${c.ofLesson * 100}%` }} />
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-1 text-hec-small text-hec-ink-soft">
            <p>The computer matched no child's voice with enough certainty in this lesson.</p>
            {whyNone ? (
              <>
                <p className="text-hec-ink">{whyNone.reason}</p>
                {whyNone.reminder ? <p>{whyNone.reminder}</p> : null}
              </>
            ) : null}
          </div>
        )}

        <div className="space-y-2">
          <p className="flex items-center gap-2 text-hec-small font-semibold text-hec-ink">
            <ClassMark cls="unknown" />
            <span>Not attributed to any child <span className="font-normal text-hec-ink-soft">({CLASS_WORD.unknown.toLowerCase()})</span></span>
          </p>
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
          {s.overlapS !== null ? (
            <li className="flex items-start gap-2">
              <ClassMark cls="overlap" />
              <span>{CLASS_WORD.overlap}: child speech over the teacher, <span className="tabular-nums">{seconds(s.overlapS)}</span>, counted for no child.</span>
            </li>
          ) : null}
          {s.shortShare !== null && s.shortS !== null ? (
            <li>{Math.round(s.shortShare * 100)} % of child speech came in pieces under {s.shortS} s, which a voice alone never names.</li>
          ) : null}
          {rows.some((c) => c.ofLesson !== null) ? <li>The thin line under each name is that child's seconds against the whole lesson ({clock(view?.durationS ?? 0)}), the same scale for every child.</li> : null}
        </ul>
      </div>
  );

  return (
    <Section title={title} as={headingAs} size="md" divided={divided} className={className} action={action}
      description={collapsible
        ? `${summary}. ${NOT_A_MEASURE} Seconds under a name are the computer's voice match, not checked by a person.`
        : `${NOT_A_MEASURE} Seconds under a name are the computer's voice match, not checked by a person.`}>
      {collapsible ? <Disclosure id={contentId} open={open}>{body}</Disclosure> : body}
    </Section>
  );
}
