import { EmptyState, Section, StatusBadge, type HeadingLevel } from "@/components/aurelia";
import { WORDING } from "@/lib/lessonMonitor";
import type { MonitorView } from "@/lib/lessonWorkspace";
import type { MonitorAccess } from "@/hooks/useLessonWorkspace";
import { MonitorNotice } from "./speakerKinds";
import { TimeLink } from "./MonitorFlags";

/**
 * The lesson's target words: written in the transcript or not, with the moments they were written, and the
 * structures and patterns the report counted. "Not written" never means "not said" (WORDING).
 */
export interface TargetWordsPanelProps {
  view: MonitorView | null;
  access: MonitorAccess;
  canSeek: boolean;
  onSeek: (t: number) => void;
  /** Default "Target words". */
  title?: string;
  headingAs?: HeadingLevel;
  divided?: boolean;
  className?: string;
}

export function TargetWordsPanel({ view, access, canSeek, onSeek, title = "Target words", headingAs = "h3", divided = true, className }: TargetWordsPanelProps) {
  if (access !== "visible") {
    return (
      <Section title={title} as={headingAs} size="md" divided={divided} className={className}>
        <MonitorNotice access={access} what="target words" />
      </Section>
    );
  }
  if (!view || view.status === "refused") return null;
  const source = WORDING.sourceOf[view.targetSource] || "";
  const p = view.patterns;
  const patterns = [
    p.questions !== null ? `questions ${p.questions}` : null,
    p.canCant !== null ? `can / can't ${p.canCant}` : null,
    p.pastEd !== null ? `past -ed ${p.pastEd}` : null,
  ].filter(Boolean) as string[];

  return (
    <Section title={title} as={headingAs} size="md" divided={divided} className={className}
      description={source ? `From ${source}. ${WORDING.notWrittenMeaning}` : WORDING.notWrittenMeaning}>
      {!view.words.length && !view.structures.length ? (
        <EmptyState compact kind="none" title="No target words for this lesson" body="The report had no word list to look for." />
      ) : (
        <div className="space-y-4">
          {view.words.length ? (
            <ul className="divide-y divide-hec-line" aria-label="Words">
              {view.words.map((w) => (
                <li key={w.word} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                  <span className="min-w-0 break-words text-hec-body font-medium text-hec-ink">{w.word}</span>
                  {w.heard
                    ? <StatusBadge tone="success">Written</StatusBadge>
                    : <StatusBadge tone="neutral">{WORDING.notWritten}</StatusBadge>}
                  {w.heard && w.times.length ? (
                    <span className="inline-flex flex-wrap items-center gap-1 text-hec-small text-hec-ink-soft">
                      at {w.times.slice(0, 3).map((t) => <TimeLink key={t} t={t} canSeek={canSeek} onSeek={onSeek} />)}
                      {w.times.length > 3 ? <span>and {w.times.length - 3} more</span> : null}
                    </span>
                  ) : null}
                  {w.teacherMic !== null && w.room !== null ? (
                    <span className="text-hec-caption text-hec-ink-soft">teacher's microphone {w.teacherMic}, room {w.room}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {view.structures.length ? (
            <ul className="space-y-1" aria-label="Structures">
              {view.structures.map((s) => (
                <li key={s.name} className="text-hec-small text-hec-ink">
                  "{s.name}": written <span className="tabular-nums">{s.count}</span> time{s.count === 1 ? "" : "s"}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
      {patterns.length ? (
        <p className="mt-3 text-hec-caption text-hec-ink-soft">Counted in the written lines: {patterns.join(", ")}.</p>
      ) : null}
    </Section>
  );
}
